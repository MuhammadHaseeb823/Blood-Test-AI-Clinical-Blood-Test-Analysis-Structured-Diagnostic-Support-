#!/usr/bin/env python3
"""Per-class sensitivity with Wilson 95% intervals for a red cell run, the pre-registered spherocyte/target-cell rule, and the colour-only check.
  python rbc_transfer_report.py --pred runs/hold_tyas/predictions_test.csv --manifest rbc_manifests/manifest_rbc_hold_tyas_rbc.csv --out report_hold_tyas.json
The colour check trains a logistic regression on mean and standard deviation of R,G,B per crop (train rows of a source) and tests it on that source's test rows.
Plan: RBC_V020_PLAN.md. Image-level intervals are optimistic (few patients)."""
import argparse, csv, json, math
from collections import Counter, defaultdict


def wilson(k, n, z=1.96):
    if n == 0: return (None, None)
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return round(max(0.0, (c - h) / d), 4), round(min(1.0, (c + h) / d), 4)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--pred", default=""); ap.add_argument("--manifest"); ap.add_argument("--out", default="rbc_report.json")
    ap.add_argument("--colour-source", default="", help="dataset id whose colour-only baseline to compute, e.g. chula_rbc12")
    ap.add_argument("--scale", action="store_true", help="standardise the colour features first (EXP-08); absent = as in the earlier red cell run")
    a = ap.parse_args()
    rows = list(csv.DictReader(open(a.pred, newline=""))) if a.pred else []; cols = [c for c in rows[0] if c.startswith("pred_")] if rows else []
    hit, tot, conf = Counter(), Counter(), defaultdict(Counter)
    for r in rows:
        p = max(cols, key=lambda c: float(r[c]))[5:]; tot[r["true"]] += 1; conf[r["true"]][p] += 1
        if p == r["true"]: hit[r["true"]] += 1
    per = {c: dict(n=tot[c], sensitivity=round(hit[c] / tot[c], 4), wilson95=wilson(hit[c], tot[c]), most_common_wrong=[(k, v) for k, v in conf[c].most_common(3) if k != c][:2]) for c in sorted(tot)}
    out = dict(pred=a.pred, n=len(rows), accuracy=round(sum(hit.values()) / len(rows), 4) if rows else None, per_class=per)
    ok = {c: (per[c]["sensitivity"] >= 0.60 and (per[c]["wilson95"][0] or 0) > 0.50) for c in ("spherocyte", "target_cell") if c in per}
    out["rule_this_direction"] = ok
    out["note"] = "The plan rule needs BOTH directions (Chula to Tyas and Tyas to Chula) to pass for each of spherocyte and target_cell."
    if a.manifest and a.colour_source:
        import numpy as np
        from PIL import Image
        from sklearn.linear_model import LogisticRegression
        m = [r for r in csv.DictReader(open(a.manifest, newline="")) if r["dataset"] == a.colour_source]
        def feat(r):
            x = np.asarray(Image.open(r["path"]).convert("RGB"), float); return list(x.mean((0, 1))) + list(x.std((0, 1)))
        tr = [r for r in m if r["split"] == "train"]; te = [r for r in m if r["split"] == "test"]
        if tr and te:
            clf = LogisticRegression(max_iter=2000, class_weight="balanced")
            if a.scale:
                from sklearn.pipeline import make_pipeline; from sklearn.preprocessing import StandardScaler
                clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000, class_weight="balanced"))
            clf.fit([feat(r) for r in tr], [r["label"] for r in tr])
            pr = clf.predict([feat(r) for r in te]); acc = float(np.mean([p == r["label"] for p, r in zip(pr, te)]))
            maj = Counter(r["label"] for r in te).most_common(1)[0][1] / len(te)
            out["colour_only_baseline"] = dict(source=a.colour_source, accuracy=round(acc, 4), majority_class_share=round(maj, 4), classes=len(set(r["label"] for r in te)),
                                               verdict="colour alone predicts the class well: results for this source are possibly colour-driven" if acc > max(0.5, maj + 0.15) else "colour alone does not separate the classes strongly")
    open(a.out, "w").write(json.dumps(out, indent=2)); print(json.dumps(out, indent=2))


if __name__ == "__main__": main()
