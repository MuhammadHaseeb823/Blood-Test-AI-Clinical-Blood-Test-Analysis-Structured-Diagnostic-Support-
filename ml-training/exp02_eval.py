#!/usr/bin/env python3
"""EXP-02 scoring: one ONNX model on Acevedo (folders) and Park (zip, plane z=4), with exactly the groups, mappings and cell sampling of the earlier tests
(test_v040_acevedo.py and external_park_onnx.py are reused, nothing is re-defined). Writes <out>/<name>_scores.json. CPU only.
  python exp02_eval.py --name robust_s1 --model runs/robust_s1/model.onnx --acevedo <folder> --park <zip or unpacked folder> --out /kaggle/working/exp02
Park cells: up to 1000 per scored class, random seed 0 from the sorted cell numbers (as in external_park_onnx.py). Intervals: Acevedo image-level (too narrow);
Park resamples whole slides. Research only."""
import argparse, csv, hashlib, json, random, sys, zipfile
from collections import defaultdict
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_acevedo_onnx as EA
import external_mll23_onnx as EM
import external_park_onnx as EP


def softmax_run(sess, x):
    lg = sess.run(None, {sess.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); return e / e.sum(1, keepdims=True)


def acevedo(sess, data, batch=64):
    files = [(p, EA.FOLDER[p.parent.name.lower()]) for p in sorted(Path(data).rglob("*"))
             if not p.name.startswith(".") and p.suffix.lower() in {".jpg", ".jpeg", ".png"} and "__MACOSX" not in p.parts and p.parent.name.lower() in EA.FOLDER]
    if not files: sys.exit("no Acevedo images found under --acevedo")
    P = np.concatenate([softmax_run(sess, np.stack([EA.load(p) for p, _ in files[i:i + batch]])) for i in range(0, len(files), batch)])
    truth = [g for _, g in files]; ok = np.array([EA.CLASSES[r] in EA.GROUPS[t] for r, t in zip(P.argmax(1), truth)])
    per = {g: float(np.mean([o for o, t in zip(ok, truth) if t == g])) for g in EA.GROUPS}
    keep = P.max(1) >= 0.70
    return dict(n=len(files), raw_accuracy=round(float(ok.mean()), 4), macro_sens=round(float(np.mean(list(per.values()))), 4), per_group={k: round(v, 3) for k, v in per.items()},
                referral_0_70=dict(kept_share=round(float(keep.mean()), 3), kept_accuracy=round(float(ok[keep].mean()), 4) if keep.any() else None, wrong_but_kept=int((~ok & keep).sum())))


def park(sess, src, cap=1000, batch=64):
    src = Path(src)
    if src.is_dir():
        rd = lambda n: (src / n).read_bytes(); root = ""
    else:
        zf = zipfile.ZipFile(src); root = "multi-focus-wbc-dataset/"; rd = lambda n: zf.read(root + n)
    lab = list(csv.DictReader(rd("labels.csv").decode("utf-8-sig").splitlines()))
    slide = {r["img_num"]: r["slide_num"] for r in csv.DictReader(rd("slide_number.csv").decode("utf-8-sig").splitlines())}
    by = defaultdict(list)
    for r in lab:
        t = EP.target(r["label"])
        if t in EP.ACCEPT: by[t].append(r["img_num"])
    items = []
    for t in EP.ACCEPT:
        ids = sorted(by[t], key=int); pick = ids if len(ids) <= cap else random.Random(0).sample(ids, cap); items += [(t, i) for i in sorted(pick, key=int)]
    P = np.concatenate([softmax_run(sess, np.stack([EM.load(rd(f"{c}_4.jpg")) for _, c in items[i:i + batch]])) for i in range(0, len(items), batch)])
    truth = np.array([t for t, _ in items]); sl = np.array([slide[c] for _, c in items]); ok = np.array([EM.CLASSES[p] in EP.ACCEPT[t] for t, p in zip(truth, P.argmax(1))])
    classes = [c for c in EP.ACCEPT if (truth == c).sum() >= 30]
    macro = lambda o, tt: float(np.mean([o[tt == c].mean() for c in classes if (tt == c).sum() >= 30]))
    rng = np.random.default_rng(0); slides = np.array(sorted(set(sl))); idx = {s: np.where(sl == s)[0] for s in slides}; b = []
    for _ in range(1000):
        ii = np.concatenate([idx[s] for s in rng.choice(slides, len(slides))]); b.append(macro(ok[ii], truth[ii]))
    per = {c: round(float(ok[truth == c].mean()), 3) for c in EP.ACCEPT if (truth == c).sum()}
    return dict(n_cells=len(items), raw_accuracy=round(float(ok.mean()), 4), macro_sens=round(macro(ok, truth), 4),
                macro_sens_ci95_slide_resampled=[round(float(np.percentile(b, 2.5)), 4), round(float(np.percentile(b, 97.5)), 4)], per_class=per)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--name", required=True); ap.add_argument("--model", required=True); ap.add_argument("--acevedo", required=True)
    ap.add_argument("--park", default=None); ap.add_argument("--out", default="."); a = ap.parse_args()
    import onnxruntime as ort
    sess = ort.InferenceSession(a.model, providers=["CPUExecutionProvider"])
    res = {"name": a.name, "model_sha256": hashlib.sha256(Path(a.model).read_bytes()).hexdigest(), "acevedo": acevedo(sess, a.acevedo)}
    if a.park: res["park"] = park(sess, a.park)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True); (out / f"{a.name}_scores.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    sys.exit(main())
