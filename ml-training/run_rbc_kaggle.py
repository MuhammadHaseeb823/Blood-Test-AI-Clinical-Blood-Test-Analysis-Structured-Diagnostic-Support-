#!/usr/bin/env python3
"""Red cell v0.2.0, phase 1 (Tyas and Chula): train and report on Kaggle (GPU on). Plan: RBC_V020_PLAN.md.
Needs the 'rbc_pack' folder (made by build_rbc_manifest.py on the owner's PC) attached as a Kaggle dataset.
Runs three trainings, one after the other, each with seed 42 and no tuning:
  hold_chula_rbc12 = train on Tyas (+val), test on Chula        (Tyas to Chula)
  hold_tyas_rbc    = train on Chula (+val), test on Tyas        (Chula to Tyas)
  all              = train on both, optimistic internal test (reported but not the headline)
Then writes per-class reports and the colour-only check for each source into /kaggle/working/rbc_results.
  python run_rbc_kaggle.py            (add --dry-run to only print what it would do)"""
import csv, json, shutil, subprocess, sys
from pathlib import Path

DRY = "--dry-run" in sys.argv
OUT = Path("/kaggle/working") if Path("/kaggle/working").exists() else Path("runs_rbc"); RES = OUT / "rbc_results"; RES.mkdir(parents=True, exist_ok=True)
HERE = Path(__file__).parent


def find_pack():
    roots = [Path("/kaggle/input"), Path("rbc_pack"), Path(".")]
    for r in roots:
        if not r.exists(): continue
        hit = next(iter(r.rglob("manifest_rbc_all.csv")), None)
        if hit: return hit.parent.parent
    sys.exit("rbc_pack not found: attach the rbc_pack dataset to the notebook (Add Input).")


def run(title, cmd):
    print(f"\n===== {title} =====", flush=True); print(" ".join(map(str, cmd)), flush=True)
    if not DRY and subprocess.run(list(map(str, cmd))).returncode: sys.exit(f"\nSTEP FAILED: {title}. Copy the last 30 lines above and send them back.")


def absolute(manifest, pack, dest):
    rows = list(csv.DictReader(open(manifest, newline="", encoding="utf-8")))
    for r in rows:
        if not Path(r["path"]).is_absolute(): r["path"] = str(pack / r["path"])
    with open(dest, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    return len(rows)


def main():
    pack = find_pack(); print("pack:", pack, flush=True)
    shutil.copy(pack / "manifests" / "manifest_report.json", RES / "manifest_report.json")
    for name in ("hold_chula_rbc12", "hold_tyas_rbc", "all"):
        src = pack / "manifests" / f"manifest_rbc_{name}.csv"; man = OUT / f"manifest_{name}.csv"
        print(name, "rows:", absolute(src, pack, man), flush=True)
        run_dir = OUT / "runs" / name
        run(f"train {name}", [sys.executable, HERE / "train_classifier.py", "--manifest", man, "--out", run_dir, "--epochs", 15, "--size", 96, "--patience", 4, "--seed", 42])
        if name != "all":
            run(f"report {name}", [sys.executable, HERE / "rbc_transfer_report.py", "--pred", run_dir / "predictions_test.csv", "--out", RES / f"report_{name}.json"])
        else:
            shutil.copy(run_dir / "predictions_test.csv", RES / "predictions_test_all.csv") if not DRY and (run_dir / "predictions_test.csv").exists() else None
            run("report all", [sys.executable, HERE / "rbc_transfer_report.py", "--pred", run_dir / "predictions_test.csv", "--out", RES / "report_all_internal_optimistic.json"])
    allm = OUT / "manifest_all.csv"
    for src_id in ("chula_rbc12", "tyas_rbc"):
        run(f"colour-only check on {src_id}", [sys.executable, HERE / "rbc_transfer_report.py", "--manifest", allm, "--colour-source", src_id, "--out", RES / f"colour_{src_id}.json"])
    for name in ("hold_chula_rbc12", "hold_tyas_rbc", "all"):
        for f in ("predictions_test.csv", "config.json", "classes.json"):
            s = OUT / "runs" / name / f
            if s.exists(): shutil.copy(s, RES / f"{name}_{f}")
    shutil.make_archive(str(OUT / "rbc_results_zip"), "zip", RES)
    print("\nDONE. Download rbc_results_zip.zip from the Output panel and send it back.")


if __name__ == "__main__": main()
