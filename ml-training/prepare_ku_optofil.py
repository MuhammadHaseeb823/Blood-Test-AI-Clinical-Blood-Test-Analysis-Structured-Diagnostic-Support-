#!/usr/bin/env python3
"""Build manifest.csv for KU-Optofil PBC using the authors' PATIENT-LEVEL split file.

  python prepare_ku_optofil.py                                   # looks in datasets/ku_optofil_pbc
  python prepare_ku_optofil.py --inspect                         # only print the layout and CSV columns, change nothing

Why a separate script: the dataset ships train/val/test folders (an image-level split) plus
metadata_with_patient_level_splits.csv. prepare_data.py would read "train"/"val"/"test" as class names.
Here the class is the folder name that is NOT train/val/test, and the split comes from the patient-level CSV.

I wrote this without seeing the real file layout. If a column or folder is not found it stops and prints what it saw -
paste that to me. Override column names with --file-col / --label-col / --patient-col / --split-col.
Output columns match prepare_data.py, so train_classifier.py runs unchanged.
"""
import argparse, csv, hashlib, json, sys
from collections import defaultdict
from pathlib import Path

from PIL import Image

EXT = {".jpg", ".jpeg", ".png"}
SPLIT_DIRS = {"train", "training", "val", "valid", "validation", "test", "testing"}
NORM = {"train": "train", "training": "train", "val": "val", "valid": "val", "validation": "val", "test": "test", "testing": "test"}


def pick(cols, override, *needles):
    if override:
        if override not in cols: sys.exit(f"column {override!r} not in {cols}")
        return override
    for n in needles:
        for c in cols:
            if n in c.lower(): return c
    return None


def sharpness(img):
    import numpy as np
    a = np.asarray(img.convert("L").resize((128, 128)), dtype="float32")
    lap = -4 * a[1:-1, 1:-1] + a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]
    return float(lap.var())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="datasets/ku_optofil_pbc"); ap.add_argument("--register", default="dataset_register.csv")
    ap.add_argument("--out", default="manifest.csv"); ap.add_argument("--min-sharpness", type=float, default=5.0)
    ap.add_argument("--csv", default=None, help="metadata CSV path (default: the *patient_level* CSV found under --root)")
    ap.add_argument("--file-col"); ap.add_argument("--label-col"); ap.add_argument("--patient-col"); ap.add_argument("--split-col")
    ap.add_argument("--inspect", action="store_true"); ap.add_argument("--allow-unverified", action="store_true")
    a = ap.parse_args()
    root = Path(a.root)
    if not root.is_dir(): sys.exit(f"{root} not found - run fetch_datasets.py ku_optofil_pbc first")

    reg = {r["dataset_id"]: r for r in csv.DictReader(open(a.register, newline="", encoding="utf-8"))}.get("ku_optofil_pbc")
    if not reg or (reg["licence_verified"].upper() != "YES" and not a.allow_unverified): sys.exit("ku_optofil_pbc is not licence_verified=YES in the register")

    imgs = [p for p in root.rglob("*") if p.suffix.lower() in EXT]
    csvs = sorted(root.rglob("*.csv"))
    cpath = Path(a.csv) if a.csv else next((c for c in csvs if "patient" in c.name.lower()), None)
    if not cpath: sys.exit(f"no patient-level CSV found. CSVs seen: {[str(c) for c in csvs]}")
    rows = list(csv.DictReader(open(cpath, newline="", encoding="utf-8-sig")))
    cols = list(rows[0].keys())
    print(f"{len(imgs)} images; CSV {cpath} has {len(rows)} rows, columns {cols}")
    for r in rows[:3]: print("  ", r)
    print("example image paths:", [str(p.relative_to(root)) for p in imgs[:3]])
    if a.inspect: return 0

    fc = pick(cols, a.file_col, "file", "image", "name", "path"); lc = pick(cols, a.label_col, "label", "class", "type")
    pc = pick(cols, a.patient_col, "patient"); sc = pick(cols, a.split_col, "split", "set", "subset")
    miss = [n for n, c in (("file", fc), ("label", lc), ("patient", pc), ("split", sc)) if c is None]
    if miss: sys.exit(f"could not find column(s) {miss} in {cols}; pass --file-col/--label-col/--patient-col/--split-col")
    print(f"using columns: file={fc} label={lc} patient={pc} split={sc}")

    by_name = defaultdict(list)
    for p in imgs: by_name[p.name].append(p)
    out, bad = [], defaultdict(int)
    for r in rows:
        name = Path(r[fc]).name
        cands = by_name.get(name, [])
        if len(cands) != 1: bad["file_missing" if not cands else "file_ambiguous"] += 1; continue
        p = cands[0]; sp = NORM.get(r[sc].strip().lower())
        if sp is None: bad["unknown_split"] += 1; continue
        try:
            with Image.open(p) as im: w, h = im.size; sh = sharpness(im)
        except Exception: bad["corrupt"] += 1; continue
        out.append(dict(path=str(p), dataset="ku_optofil_pbc", label=r[lc].strip(), group=f"ku_optofil_pbc:{r[pc].strip()}",
                        sha256=hashlib.sha256(p.read_bytes()).hexdigest(), width=w, height=h, sharpness=round(sh, 2),
                        blurred=int(sh < a.min_sharpness), licence=reg["licence"], split=sp))
    if not out: sys.exit(f"no rows matched. problems: {dict(bad)}")
    seen, uniq = set(), []
    for r in out:
        if r["sha256"] in seen: bad["duplicate"] += 1; continue
        seen.add(r["sha256"]); uniq.append(r)
    # leakage check: no patient may appear in two splits
    sp_of = defaultdict(set)
    for r in uniq: sp_of[r["group"]].add(r["split"])
    leaks = [g for g, s in sp_of.items() if len(s) > 1]
    if leaks: sys.exit(f"{len(leaks)} patients appear in more than one split, e.g. {leaks[:3]} - this is not a patient-level split; stop")
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(uniq[0].keys())); w.writeheader(); w.writerows(uniq)
    per = defaultdict(lambda: defaultdict(int))
    for r in uniq: per[r["split"]][r["label"]] += 1
    rep = dict(images=len(uniq), patients=len(sp_of), problems=dict(bad), per_split={k: dict(v) for k, v in per.items()})
    Path(a.out).with_suffix(".report.json").write_text(json.dumps(rep, indent=2)); print(json.dumps(rep, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
