#!/usr/bin/env python3
"""Secondary outside test of v0.5.0 on Acevedo (never used in training), against v0.4.0 on the SAME images. Same groups and raw 13-class scoring as external_acevedo_onnx.py.

  python test_acevedo_vs.py --data /kaggle/input/<dataset> --model runs/v050/model.onnx --label v0.5.0 --ref v0.4.0 --models-dir ../models --out runs/v050 --threshold 0.7

PLAN (V050_PLAN.md, fixed 9 Dec 2026, amended 11 Dec 2026): Acevedo is the only outside test of v0.5.0 (Bodzas could not be downloaded); not a clean test. Re-run 12 Dec 2026 only to also save the per-image predictions and the macro-sensitivity interval. v0.4.0 reference: raw 0.8205.
One run, no tuning. Limits as in external_acevedo_onnx.py (no patient IDs, normal cells only). Research only."""
import argparse, json, sys, hashlib
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_acevedo_onnx as E
import external_mll23_onnx as M
M.MODELS['v0.4.0'] = ('ku_wbc_classifier_v0.4.0', '416b1d55f571fb7307042f9cd79c92bb26239d035ecf873dcdfc4c1c030c1019', 0.70)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--model", required=True); ap.add_argument("--out", default=".")
    ap.add_argument("--threshold", type=float, default=0.7); ap.add_argument("--batch", type=int, default=64); ap.add_argument("--label", default="v0.5.0"); ap.add_argument("--ref", default="v0.4.0"); ap.add_argument("--models-dir", default=None)
    a = ap.parse_args(); import onnxruntime as ort
    files = []
    for p in sorted(Path(a.data).rglob("*")):
        if not p.name.startswith(".") and p.suffix.lower() in {".jpg", ".jpeg", ".png"} and "__MACOSX" not in p.parts and p.parent.name.lower() in E.FOLDER: files.append((p, E.FOLDER[p.parent.name.lower()]))
    if not files: sys.exit("no Acevedo images found under --data")
    names = list(E.GROUPS); cols = [[E.CLASSES.index(c) for c in E.GROUPS[g]] for g in names]
    NEW, REF = a.label, a.ref
    S = {NEW: ort.InferenceSession(a.model, providers=["CPUExecutionProvider"]), REF: M.get_model(REF, a.models_dir, "/tmp/bti_models")}
    thr = {NEW: a.threshold, REF: M.MODELS[REF][2]}; P = {m: [] for m in S}
    for i in range(0, len(files), a.batch):
        x = np.stack([E.load(p) for p, _ in files[i:i + a.batch]])
        for m, s in S.items():
            lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P[m].append(e / e.sum(1, keepdims=True))
    truth = [g for _, g in files]; res = {"n": len(files), "model_sha256": hashlib.sha256(Path(a.model).read_bytes()).hexdigest()}; ok = {}
    for m in S:
        Pm = np.concatenate(P[m]); raw = Pm.argmax(1)
        ok[m] = np.array([E.CLASSES[r] in E.GROUPS[t] for r, t in zip(raw, truth)]); keep = Pm.max(1) >= thr[m]; per = {}
        for g in names:
            idx = [i for i, t in enumerate(truth) if t == g]
            k = int(ok[m][idx].sum()); lo, hi = E.wilson(k, len(idx)); per[g] = dict(n=len(idx), sensitivity=round(k / len(idx), 3), ci95=[round(lo, 3), round(hi, 3)])
        lo, hi = E.wilson(int(ok[m].sum()), len(files))
        res[m] = dict(raw_accuracy=round(float(ok[m].mean()), 4), ci95=[round(lo, 4), round(hi, 4)], macro_sens=round(float(np.mean([v["sensitivity"] for v in per.values()])), 4),
                      per_group=per, referral=dict(threshold=thr[m], kept_share=round(float(keep.mean()), 3), kept_accuracy=round(float(ok[m][keep].mean()), 4) if keep.any() else None,
                                                  wrong_but_kept=int((~ok[m] & keep).sum())))
    b = int((ok[NEW] & ~ok[REF]).sum()); c = int((~ok[NEW] & ok[REF]).sum())
    res["paired_new_vs_ref"] = dict(only_new_right=b, only_ref_right=c, mcnemar_exact_p=round(E.mcnemar_exact(b, c), 6))
    Path(a.out).mkdir(parents=True, exist_ok=True)
    # image-level paired bootstrap of the macro-sensitivity difference (resampling images within each group, 2000 draws, seed 0)
    rng = np.random.default_rng(0); gi = [np.array([i for i, t in enumerate(truth) if t == g]) for g in names]; d = (ok[NEW].astype(float) - ok[REF].astype(float))
    boots = [float(np.mean([d[rng.choice(ix, len(ix))].mean() for ix in gi])) for _ in range(2000)]
    res["macro_sens_difference_vs_ref"] = dict(point=round(float(np.mean([d[ix].mean() for ix in gi])), 4), ci95_image_level=[round(float(np.percentile(boots, 2.5)), 4), round(float(np.percentile(boots, 97.5)), 4)], method="paired bootstrap, images resampled within group, 2000 draws, seed 0; no patient IDs, so optimistic")
    import csv
    with open(Path(a.out) / f"acevedo_{NEW.replace('.','')}_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["image", "true_group", f"{NEW}_top_class", f"{NEW}_max_prob", f"{REF}_top_class", f"{REF}_max_prob"])
        PN, PR = np.concatenate(P[NEW]), np.concatenate(P[REF])
        for k, (p, t) in enumerate(files): w.writerow([p.name, t, E.CLASSES[PN[k].argmax()], round(float(PN[k].max()), 4), E.CLASSES[PR[k].argmax()], round(float(PR[k].max()), 4)])
    res["outcome"] = "better" if res[NEW]["raw_accuracy"] > res[REF]["raw_accuracy"] and res["paired_new_vs_ref"]["mcnemar_exact_p"] < 0.05 else "NOT shown to be better"
    Path(a.out).mkdir(parents=True, exist_ok=True); (Path(a.out) / f"acevedo_{NEW.replace('.','')}_results.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    sys.exit(main())
