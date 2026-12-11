#!/usr/bin/env python3
"""Add Park multi-focus cells to the v0.4.0 training manifest -> manifest_v050.csv. Plan: V050_PLAN.md (fixed before training).
  python build_manifest_v050.py --base manifest_v040.csv --park /kaggle/temp/park.zip --work /kaggle/temp/park_img --out manifest_v050.csv"""
import argparse, csv, hashlib, json, random, sys, zipfile
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import external_park_onnx as PK

ROOT = "multi-focus-wbc-dataset/"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True); ap.add_argument("--park", required=True); ap.add_argument("--work", required=True)
    ap.add_argument("--out", default="manifest_v050.csv"); ap.add_argument("--cap", type=int, default=1500); ap.add_argument("--planes", type=int, default=2)
    a = ap.parse_args(); from PIL import Image
    rows = list(csv.DictReader(open(a.base, newline="", encoding="utf-8"))); fields = list(rows[0].keys()); n_base = len(rows)
    if Path(a.park).is_dir():  # Kaggle may have unpacked an uploaded zip: read from the folder that holds the top-level labels.csv
        top = min((p for p in Path(a.park).rglob("labels.csv") if (p.parent / "slide_number.csv").exists()), key=lambda p: len(p.parts)).parent
        class _D:
            def read(self, n): return (top / n[len(ROOT):] if n.startswith(ROOT) else top / n).read_bytes()
        zf = _D()
    else: zf = zipfile.ZipFile(a.park)
    lab = list(csv.DictReader(zf.read(ROOT + "labels.csv").decode("utf-8-sig").splitlines()))
    slide = {r["img_num"]: r["slide_num"] for r in csv.DictReader(zf.read(ROOT + "slide_number.csv").decode("utf-8-sig").splitlines())}
    tab = {l: PK.target(l) for l in {r["label"] for r in lab}}
    bad = [l for l, t in tab.items() if t is None]
    if bad: sys.exit(f"labels match no rule: {bad}")
    by = defaultdict(list)
    for r in lab:
        if tab[r["label"]] in PK.ACCEPT: by[tab[r["label"]]].append(r["img_num"])
    slides = sorted({slide[i] for v in by.values() for i in v}, key=int); rng = random.Random(0); order = slides[:]; rng.shuffle(order)
    sp = {s: ("train" if k < 0.8 * len(order) else ("val" if k < 0.9 * len(order) else "test")) for k, s in enumerate(order)}
    work = Path(a.work); work.mkdir(parents=True, exist_ok=True); added = defaultdict(int); cells = defaultdict(int); prng = random.Random(0)
    for cls in PK.ACCEPT:
        ids = sorted(by[cls], key=int); pick = ids if len(ids) <= a.cap else random.Random(0).sample(ids, a.cap)
        for cid in sorted(pick, key=int):
            for z in sorted(prng.sample(range(1, 9), a.planes)):
                data = zf.read(f"{ROOT}{cid}_{z}.jpg"); dest = work / cls / f"{cid}_{z}.jpg"; dest.parent.mkdir(parents=True, exist_ok=True); dest.write_bytes(data)
                from io import BytesIO
                w, h = Image.open(BytesIO(data)).size
                r = {k: "" for k in fields}
                r.update(path=str(dest), dataset="park_multifocus_wbc", label=cls, group=f"park_multifocus_wbc:slide{slide[cid]}", sha256=hashlib.sha256(data).hexdigest(), width=w, height=h,
                         sharpness="", blurred=0, licence="CC0 1.0", split=sp[slide[cid]])
                rows.append(r); added[cls] += 1
            cells[cls] += 1
        print(cls, cells[cls], "cells", flush=True)
    seen, uniq, dup = set(), [], 0
    for r in rows:
        if r["sha256"] in seen: dup += 1; continue
        seen.add(r["sha256"]); uniq.append(r)
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields); w.writeheader(); w.writerows(uniq)
    per = defaultdict(lambda: defaultdict(int)); ds = defaultdict(int)
    for r in uniq: per[r["split"]][r["label"]] += 1; ds[r["dataset"]] += 1
    leak = len({r["group"] for r in uniq if r["split"] == "train" and r["dataset"].startswith("park")} & {r["group"] for r in uniq if r["split"] != "train" and r["dataset"].startswith("park")})
    rep = dict(base_rows=n_base, park_rows_added=dict(added), park_cells=dict(cells), duplicates_removed=dup, total=len(uniq), by_dataset=dict(ds), park_slides_in_two_splits=leak,
               per_split={k: dict(v) for k, v in per.items()}, manifest_sha256=hashlib.sha256(Path(a.out).read_bytes()).hexdigest())
    Path(a.out).with_suffix(".report.json").write_text(json.dumps(rep, indent=2)); print(json.dumps(rep, indent=2))


if __name__ == "__main__":
    sys.exit(main())
