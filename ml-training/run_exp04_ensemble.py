#!/usr/bin/env python3
"""EXP-04: average the three v0.5.0 seed models (EXP-03) on Acevedo. Plan: EXP04_PLAN.md (fixed before scoring). CPU only, a few minutes.
  python run_exp04_ensemble.py --acevedo <Acevedo folder with basophil, ig, erythroblast ...> --out /kaggle/working/exp04
Writes ensemble_scores.json and prints it, plus the rule result."""
import argparse, json, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_acevedo_onnx as EA
from exp02_eval import softmax_run

MODELS = {"v050_s42": "../models/ku_wbc_classifier_v0.5.0/model.onnx", "v050_s1": "experiments/exp03/v050_s1_model.onnx", "v050_s2": "experiments/exp03/v050_s2_model.onnx"}


def score(P, truth):
    ok = np.array([EA.CLASSES[r] in EA.GROUPS[t] for r, t in zip(P.argmax(1), truth)])
    per = {g: float(np.mean([o for o, t in zip(ok, truth) if t == g])) for g in EA.GROUPS}
    keep = P.max(1) >= 0.70
    return dict(raw_accuracy=round(float(ok.mean()), 4), macro_sens=round(float(np.mean(list(per.values()))), 4), per_group={k: round(v, 3) for k, v in per.items()},
                referral_0_70=dict(kept_share=round(float(keep.mean()), 3), kept_accuracy=round(float(ok[keep].mean()), 4) if keep.any() else None, wrong_but_kept=int((~ok & keep).sum())))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--acevedo", required=True); ap.add_argument("--out", default="."); ap.add_argument("--batch", type=int, default=64); a = ap.parse_args()
    import onnxruntime as ort
    files = [(p, EA.FOLDER[p.parent.name.lower()]) for p in sorted(Path(a.acevedo).rglob("*"))
             if not p.name.startswith(".") and p.suffix.lower() in {".jpg", ".jpeg", ".png"} and "__MACOSX" not in p.parts and p.parent.name.lower() in EA.FOLDER]
    if not files: sys.exit("no Acevedo images found under --acevedo")
    truth = [g for _, g in files]; print(len(files), "images", flush=True)
    sessions = {k: ort.InferenceSession(v, providers=["CPUExecutionProvider"]) for k, v in MODELS.items()}
    probs = {k: [] for k in MODELS}
    for i in range(0, len(files), a.batch):
        x = np.stack([EA.load(p) for p, _ in files[i:i + a.batch]])
        for k, s in sessions.items(): probs[k].append(softmax_run(s, x))
        if (i // a.batch) % 40 == 0: print(f"  {i}/{len(files)}", flush=True)
    P = {k: np.concatenate(v) for k, v in probs.items()}
    res = {"n": len(files), "members": {k: score(v, truth) for k, v in P.items()}, "ensemble": score(np.mean(list(P.values()), axis=0), truth)}
    m = [res["members"][k] for k in MODELS]; mean_macro = float(np.mean([x["macro_sens"] for x in m])); mean_wbk = float(np.mean([x["referral_0_70"]["wrong_but_kept"] for x in m]))
    e = res["ensemble"]
    res["rule"] = dict(mean_member_macro_sens=round(mean_macro, 4), mean_member_wrong_but_kept=round(mean_wbk, 1),
                       ensemble_macro_higher_than_mean=bool(e["macro_sens"] > mean_macro), ensemble_wrong_but_kept_not_higher=bool(e["referral_0_70"]["wrong_but_kept"] <= mean_wbk),
                       best_member_macro_sens=max(x["macro_sens"] for x in m))
    res["rule"]["verdict"] = "better than a single seed" if res["rule"]["ensemble_macro_higher_than_mean"] and res["rule"]["ensemble_wrong_but_kept_not_higher"] else "not shown better than a single seed"
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True); (out / "ensemble_scores.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    sys.exit(main())
