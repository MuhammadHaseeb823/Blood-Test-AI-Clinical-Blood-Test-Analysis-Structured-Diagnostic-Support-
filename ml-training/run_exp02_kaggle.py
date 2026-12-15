#!/usr/bin/env python3
"""EXP-02 on Kaggle: do the EXP-01 result (robust augmentation) and its baseline hold up across training seeds? Plan: EXP02_PLAN.md (fixed before any run).
Needs: GPU + Internet on, and the Acevedo and Park datasets attached under Add Input. Run from the ml-training folder:
    python run_exp02_kaggle.py --seeds 1 2        (about 1 hour 10 minutes per model, 4 models; or one seed per session: --seeds 1 then --seeds 2)
Trains BOTH arms for each seed (baseline = the v0.4.0 recipe, robust = the same plus --robust-aug), exports each to ONNX, scores them on Acevedo and Park with exp02_eval.py,
and also scores the two seed-42 reference models (v0.4.0 from models/, EXP-01 from experiments/exp01/) with the same code. Re-running skips finished models."""
import argparse, json, subprocess, sys, shutil
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import run_exp01_kaggle as X
import run_v050_kaggle as V

OUT = X.OUT.parent / "exp02" if Path("/kaggle/working").exists() else Path("runs/exp02_out"); OUT.mkdir(parents=True, exist_ok=True)


def find_acevedo():
    if not Path("/kaggle/input").exists(): return None
    for p in Path("/kaggle/input").rglob("*"):
        if p.is_dir() and p.name.lower() == "basophil" and any(p.glob("*.jp*g")) and (p.parent / "ig").is_dir() and (p.parent / "erythroblast").is_dir(): return p.parent
    return None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--seeds", type=int, nargs="+", default=[1, 2]); a = ap.parse_args(); py = sys.executable
    ac = find_acevedo()
    if Path("/kaggle").exists() and ac is None: sys.exit("STOP (nothing has run): the Acevedo dataset is not attached. Click Add Input, add it, run again.")
    pk = V.get_park_zip(); print("Acevedo:", ac, "| Park:", pk, flush=True)
    if not Path("datasets/ku_optofil_pbc").exists() or not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")): X.run("1 download KU-Optofil", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    X.run("2 KU-Optofil manifest", [py, "prepare_ku_optofil.py"]); X.run("3 validation coverage", [py, "prepare_resplit.py"])
    mll = X.TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in X.MLL: X.download_resumable(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", mll / f"{n}.zip")
    X.run("4 merged manifest", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(X.TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    sha = __import__("hashlib").sha256(Path("manifest_v040.csv").read_bytes()).hexdigest()
    print("manifest sha256", sha, flush=True)
    def score(name, model):
        if (OUT / f"{name}_scores.json").exists(): return
        X.run(f"score {name} on Acevedo and Park", [py, "exp02_eval.py", "--name", name, "--model", str(model), "--acevedo", str(ac), "--park", str(pk), "--out", str(OUT)])
    score("baseline_s42_v040", Path("../models/ku_wbc_classifier_v0.4.0/model.onnx")); score("robust_s42_exp01", Path("experiments/exp01/model.onnx"))
    for seed in a.seeds:
        for arm in ("baseline", "robust"):
            name = f"{arm}_s{seed}"; run = Path("runs") / f"exp02_{name}"
            if not (run / "model.onnx").exists():
                cmd = [py, "train_classifier.py", "--manifest", "manifest_v040.csv", "--out", str(run), "--epochs", "12", "--patience", "4", "--seed", str(seed), "--strong-aug"] + (["--robust-aug"] if arm == "robust" else [])
                X.run(f"train {name} (GPU, about 1 hour)", cmd)
                X.run(f"internal metrics {name}", [py, "evaluate.py", str(run / "predictions_test.csv"), "--out", str(run / "metrics_test.json")])
                X.run(f"export {name}", [py, "export_onnx.py", "--run", str(run), "--metrics", str(run / "metrics_test.json"), "--name", "ku_wbc_classifier", "--version", f"exp02-{name}", "--threshold", "0.70", "--datasets", "ku_optofil_pbc,mll23_wbc"])
            score(name, run / "model.onnx")
            for f in ("model.onnx", "metrics_test.json", "config.json"): shutil.copy(run / f, OUT / f"{name}_{f}") if (run / f).exists() else None
    print("\nALL DONE. Files in", OUT); print("Send back every *_scores.json and every *_metrics_test.json in that folder.")


if __name__ == "__main__":
    sys.exit(main())
