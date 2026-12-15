#!/usr/bin/env python3
"""Bodzas outside test of a CANDIDATE model (EXP-01, EXP01_PLAN.md) against v0.4.0, on the same 16,027 images, same scoring as BODZAS_PLAN.md.
Does not touch the frozen test_bodzas.py. v0.4.0's saved probabilities (external_results/bodzas_probabilities.npz) are reused, so only the candidate is run (CPU, about 1 hour).

  pip install onnxruntime pillow numpy
  python bodzas_candidate.py --data PATH_TO_BODZAS_ZIP_OR_FOLDER --candidate PATH_TO_model.onnx --label EXP01 --out ./exp01_bodzas_out
  python bodzas_candidate.py --selfcheck      # re-derives the v0.5.0 vs v0.4.0 numbers from the saved file (no images, no model, seconds)

Rule (fixed in EXP01_PLAN.md): candidate macro-sensitivity higher than v0.4.0 AND exact McNemar p < 0.05 AND the 95% paired-bootstrap interval of the difference above 0
AND normal cells called blast no higher than 1.0%. One run, no tuning. Research only; not clinically validated."""
import argparse, hashlib, json, sys
from pathlib import Path
import numpy as np
import test_bodzas as TB

BASE = Path(__file__).parent / "external_results" / "bodzas_probabilities.npz"


def compare(Pc, Pb, grp, fold, seed=0, draws=2000):
    """Pure function: probabilities (n,13) for candidate and base, group and folder labels per image. Returns the plan's numbers."""
    names = list(TB.GROUPS); ok = {}
    for k, P in (("cand", Pc), ("base", Pb)):
        top = P.argmax(1); ok[k] = np.array([TB.CLASSES[t] in TB.GROUPS[g] for t, g in zip(top, grp)])
    def macro(o): return float(np.mean([o[[i for i, t in enumerate(grp) if t == g]].mean() for g in names if any(t == g for t in grp)]))
    b = int((ok["cand"] & ~ok["base"]).sum()); c = int((~ok["cand"] & ok["base"]).sum()); p = TB.mcnemar_exact(b, c)
    rng = np.random.default_rng(seed); gi = [np.array([i for i, t in enumerate(grp) if t == g]) for g in names if any(t == g for t in grp)]
    d = ok["cand"].astype(float) - ok["base"].astype(float)
    boots = [float(np.mean([d[rng.choice(ix, len(ix))].mean() for ix in gi])) for _ in range(draws)]
    lo, hi = float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))
    normal = np.array([t != "blast" for t in grp]); blast = TB.CLASSES.index("blast")
    cb = float(((Pc.argmax(1) == blast) & normal).sum() / max(1, normal.sum()))
    return dict(candidate_macro=round(macro(ok["cand"]), 4), base_macro=round(macro(ok["base"]), 4), difference=round(macro(ok["cand"]) - macro(ok["base"]), 4),
                ci95=[round(lo, 4), round(hi, 4)], only_candidate_right=b, only_base_right=c, mcnemar_exact_p=round(p, 6),
                candidate_raw_accuracy=round(float(ok["cand"].mean()), 4), base_raw_accuracy=round(float(ok["base"].mean()), 4), candidate_normal_called_blast=round(cb, 4))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data"); ap.add_argument("--candidate"); ap.add_argument("--label", default="EXP01")
    ap.add_argument("--out", default="./exp01_bodzas_out"); ap.add_argument("--batch", type=int, default=32); ap.add_argument("--selfcheck", action="store_true")
    a = ap.parse_args(); z = np.load(BASE, allow_pickle=True); folders = [str(f) for f in z["folders"]]
    grp = [TB.folder_group(f)[0] for f in folders]
    if a.selfcheck:
        r = compare(z["v0_5_0"], z["v0_4_0"], grp, folders); print(json.dumps(r, indent=1)); return
    if not (a.data and a.candidate): sys.exit("--data and --candidate are required")
    src = TB.Source(a.data); items = src.items
    names = np.array([Path(it[1]).name for it in items]); fl = np.array([src.folder(it) for it in items])
    if len(items) != len(z["images"]) or not (names == z["images"]).all() or not (fl == z["folders"]).all():
        sys.exit("The images found are not the same list, in the same order, as the saved v0.4.0 run. Stopping: nothing was scored.")
    import onnxruntime as ort
    f = Path(a.candidate); sha = hashlib.sha256(f.read_bytes()).hexdigest(); print("candidate sha256", sha, flush=True)
    s = ort.InferenceSession(str(f), providers=["CPUExecutionProvider"]); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    from concurrent.futures import ThreadPoolExecutor
    ex = ThreadPoolExecutor(4); P = []
    for i in range(0, len(items), a.batch):
        x = np.stack(list(ex.map(lambda it: TB.load(src.read(it)), items[i:i + a.batch])))
        lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P.append(e / e.sum(1, keepdims=True))
        n = min(i + a.batch, len(items))
        if (n // a.batch) % 20 == 0 or n == len(items): print(f"{n}/{len(items)}", flush=True)
    P = np.concatenate(P).astype(np.float32)
    r = compare(P, z["v0_4_0"], grp, folders); r["candidate_sha256"] = sha; r["label"] = a.label
    met = r["difference"] > 0 and r["mcnemar_exact_p"] < 0.05 and r["ci95"][0] > 0 and r["candidate_normal_called_blast"] <= 0.01
    r["rule_outcome"] = "RULE MET" if met else "RULE NOT MET (report it as not met)"
    (out / "exp01_bodzas_results.json").write_text(json.dumps(r, indent=2)); np.savez_compressed(out / "exp01_bodzas_probabilities.npz", images=z["images"], cand=P)
    print(json.dumps(r, indent=2)); print(f"\nDone. Send me these 2 files from {out}: exp01_bodzas_results.json, exp01_bodzas_probabilities.npz")


if __name__ == "__main__":
    main()
