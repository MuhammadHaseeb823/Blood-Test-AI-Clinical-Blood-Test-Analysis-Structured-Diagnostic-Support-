#!/usr/bin/env python3
"""One-command pipeline for white cell model v0.5.0 on Kaggle (GPU + Internet on). Plan: V050_PLAN.md (fixed before training).
Steps: KU-Optofil -> MLL23 -> Park -> merged manifest -> train -> internal metrics -> ONNX -> Acevedo secondary test.
Run from the ml-training folder:  python run_v050_kaggle.py   (stops at the first error and says which step failed; re-running skips finished downloads)"""
import json, shutil, subprocess, sys, urllib.request
from pathlib import Path

TMP = Path("/kaggle/temp") if Path("/kaggle").exists() else Path("tmp"); TMP.mkdir(parents=True, exist_ok=True)
OUT = Path("/kaggle/working/v050") if Path("/kaggle/working").exists() else Path("runs/v050_out"); OUT.mkdir(parents=True, exist_ok=True)
MLL = ["basophil", "eosinophil", "lymphocyte", "lymphocyte_reactive", "monocyte", "myeloblast", "metamyelocyte", "myelocyte", "neutrophil_band", "neutrophil_segmented", "normoblast"]


def run(title, cmd):
    print(f"\n===== {title} =====", flush=True)
    if subprocess.run(cmd).returncode: sys.exit(f"\nSTEP FAILED: {title}. Copy the last 30 lines above and send them back.")


def find_acevedo():
    if not Path("/kaggle/input").exists(): return None
    return next((p.parent for p in Path("/kaggle/input").rglob("*") if p.is_dir() and p.name.lower() == "basophil" and any(p.glob("*.jp*g"))), None)


def get_park_zip():
    """Park zip: use a copy attached as a Kaggle dataset if there is one, else download from figshare (checked first so a failure shows within a minute)."""
    for p in Path("/kaggle/input").rglob("*.zip") if Path("/kaggle/input").exists() else []:
        if "multi" in p.name.lower() and p.stat().st_size > 1_500_000_000:
            print("Park zip found attached at", p, flush=True); return p
    if Path("/kaggle/input").exists():  # Kaggle may have unpacked the uploaded zip into a folder
        for p in Path("/kaggle/input").rglob("slide_number.csv"):
            if (p.parent / "labels.csv").exists() and len(list(p.parent.glob("*.jpg"))) > 1000:
                print("Park folder found attached at", p.parent, flush=True); return p.parent
    pz = TMP / "park.zip"
    if not pz.exists():
        print("step 0: downloading Park multi-focus dataset (2.2 GB) from figshare", flush=True)
        sys.path.insert(0, str(Path(__file__).parent)); from remote_zip import download_figshare
        download_figshare(26781052, str(pz))
    return pz


def main():
    py = sys.executable
    ac = find_acevedo()
    if Path("/kaggle").exists() and ac is None:
        sys.exit("STOP (nothing has run yet): the Acevedo dataset is not attached to this notebook. Click Add Input, search 'acevedo', add it, then run again.")
    print("Acevedo found at", ac, flush=True)
    park_zip = get_park_zip()
    if not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")) if Path("datasets/ku_optofil_pbc").exists() else True:
        run("1/9 download KU-Optofil (about 0.6 GB)", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    run("2/9 KU-Optofil patient-level manifest", [py, "prepare_ku_optofil.py"])
    run("3/9 validation coverage", [py, "prepare_resplit.py"])
    mll = TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in MLL:
        d = mll / f"{n}.zip"
        if d.exists() and d.stat().st_size > 1000: continue
        print("downloading MLL23", n, flush=True); urllib.request.urlretrieve(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", d)
    run("4/9 KU-Optofil + MLL23 manifest (same as v0.4.0)", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    pz = park_zip
    run("5/9 add Park cells (split by slide)", [py, "build_manifest_v050.py", "--base", "manifest_v040.csv", "--park", str(pz), "--work", str(TMP / "park_img"), "--out", "manifest_v050.csv"])
    run("6/9 training (GPU)", [py, "train_classifier.py", "--manifest", "manifest_v050.csv", "--out", "runs/v050", "--epochs", "12", "--patience", "4", "--seed", "42", "--strong-aug"])
    run("7/9 internal test metrics", [py, "evaluate.py", "runs/v050/predictions_test.csv", "--out", "runs/v050/metrics_test.json"])
    run("8/9 export ONNX", [py, "export_onnx.py", "--run", "runs/v050", "--metrics", "runs/v050/metrics_test.json", "--name", "ku_wbc_classifier", "--version", "0.5.0",
                            "--threshold", "0.70", "--datasets", "ku_optofil_pbc,mll23_wbc,park_multifocus_wbc"])
    for f in ("model.onnx", "model_card.json", "classes.json", "config.json", "metrics_test.json", "predictions_test.csv"): shutil.copy(Path("runs/v050") / f, OUT / f)
    for f in ("manifest_v050.csv", "manifest_v050.report.json"): shutil.copy(f, OUT / f)
    if ac is None: print("\nAcevedo folder not found under /kaggle/input - training is done; add the Acevedo dataset and run test_acevedo_vs.py."); return 0
    run("9/9 Acevedo secondary test (never used in training)", [py, "test_acevedo_vs.py", "--data", str(ac.parent), "--model", "runs/v050/model.onnx", "--label", "v0.5.0", "--ref", "v0.4.0", "--models-dir", "../models", "--out", str(OUT), "--threshold", "0.70"])
    import hashlib
    print("\nALL DONE. Files are in", OUT, "| model sha256", hashlib.sha256((OUT / "model.onnx").read_bytes()).hexdigest())
    print(json.dumps(json.load(open(OUT / "acevedo_v050_results.json")), indent=1))


if __name__ == "__main__":
    sys.exit(main())
