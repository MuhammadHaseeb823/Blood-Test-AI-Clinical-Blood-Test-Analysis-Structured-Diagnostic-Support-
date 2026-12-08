#!/usr/bin/env python3
"""Add MLL23 cells to the KU-Optofil manifest, giving one multi-source training manifest for white cell model v0.4.0.

  python build_multisource_manifest.py --ku manifest_resplit.csv --mll23 /kaggle/temp/mll23 --work /kaggle/temp/mll23_img --out manifest_v040.csv

PLAN, FIXED BEFORE TRAINING (8 Dec 2026) - see V040_PLAN.md.
 * KU-Optofil rows are kept exactly as they are, with the authors' patient-level split.
 * MLL23 (CC BY 4.0, LMU ethics 25-0744) adds up to --cap (2000) images per class, chosen with seed 0 from the sorted names.
   Class names are mapped to the model's 13 classes: basophil, eosinophil, lymphocyte, monocyte, lymphocyte_reactive->reactive_lymphocyte,
   myeloblast->blast, metamyelocyte, myelocyte, neutrophil_band->band_neutrophil, neutrophil_segmented->segmented_neutrophil, normoblast->erythroblast.
   promyelocyte and the atypical classes are NOT used (no matching class).
 * MLL23 has no patient IDs, so its images are split 80/10/10 at random (seed 0). These splits are only for early stopping and an internal check;
   they are optimistic because one patient can be in several splits. The real outside test is Acevedo, which is never used here.
 * Every MLL23 image is a different group, so the patient-leakage check does not apply to it (reported, not hidden).
"""
import argparse, csv, hashlib, io, json, random, sys, zipfile
from collections import defaultdict
from pathlib import Path

MAP = {"basophil": "basophil", "eosinophil": "eosinophil", "lymphocyte": "lymphocyte", "lymphocyte_reactive": "reactive_lymphocyte", "monocyte": "monocyte",
       "myeloblast": "blast", "metamyelocyte": "metamyelocyte", "myelocyte": "myelocyte", "neutrophil_band": "band_neutrophil",
       "neutrophil_segmented": "segmented_neutrophil", "normoblast": "erythroblast"}
IMG = {".tif", ".tiff", ".png", ".jpg", ".jpeg", ".bmp"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ku", required=True); ap.add_argument("--mll23", required=True); ap.add_argument("--work", required=True)
    ap.add_argument("--out", default="manifest_v040.csv"); ap.add_argument("--cap", type=int, default=2000)
    a = ap.parse_args()
    from PIL import Image
    rows = list(csv.DictReader(open(a.ku, newline="", encoding="utf-8")))
    fields = list(rows[0].keys()); n_ku = len(rows)
    work = Path(a.work); work.mkdir(parents=True, exist_ok=True); rng = random.Random(0); added = defaultdict(int); missing = []
    for cls, label in MAP.items():
        zp = next((p for p in Path(a.mll23).rglob(cls + ".zip")), None)
        if zp is None: missing.append(cls); continue
        zf = zipfile.ZipFile(zp)
        names = sorted(n for n in zf.namelist() if Path(n).suffix.lower() in IMG and "__MACOSX" not in n)
        pick = names if len(names) <= a.cap else rng.sample(names, a.cap)
        pick = sorted(pick); rng.shuffle(pick)
        for i, n in enumerate(pick):
            data = zf.read(n); dest = work / cls / (Path(n).stem + ".png"); dest.parent.mkdir(parents=True, exist_ok=True)
            im = Image.open(io.BytesIO(data)).convert("RGB"); im.save(dest)
            split = "train" if i < 0.8 * len(pick) else ("val" if i < 0.9 * len(pick) else "test")
            r = {k: "" for k in fields}
            r.update(path=str(dest), dataset="mll23_wbc", label=label, group=f"mll23_wbc:{cls}:{Path(n).stem}", sha256=hashlib.sha256(data).hexdigest(),
                     width=im.size[0], height=im.size[1], sharpness="", blurred=0, licence="CC BY 4.0", split=split)
            rows.append(r); added[label] += 1
        print(cls, "->", label, len(pick), flush=True)
    if missing: sys.exit(f"MLL23 zips missing: {missing}")
    seen, uniq, dup = set(), [], 0
    for r in rows:
        if r["sha256"] in seen: dup += 1; continue
        seen.add(r["sha256"]); uniq.append(r)
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields); w.writeheader(); w.writerows(uniq)
    per = defaultdict(lambda: defaultdict(int))
    for r in uniq: per[r["split"]][r["label"]] += 1
    rep = dict(ku_rows=n_ku, mll23_added=dict(added), duplicates_removed=dup, total=len(uniq), per_split={k: dict(v) for k, v in per.items()},
               manifest_sha256=hashlib.sha256(Path(a.out).read_bytes()).hexdigest())
    Path(a.out).with_suffix(".report.json").write_text(json.dumps(rep, indent=2)); print(json.dumps(rep, indent=2))


if __name__ == "__main__":
    sys.exit(main())
