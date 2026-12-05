#!/usr/bin/env python3
"""Step 1: build a manifest with a PATIENT-LEVEL (group-level) train/val/test split.

Layout expected:  datasets/<dataset_id>/<class_name>/<image files>
Every <dataset_id> must exist in dataset_register.csv with licence_verified == YES, otherwise it is skipped
(override with --allow-unverified for private experiments only).

Group id (the thing that must never straddle train/test) is taken from the file name with --group-regex
(first capture group), e.g. "^(P\\d+)_" for "P012_cell_004.jpg". If no regex is given every image is its own group,
which CANNOT exclude patient leakage - the report says so loudly.
"""
import argparse, csv, hashlib, json, random, re, sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

EXT = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sharpness(img: Image.Image) -> float:
    """Variance of a Laplacian-like filter on grayscale: low = blurred."""
    a = np.asarray(img.convert("L").resize((128, 128)), dtype=np.float32)
    lap = -4 * a[1:-1, 1:-1] + a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]
    return float(lap.var())


def load_register(path: Path) -> dict:
    with open(path, newline="", encoding="utf-8") as f:
        return {r["dataset_id"]: r for r in csv.DictReader(f)}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--datasets", default="datasets")
    ap.add_argument("--register", default="dataset_register.csv")
    ap.add_argument("--out", default="manifest.csv")
    ap.add_argument("--group-regex", default=None, help="regex whose first group is the patient/slide id")
    ap.add_argument("--split", default="0.70,0.15,0.15")
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--min-sharpness", type=float, default=5.0)
    ap.add_argument("--allow-unverified", action="store_true")
    a = ap.parse_args()

    tr, va, te = [float(x) for x in a.split.split(",")]
    assert abs(tr + va + te - 1) < 1e-6, "split must sum to 1"
    reg = load_register(Path(a.register))
    rx = re.compile(a.group_regex) if a.group_regex else None

    rows, skipped, seen = [], defaultdict(int), {}
    for ds_dir in sorted(p for p in Path(a.datasets).iterdir() if p.is_dir()):
        r = reg.get(ds_dir.name)
        if r is None:
            print(f"SKIP {ds_dir.name}: not in {a.register}", file=sys.stderr); skipped["not_registered"] += 1; continue
        if r.get("licence_verified", "").upper() != "YES" and not a.allow_unverified:
            print(f"SKIP {ds_dir.name}: licence_verified != YES (verify the licence and ethics statement first)", file=sys.stderr); skipped["licence_unverified"] += 1; continue
        for cls_dir in sorted(p for p in ds_dir.iterdir() if p.is_dir()):
            for f in sorted(cls_dir.rglob("*")):
                if f.suffix.lower() not in EXT:
                    continue
                try:
                    with Image.open(f) as im:
                        im.verify()
                    with Image.open(f) as im:
                        w, h = im.size
                        sh = sharpness(im)
                except Exception:
                    skipped["corrupt"] += 1; continue
                digest = sha256(f)
                if digest in seen:
                    skipped["duplicate"] += 1; continue
                seen[digest] = 1
                m = rx.search(f.name) if rx else None
                group = f"{ds_dir.name}:{m.group(1)}" if m else f"{ds_dir.name}:img:{digest[:12]}"
                rows.append(dict(path=str(f), dataset=ds_dir.name, label=cls_dir.name, group=group, sha256=digest, width=w, height=h,
                                 sharpness=round(sh, 2), blurred=int(sh < a.min_sharpness), licence=r["licence"]))
    if not rows:
        print("No usable images found.", file=sys.stderr); return 1

    # group-level split, stratified by the majority label of each group
    by_group = defaultdict(list)
    for r in rows:
        by_group[r["group"]].append(r)
    rng = random.Random(a.seed)
    by_label = defaultdict(list)
    for g, items in by_group.items():
        maj = max(set(i["label"] for i in items), key=[i["label"] for i in items].count)
        by_label[maj].append(g)
    assign = {}
    for lab, groups in by_label.items():
        rng.shuffle(groups)
        n = len(groups); n_te = max(1, round(n * te)) if n >= 3 else 0; n_va = max(1, round(n * va)) if n >= 3 else 0
        for i, g in enumerate(groups):
            assign[g] = "test" if i < n_te else "val" if i < n_te + n_va else "train"
    for r in rows:
        r["split"] = assign[r["group"]]

    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)

    counts = defaultdict(lambda: defaultdict(int))
    for r in rows:
        counts[r["split"]][r["label"]] += 1
    singletons = sum(1 for g, i in by_group.items() if len(i) == 1)
    report = dict(images=len(rows), groups=len(by_group), skipped=dict(skipped), per_split={k: dict(v) for k, v in counts.items()},
                  blurred=sum(r["blurred"] for r in rows), seed=a.seed,
                  leakage_warning=("No --group-regex given (or no match): every image is its own group, so images from the same patient CAN end up in train and test. "
                                   "Results will be optimistic. Supply patient/slide ids." if singletons == len(by_group) else None))
    Path(a.out).with_suffix(".report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
