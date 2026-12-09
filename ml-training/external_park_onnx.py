#!/usr/bin/env python3
"""Second outside test of white cell model v0.4.0 (vs v0.3.0) on the Park et al. multi-focus WBC dataset
(Sci Data 11, 2024, doi 10.1038/s41597-024-03938-1; data CC0, figshare 10.6084/m9.figshare.26781052; IRB S2019-2564-0004, written consent waived, no identifiers).
Never used in training.

  python external_park_onnx.py --zip /kaggle/temp/park.zip --out /kaggle/working/v040 [--models-dir runs/v040-parent]

PLAN, FIXED 8 Dec 2026 BEFORE ANY IMAGE WAS OPENED (only labels.csv / slide_number.csv had been read):
 Data: the main folder only (25,773 cell stacks, 72 patients, 200x200 px crops, 10 focal planes per cell named <cell>_<z>.jpg); the 'validation' folder is not used.
 Images: z = 4 is the primary plane (chosen now, not by looking at results). z = 0 and z = 9 (the two extreme planes) are run on the same cells as a focus-sensitivity check only.
 Cells: up to --cap (1000) per scored class, random seed 0 from the sorted cell numbers; classes with fewer are used whole. Whole 200x200 image resized to 224 (no ROI cropping), as in the other tests.
 Label mapping (by label name; the real names, seen in labels.csv before any image was opened, include abbreviations n_rbc, g_plt, agg_plt, unk_wbc, which were added to the rules at that point - no results had been seen; rules below; the script stops before opening any image if a label matches no rule):
   seg*->segmented_neutrophil; band*->band_neutrophil; eosin*->eosinophil; baso*->basophil; lymph* (not abnormal/atypical)->lymphocyte OR reactive_lymphocyte;
   mono*->monocyte; meta*->metamyelocyte; myelo*->myelocyte; blast->blast; nucleated/nrbc/erythro->erythroblast; giant*->giant_platelet; aggregated/cluster->platelet_cluster.
   NOT scored (no matching class): abnormal lymphocyte, promyelocyte, immature WBC, smudge, broken, unknown, artifact.
 Scoring: raw 13-class argmax (no renormalisation); a cell is right if the top class is one of the accepted classes.
 Primary: macro-mean sensitivity over scored classes with at least 30 cells; overall accuracy over scored cells.
 Uncertainty: 95% intervals by resampling whole SLIDES (slide_number.csv) 1,000 times (seed 0), so patient clustering is respected; Wilson intervals per class are cell-level (too narrow).
 Success rule for "the v0.4.0 gain holds on a third source": v0.4.0 macro-sensitivity above v0.3.0 AND exact McNemar p < 0.05 on the scored cells AND the slide-resampled 95% interval of
   (v0.4.0 minus v0.3.0 macro-sensitivity) excludes 0. Otherwise it is reported as "not shown to hold". No threshold or setting is changed after seeing results. One run.
 Also reported: every class's sensitivity (including both platelet classes, untested before), normal cells called blast, referral (0.70 / 0.759) kept share and accuracy, the three focal planes.
 Limits: one source (one 50x microscope set-up, Korean hospital), cell mix set by the cap not by prevalence, 18-class labels with an expert-review process but no inter-observer figures here,
 plane choice fixed rather than best-focus. Research only. Not validated for clinical use.
Writes park_onnx_results.json and park_onnx_predictions.csv in --out."""
import argparse, csv, json, re, sys, random, zipfile
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_mll23_onnx as E

E.MODELS["v0.4.0"] = ("ku_wbc_classifier_v0.4.0", "416b1d55f571fb7307042f9cd79c92bb26239d035ecf873dcdfc4c1c030c1019", 0.70)
RUN = ["v0.4.0", "v0.3.0"]
RULES = [  # (regex on lower-case label with spaces/hyphens as _, target key); first match wins
    (r"abnormal|atypical", "UNSCORED"), (r"promyelo", "UNSCORED"), (r"immature", "UNSCORED"), (r"smudge|broken|unknown|unk_|artifact|artefact", "UNSCORED"),
    (r"^seg|segmented", "segmented_neutrophil"), (r"band", "band_neutrophil"), (r"eosin", "eosinophil"), (r"baso", "basophil"), (r"lymph", "lymphocyte"),
    (r"mono", "monocyte"), (r"meta", "metamyelocyte"), (r"myelo", "myelocyte"), (r"blast", "blast"), (r"n_rbc|nucleated|nrbc|erythro", "erythroblast"),
    (r"giant|^g_plt", "giant_platelet"), (r"agg_plt|aggreg|cluster|clump", "platelet_cluster")]
ACCEPT = {"segmented_neutrophil": ["segmented_neutrophil"], "band_neutrophil": ["band_neutrophil"], "eosinophil": ["eosinophil"], "basophil": ["basophil"],
          "lymphocyte": ["lymphocyte", "reactive_lymphocyte"], "monocyte": ["monocyte"], "metamyelocyte": ["metamyelocyte"], "myelocyte": ["myelocyte"], "blast": ["blast"],
          "erythroblast": ["erythroblast"], "giant_platelet": ["giant_platelet"], "platelet_cluster": ["platelet_cluster"]}
NORMAL = ["basophil", "eosinophil", "lymphocyte", "monocyte", "band_neutrophil", "segmented_neutrophil"]
ZP = 4; ZS = [0, 9]


def target(label):
    k = re.sub(r"[\s\-]+", "_", label.strip().lower())
    for rx, t in RULES:
        if re.search(rx, k): return t
    return None


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--zip", required=True); ap.add_argument("--out", default="."); ap.add_argument("--models-dir", default=None)
    ap.add_argument("--cap", type=int, default=1000); ap.add_argument("--batch", type=int, default=64)
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    zf = zipfile.ZipFile(a.zip); root = "multi-focus-wbc-dataset/"
    lab = list(csv.DictReader(zf.read(root + "labels.csv").decode("utf-8-sig").splitlines()))
    slide = {r["img_num"]: r["slide_num"] for r in csv.DictReader(zf.read(root + "slide_number.csv").decode("utf-8-sig").splitlines())}
    counts = Counter(r["label"] for r in lab); table = {l: target(l) for l in counts}
    print("label -> target (cells)"); [print(f"  {l:28s} -> {table[l]}  ({counts[l]})") for l in sorted(counts, key=lambda x: -counts[x])]
    bad = [l for l, t in table.items() if t is None]
    if bad: sys.exit(f"STOP before opening any image: label(s) match no rule: {bad}. Send me the table above.")
    missing = [t for t in ACCEPT if t not in table.values()]
    if missing: print("NOTE: no cells for", missing)
    by = defaultdict(list)
    for r in lab:
        t = table[r["label"]]
        if t in ACCEPT: by[t].append(r["img_num"])
    items, available = [], {}
    for t in ACCEPT:
        ids = sorted(by[t], key=int); available[t] = len(ids)
        pick = ids if len(ids) <= a.cap else random.Random(0).sample(ids, a.cap)
        items += [(t, i) for i in sorted(pick, key=int)]
    print("cells available:", available, "| used:", len(items), "| slides:", len({slide[i] for _, i in items}), flush=True)
    sess = {m: E.get_model(m, a.models_dir, "/tmp/bti_models") for m in RUN}
    P = {(m, z): [] for m in RUN for z in [ZP] + ZS}
    for z in [ZP] + ZS:
        for i in range(0, len(items), a.batch):
            x = np.stack([E.load(zf.read(f"{root}{c}_{z}.jpg")) for _, c in items[i:i + a.batch]])
            for m, s in sess.items():
                lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P[(m, z)].append(e / e.sum(1, keepdims=True))
            if (i // a.batch) % 25 == 0: print(f"z={z} done", min(i + a.batch, len(items)), "of", len(items), flush=True)
    truth = np.array([t for t, _ in items]); sl = np.array([slide[c] for _, c in items]); classes = list(ACCEPT)
    def correct(m, z):
        pr = np.concatenate(P[(m, z)]).argmax(1); return np.array([E.CLASSES[p] in ACCEPT[t] for t, p in zip(truth, pr)]), pr
    def macro(ok):
        v = [ok[truth == c].mean() for c in classes if (truth == c).sum() >= 30]; return float(np.mean(v))
    res = {"n_cells": len(items), "available": available, "slides_used": int(len(set(sl))), "cap": a.cap, "primary_z": ZP}; okm = {}; pm = {}
    for m in RUN:
        ok, pr = correct(m, ZP); okm[m] = ok; pm[m] = np.concatenate(P[(m, ZP)]); top = pm[m].max(1); thr = E.MODELS[m][2]; keep = top >= thr
        per, conf = {}, {}
        for c in classes:
            idx = np.where(truth == c)[0]
            if len(idx):
                k = int(ok[idx].sum()); lo, hi = E.wilson(k, len(idx)); per[c] = dict(n=len(idx), sensitivity=round(k / len(idx), 3), ci95_cell_level=[round(lo, 3), round(hi, 3)])
                conf[c] = {E.CLASSES[j]: int((pr[idx] == j).sum()) for j in range(len(E.CLASSES)) if (pr[idx] == j).any()}
        nb = int(sum(1 for t, p in zip(truth, pr) if t in NORMAL and E.CLASSES[p] == "blast")); nn = int(sum(t in NORMAL for t in truth))
        res[m] = dict(overall_accuracy=round(float(ok.mean()), 4), macro_sensitivity=round(macro(ok), 4), per_class=per, raw_confusion=conf,
                      normal_cells_called_blast=dict(count=nb, of=nn), referral=dict(threshold=thr, kept_share=round(float(keep.mean()), 3),
                      kept_accuracy=round(float(ok[keep].mean()), 4) if keep.any() else None, wrong_but_kept=int((~ok & keep).sum()), wrong_total=int((~ok).sum())),
                      by_plane={str(z): round(float(correct(m, z)[0].mean()), 4) for z in [ZP] + ZS})
    rng = np.random.default_rng(0); slides = np.array(sorted(set(sl))); idx_by = {s: np.where(sl == s)[0] for s in slides}; bm = {m: [] for m in RUN}; bd = []; bo = {m: [] for m in RUN}
    for _ in range(1000):
        ii = np.concatenate([idx_by[s] for s in rng.choice(slides, len(slides))]); tt = truth[ii]
        for m in RUN:
            ok = okm[m][ii]; v = [ok[tt == c].mean() for c in classes if (tt == c).sum() >= 30]
            bm[m].append(np.mean(v) if v else np.nan); bo[m].append(ok.mean())
        bd.append(bm["v0.4.0"][-1] - bm["v0.3.0"][-1])
    ci = lambda x: [round(float(np.nanpercentile(x, 2.5)), 4), round(float(np.nanpercentile(x, 97.5)), 4)]
    for m in RUN: res[m]["macro_sensitivity_ci95_slide_resampled"] = ci(bm[m]); res[m]["overall_accuracy_ci95_slide_resampled"] = ci(bo[m])
    b = int((okm["v0.4.0"] & ~okm["v0.3.0"]).sum()); c = int((~okm["v0.4.0"] & okm["v0.3.0"]).sum()); dci = ci(bd)
    holds = res["v0.4.0"]["macro_sensitivity"] > res["v0.3.0"]["macro_sensitivity"] and E.mcnemar_exact(b, c) < 0.05 and dci[0] > 0
    res["paired_v040_vs_v030"] = dict(only_v040_right=b, only_v030_right=c, mcnemar_exact_p=round(E.mcnemar_exact(b, c), 6), macro_sensitivity_difference=round(res["v0.4.0"]["macro_sensitivity"] - res["v0.3.0"]["macro_sensitivity"], 4), difference_ci95_slide_resampled=dci)
    res["outcome"] = "gain HOLDS on a third source (rule met)" if holds else "gain NOT shown to hold (rule not met)"
    (out / "park_onnx_results.json").write_text(json.dumps(res, indent=2))
    with open(out / "park_onnx_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["cell", "slide", "true", "v040_pred", "v040_top", "v030_pred", "v030_top"])
        for i, (t, cc) in enumerate(items): w.writerow([cc, sl[i], t, E.CLASSES[pm["v0.4.0"][i].argmax()], round(float(pm["v0.4.0"][i].max()), 4), E.CLASSES[pm["v0.3.0"][i].argmax()], round(float(pm["v0.3.0"][i].max()), 4)])
    print("\nRESULTS (z=4; one microscope set-up; research only)"); print(f"{'class':22s}{'n':>6s}{'v0.4.0':>9s}{'v0.3.0':>9s}")
    for t in classes:
        if t in res["v0.4.0"]["per_class"]: print(f"{t:22s}{res['v0.4.0']['per_class'][t]['n']:6d}{res['v0.4.0']['per_class'][t]['sensitivity']:9.3f}{res['v0.3.0']['per_class'][t]['sensitivity']:9.3f}")
    for m in RUN:
        r = res[m]; print(f"{m}: accuracy {r['overall_accuracy']} {r['overall_accuracy_ci95_slide_resampled']}  macro-sens {r['macro_sensitivity']} {r['macro_sensitivity_ci95_slide_resampled']}  blast-called normals {r['normal_cells_called_blast']['count']}/{r['normal_cells_called_blast']['of']}  referral kept {r['referral']['kept_share']} at {r['referral']['kept_accuracy']}, wrong-but-kept {r['referral']['wrong_but_kept']}/{r['referral']['wrong_total']}  planes {r['by_plane']}")
    print("paired:", res["paired_v040_vs_v030"]); print("OUTCOME:", res["outcome"])
    print("\nWHAT v0.4.0 SAID (true -> model class: count)"); [print("  ", t, "->", ", ".join(f"{k}: {v}" for k, v in sorted(row.items(), key=lambda kv: -kv[1])[:5])) for t, row in res["v0.4.0"]["raw_confusion"].items()]


if __name__ == "__main__":
    sys.exit(main())
