#!/usr/bin/env python3
"""Outside test of v0.4.0 on Acevedo (never used in training), against v0.3.0 on the SAME images. Same groups and scoring as external_acevedo_onnx.py.

  python test_v040_acevedo.py --data /kaggle/input/<dataset> --model runs/v040/model.onnx --out runs/v040 --threshold 0.7

PLAN, FIXED BEFORE TRAINING (8 Dec 2026): one run, no tuning. Primary = raw 13-class accuracy on the 7 comparable groups (a prediction counts as right if it
falls inside the group's classes; no renormalisation) and macro mean sensitivity. v0.3.0 reference: 0.7296 raw / see model card. Secondary: paired exact McNemar
v0.4.0 vs v0.3.0, referral at the threshold given. Success = v0.4.0 raw accuracy above v0.3.0 with a McNemar p below 0.05; otherwise it is reported as not better.
Limits as in external_acevedo_onnx.py (no patient IDs, normal cells only). Research only."""
import argparse, json, sys, hashlib
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_acevedo_onnx as E


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--model", required=True); ap.add_argument("--out", default=".")
    ap.add_argument("--threshold", type=float, default=0.7); ap.add_argument("--batch", type=int, default=64)
    a = ap.parse_args(); import onnxruntime as ort
    files = []
    for p in sorted(Path(a.data).rglob("*")):
        if not p.name.startswith(".") and p.suffix.lower() in {".jpg", ".jpeg", ".png"} and "__MACOSX" not in p.parts and p.parent.name.lower() in E.FOLDER: files.append((p, E.FOLDER[p.parent.name.lower()]))
    if not files: sys.exit("no Acevedo images found under --data")
    names = list(E.GROUPS); cols = [[E.CLASSES.index(c) for c in E.GROUPS[g]] for g in names]
    S = {"v0.4.0": ort.InferenceSession(a.model, providers=["CPUExecutionProvider"]), "v0.3.0": E.get_model("v0.3.0", None, "/tmp/bti_models")}
    thr = {"v0.4.0": a.threshold, "v0.3.0": E.MODELS["v0.3.0"][2]}; P = {m: [] for m in S}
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
    b = int((ok["v0.4.0"] & ~ok["v0.3.0"]).sum()); c = int((~ok["v0.4.0"] & ok["v0.3.0"]).sum())
    res["paired"] = dict(only_v040_right=b, only_v030_right=c, mcnemar_exact_p=round(E.mcnemar_exact(b, c), 6))
    res["outcome"] = "better" if res["v0.4.0"]["raw_accuracy"] > res["v0.3.0"]["raw_accuracy"] and res["paired"]["mcnemar_exact_p"] < 0.05 else "NOT shown to be better"
    Path(a.out).mkdir(parents=True, exist_ok=True); (Path(a.out) / "acevedo_v040_results.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    sys.exit(main())
