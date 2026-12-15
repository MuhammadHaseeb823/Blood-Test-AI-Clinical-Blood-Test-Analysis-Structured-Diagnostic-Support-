#!/usr/bin/env python3
"""One-command pipeline for EXPERIMENT EXP-01 on Kaggle (GPU + Internet on). Plan: EXP01_PLAN.md (fixed before training).
Same data, recipe and seed as v0.4.0; the ONLY change is --robust-aug. The output is an experiment, not a release: it is not added to the app.
Steps: download KU-Optofil -> patient-level manifest -> download MLL23 -> merged manifest -> train -> internal metrics -> ONNX -> Acevedo outside test.
Run from the ml-training folder:  python run_exp01_kaggle.py
Stops at the first error and says which step failed. Re-running skips downloads that are already done."""
import json, subprocess, sys, urllib.request, shutil
from pathlib import Path

TMP = Path("/kaggle/temp") if Path("/kaggle").exists() else Path("tmp"); TMP.mkdir(parents=True, exist_ok=True)
OUT = Path("/kaggle/working/exp01") if Path("/kaggle/working").exists() else Path("runs/exp01_out"); OUT.mkdir(parents=True, exist_ok=True)
MLL = ["basophil", "eosinophil", "lymphocyte", "lymphocyte_reactive", "monocyte", "myeloblast", "metamyelocyte", "myelocyte", "neutrophil_band", "neutrophil_segmented", "normoblast"]


def download_resumable(url, dest, tries=12):
    """Download to dest. Writes to dest.part, resumes after a dropped connection (HTTP Range), and only renames to dest when the size matches Content-Length,
    so a half-downloaded file is never mistaken for a finished one."""
    import time
    dest = Path(dest); part = Path(str(dest) + ".part")
    if dest.exists() and dest.stat().st_size > 1000: return
    print("downloading", dest.name, flush=True)
    for attempt in range(1, tries + 1):
        have = part.stat().st_size if part.exists() else 0
        req = urllib.request.Request(url, headers={"Range": f"bytes={have}-"} if have else {})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                if have and r.status != 206: have = 0; part.unlink(missing_ok=True)
                total = int(r.headers.get("Content-Length", 0)) + have
                with open(part, "ab" if have else "wb") as f:
                    while True:
                        b = r.read(1 << 20)
                        if not b: break
                        f.write(b)
            size = part.stat().st_size
            if total and size < total: raise IOError(f"incomplete: {size} of {total} bytes")
            part.rename(dest); print(f"  done {dest.name} ({size/1e6:.0f} MB)", flush=True); return
        except Exception as e:
            print(f"  attempt {attempt}/{tries} failed ({e}); retrying in {min(60, 5 * attempt)} s", flush=True); time.sleep(min(60, 5 * attempt))
    sys.exit(f"Could not download {dest.name} after {tries} tries. Run the same command again; it resumes where it stopped.")


def run(title, cmd):
    print(f"\n===== {title} =====", flush=True)
    r = subprocess.run(cmd)
    if r.returncode: sys.exit(f"\nSTEP FAILED: {title}. Copy the last 30 lines above and send them back.")


def main():
    py = sys.executable
    if not Path("datasets/ku_optofil_pbc").exists() or not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")):
        run("1/7 download KU-Optofil (about 0.6 GB)", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    run("2/7 KU-Optofil patient-level manifest", [py, "prepare_ku_optofil.py"])
    run("3/7 validation coverage (moves whole patients only)", [py, "prepare_resplit.py"])
    mll = TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in MLL:
        download_resumable(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", mll / f"{n}.zip")
    run("4/7 merged manifest (KU-Optofil + MLL23)", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    run("5/7 training (GPU)", [py, "train_classifier.py", "--manifest", "manifest_v040.csv", "--out", "runs/exp01", "--epochs", "12", "--patience", "4", "--seed", "42", "--strong-aug", "--robust-aug"])
    run("6/7 internal test metrics + ONNX export", [py, "evaluate.py", "runs/exp01/predictions_test.csv", "--out", "runs/exp01/metrics_test.json"])
    run("6b/7 export", [py, "export_onnx.py", "--run", "runs/exp01", "--metrics", "runs/exp01/metrics_test.json", "--name", "ku_wbc_classifier", "--version", "0.4.0-exp01",
                        "--threshold", "0.70", "--datasets", "ku_optofil_pbc,mll23_wbc"])
    for f in ("model.onnx", "model_card.json", "classes.json", "config.json", "metrics_test.json", "predictions_test.csv"): shutil.copy(Path("runs/exp01") / f, OUT / f)
    shutil.copy("manifest_v040.csv", OUT / "manifest_v040.csv"); shutil.copy("manifest_v040.report.json", OUT / "manifest_v040.report.json")
    ac = next((p.parent for p in Path("/kaggle/input").rglob("*") if p.is_dir() and p.name.lower() == "basophil" and any(p.glob("*.jp*g"))), None) if Path("/kaggle/input").exists() else None
    if ac is None: print("\nAcevedo folder not found under /kaggle/input - training is done; add the Acevedo dataset to the notebook and run test_v040_acevedo.py."); return 0
    run("7/7 Acevedo outside test (never used in training)", [py, "test_v040_acevedo.py", "--data", str(ac.parent), "--model", "runs/exp01/model.onnx", "--out", str(OUT), "--threshold", "0.70"])
    print("\nALL DONE. Files are in", OUT)
    print(json.dumps({k: v for k, v in json.load(open(OUT / "acevedo_v040_results.json")).items() if k in ("n", "outcome", "paired", "model_sha256")}, indent=1))


if __name__ == "__main__":
    sys.exit(main())
