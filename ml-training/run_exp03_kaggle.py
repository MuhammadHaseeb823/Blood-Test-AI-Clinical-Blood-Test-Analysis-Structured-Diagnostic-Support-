#!/usr/bin/env python3
"""EXP-03 on Kaggle: does the v0.5.0 gain on Acevedo hold across training seeds? Plan: EXP03_PLAN.md (fixed before any run).
Needs: GPU + Internet on, and the Acevedo and Park datasets attached under Add Input. Run from the ml-training folder:
    python run_exp03_kaggle.py --seeds 1 2        (about 1.5 hours per model; or one seed per session: --seeds 1 then --seeds 2)
Builds the v0.5.0 training list (KU-Optofil + MLL23 + Park), re-scores the released v0.5.0 (seed 42) on Acevedo, then trains v0.5.0 with each new seed, exports it to ONNX and scores it on Acevedo with exp02_eval.py.
Re-running skips finished models. At the end it prints every score file, so the numbers are safe in the notebook output even if the session is lost."""
import argparse, hashlib, json, shutil, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import run_exp01_kaggle as X
import run_exp02_kaggle as E
import run_v050_kaggle as V

OUT = X.OUT.parent / "exp03" if Path("/kaggle/working").exists() else Path("runs/exp03_out"); OUT.mkdir(parents=True, exist_ok=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--seeds", type=int, nargs="+", default=[1, 2]); a = ap.parse_args(); py = sys.executable
    ac = E.find_acevedo()
    if Path("/kaggle").exists() and ac is None: sys.exit("STOP (nothing has run): the Acevedo dataset is not attached. Click Add Input, add it, run again.")
    pk = V.get_park_zip(); print("Acevedo:", ac, "| Park:", pk, flush=True)
    if not Path("datasets/ku_optofil_pbc").exists() or not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")): X.run("1 download KU-Optofil", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    X.run("2 KU-Optofil manifest", [py, "prepare_ku_optofil.py"]); X.run("3 validation coverage", [py, "prepare_resplit.py"])
    mll = X.TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in X.MLL: X.download_resumable(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", mll / f"{n}.zip")
    X.run("4 KU-Optofil + MLL23 manifest", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(X.TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    X.run("5 add Park cells (split by slide)", [py, "build_manifest_v050.py", "--base", "manifest_v040.csv", "--park", str(pk), "--work", str(X.TMP / "park_img"), "--out", "manifest_v050.csv"])
    sha = hashlib.sha256(Path("manifest_v050.csv").read_bytes()).hexdigest(); print("manifest_v050 sha256", sha, "(v0.5.0 plan: b98910b1...eb7713)", flush=True)
    def score(name, model):
        if (OUT / f"{name}_scores.json").exists(): return
        X.run(f"score {name} on Acevedo", [py, "exp02_eval.py", "--name", name, "--model", str(model), "--acevedo", str(ac), "--out", str(OUT)])
    score("v050_s42_released", Path("../models/ku_wbc_classifier_v0.5.0/model.onnx"))
    for seed in a.seeds:
        name = f"v050_s{seed}"; run = Path("runs") / f"exp03_{name}"
        if not (run / "model.onnx").exists():
            X.run(f"train {name} (GPU, about 1.5 hours)", [py, "train_classifier.py", "--manifest", "manifest_v050.csv", "--out", str(run), "--epochs", "12", "--patience", "4", "--seed", str(seed), "--strong-aug"])
            X.run(f"internal metrics {name}", [py, "evaluate.py", str(run / "predictions_test.csv"), "--out", str(run / "metrics_test.json")])
            X.run(f"export {name}", [py, "export_onnx.py", "--run", str(run), "--metrics", str(run / "metrics_test.json"), "--name", "ku_wbc_classifier", "--version", f"exp03-{name}", "--threshold", "0.70", "--datasets", "ku_optofil_pbc,mll23_wbc,park_multifocus_wbc"])
        score(name, run / "model.onnx")
        for f in ("model.onnx", "metrics_test.json", "config.json"): shutil.copy(run / f, OUT / f"{name}_{f}") if (run / f).exists() else None
    print("\nALL DONE. Files in", OUT, "\n\n===== ALL SCORES (copy everything below this line and send it back) =====")
    for f in sorted(OUT.glob("*_scores.json")): print(f.name); print(f.read_text())
    for f in sorted(OUT.glob("*_metrics_test.json")): print(f.name); print(f.read_text())


if __name__ == "__main__":
    sys.exit(main())
