#!/usr/bin/env python3
"""Fix thin validation coverage WITHOUT touching the test split.

  python prepare_resplit.py                      # manifest.csv -> manifest_resplit.csv + manifest_resplit.report.json

Moves whole patients from train to val (never splits a patient) until every class has at least --min-val-patients
patients in val. Test patients are never moved. Seeded and reported, so the change is documented.
Use it only when the report of the authors' split shows classes missing or tiny in validation.
"""
import argparse, csv, json, random, sys
from collections import defaultdict
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default="manifest.csv"); ap.add_argument("--out", default="manifest_resplit.csv")
    ap.add_argument("--min-val-patients", type=int, default=2); ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    rows = list(csv.DictReader(open(a.manifest, newline="", encoding="utf-8")))
    split_of = {}
    for r in rows:
        split_of.setdefault(r["group"], set()).add(r["split"])
    bad = [g for g, s in split_of.items() if len(s) > 1]
    if bad: sys.exit(f"input is not patient-level ({len(bad)} patients in >1 split)")
    split_of = {g: next(iter(s)) for g, s in split_of.items()}
    classes_of, n_img = defaultdict(set), defaultdict(int)
    for r in rows:
        classes_of[r["group"]].add(r["label"]); n_img[(r["group"], r["label"])] += 1
    all_classes = sorted({r["label"] for r in rows}); rng = random.Random(a.seed); moved = []

    def val_patients(c): return [g for g, s in split_of.items() if s == "val" and c in classes_of[g]]
    # rarest classes first, so scarce patients are used where they matter most
    order = sorted(all_classes, key=lambda c: sum(1 for g in classes_of if c in classes_of[g]))
    for c in order:
        need = a.min_val_patients - len(val_patients(c))
        cands = [g for g, s in split_of.items() if s == "train" and c in classes_of[g]]
        n_train_after = len(cands) - max(need, 0)
        if need > 0 and n_train_after < 3:
            print(f"WARNING {c}: only {len(cands)} train patients; moving {need} would leave {n_train_after} for training - skipped"); continue
        rng.shuffle(cands)
        for g in cands[:max(need, 0)]:
            split_of[g] = "val"; moved.append(dict(patient=g, for_class=c, images=sum(n_img[(g, k)] for k in classes_of[g])))
    for r in rows: r["split"] = split_of[r["group"]]
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
    pp, im = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int))
    for g, s in split_of.items():
        for c in classes_of[g]: pp[c][s] += 1
    for r in rows: im[r["label"]][r["split"]] += 1
    rep = dict(note="test split unchanged; patients moved train->val only", moved=moved, patients_per_class_split={c: dict(v) for c, v in pp.items()},
               images_per_class_split={c: dict(v) for c, v in im.items()})
    Path(a.out).with_suffix(".report.json").write_text(json.dumps(rep, indent=2))
    print(f"moved {len(moved)} patient moves"); print("class  test/train/val patients")
    for c in all_classes: print(f"{c:22s}", pp[c]["test"], pp[c]["train"], pp[c]["val"], "| val images", im[c]["val"])


if __name__ == "__main__":
    sys.exit(main())
