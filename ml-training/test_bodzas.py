#!/usr/bin/env python3
"""Outside test of v0.5.0 (vs v0.4.0, same images) on the Bodzas white cell dataset. Runs on an ordinary computer (CPU), reads images straight from the downloaded zip (nothing is extracted or uploaded).

  pip install onnxruntime pillow numpy
  python test_bodzas.py --data PATH_TO_ZIP_OR_FOLDER --models-dir ../models --out ./bodzas_out
  python test_bodzas.py --data PATH --discover          # prints folder names and counts only; opens no image

PLAN: BODZAS_PLAN.md (fixed 12 Dec 2026 before any Bodzas image was opened). One run, no tuning. Research only; not clinically validated.
Writes bodzas_results.json, bodzas_predictions.csv, bodzas_confusion.csv and bodzas_probabilities.npz (a few MB in all). Send those four files back."""
import argparse, csv, hashlib, io, json, math, sys, zipfile
from pathlib import Path
import numpy as np

CLASSES = ["band_neutrophil", "basophil", "blast", "eosinophil", "erythroblast", "giant_platelet", "lymphocyte", "metamyelocyte", "monocyte",
           "myelocyte", "platelet_cluster", "reactive_lymphocyte", "segmented_neutrophil"]
MODELS = {"v0.5.0": ("ku_wbc_classifier_v0.5.0", "bf176503c05195e14a57eac362bd95f0f6bdc5ce7e481f0a59a363f4f6ba9bbf"),
          "v0.4.0": ("ku_wbc_classifier_v0.4.0", "416b1d55f571fb7307042f9cd79c92bb26239d035ecf873dcdfc4c1c030c1019")}
THRESHOLD = 0.70
# Temperatures fixed 12 Dec 2026 (BODZAS_PLAN.md, secondary analysis), fitted by minimising log-loss on each model's own internal test predictions; never refitted.
TEMPERATURE = {"v0.5.0": 1.38, "v0.4.0": 1.25}
GROUPS = {"neutrophil": ["segmented_neutrophil", "band_neutrophil"], "eosinophil": ["eosinophil"], "basophil": ["basophil"],
          "lymphocyte": ["lymphocyte", "reactive_lymphocyte"], "monocyte": ["monocyte"], "erythroblast": ["erythroblast"], "blast": ["blast"]}
BLAST_FOLDERS = ("myelo", "lymphoblast")
IMG = {".bmp", ".png", ".jpg", ".jpeg", ".tif", ".tiff"}
MEAN = np.array([0.485, 0.456, 0.406], np.float32); STD = np.array([0.229, 0.224, 0.225], np.float32)


def folder_group(name):
    n = name.lower()
    if "lymphoblast" in n: return "blast", "lymphoblast"
    if "myelo" in n: return "blast", "myeloblast"
    if "segment" in n: return "neutrophil", "neutrophil_segments"
    if "band" in n: return "neutrophil", "neutrophil_bands"
    if "eosin" in n: return "eosinophil", "eosinophil"
    if "baso" in n: return "basophil", "basophil"
    if "lymph" in n: return "lymphocyte", "lymphocyte"
    if "mono" in n: return "monocyte", "monocyte"
    if "normo" in n or "erythro" in n: return "erythroblast", "normoblast"
    return None, None


def wilson(k, n, z=1.96):
    if n == 0: return (float("nan"),) * 2
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - h) / d, (c + h) / d)


def mcnemar_exact(b, c):
    n = b + c
    if n == 0: return 1.0
    k = min(b, c)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)


def ece(conf, ok, bins=10):
    b = np.minimum((conf * bins).astype(int), bins - 1); e = 0.0
    for i in range(bins):
        m = b == i
        if m.any(): e += m.mean() * abs(ok[m].mean() - conf[m].mean())
    return float(e)


def aurc(conf, ok):
    o = np.argsort(-conf); return float((1 - np.cumsum(ok[o].astype(float)) / np.arange(1, len(o) + 1)).mean())


class Source:
    """Lists and reads images from one or more zip files or a folder, without extracting."""
    def __init__(self, path):
        p = Path(path); self.zips = {}; self.items = []
        if p.is_file() and p.suffix.lower() == ".zip": zs = [p]
        elif p.is_dir(): zs = sorted(p.rglob("*.zip"))
        else: sys.exit("--data must be the zip file or a folder")
        for z in zs:
            zf = zipfile.ZipFile(z); self.zips[str(z)] = zf
            for n in sorted(zf.namelist()):
                if Path(n).suffix.lower() in IMG and "__MACOSX" not in n and not Path(n).name.startswith("."): self.items.append((str(z), n))
        if p.is_dir() and not self.items:
            for f in sorted(p.rglob("*")):
                if f.suffix.lower() in IMG and "__MACOSX" not in f.parts and not f.name.startswith("."): self.items.append((None, str(f)))
    def folder(self, item): return Path(item[1]).parent.name
    def read(self, item):
        return self.zips[item[0]].read(item[1]) if item[0] else Path(item[1]).read_bytes()


def load(data):
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert("RGB").resize((224, 224), Image.BILINEAR)
    return ((np.asarray(im, np.float32) / 255.0 - MEAN) / STD).transpose(2, 0, 1)


def get_session(name, models_dir):
    import onnxruntime as ort
    folder, sha = MODELS[name]; f = Path(models_dir) / folder / "model.onnx"
    if not f.exists(): sys.exit(f"missing {f}")
    got = hashlib.sha256(f.read_bytes()).hexdigest()
    if got != sha: sys.exit(f"{name}: model file does not match its model card ({got[:12]} vs {sha[:12]}). Stopping.")
    return ort.InferenceSession(str(f), providers=["CPUExecutionProvider"])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--models-dir", default="../models"); ap.add_argument("--out", default="./bodzas_out")
    ap.add_argument("--discover", action="store_true"); ap.add_argument("--smoke", type=int, default=0); ap.add_argument("--batch", type=int, default=32)
    a = ap.parse_args(); src = Source(a.data); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    if not src.items: sys.exit("no images found under --data")
    counts = {}
    for it in src.items: counts[src.folder(it)] = counts.get(src.folder(it), 0) + 1
    print("folders found:"); [print(f"  {k}: {v}  -> {folder_group(k)}") for k, v in sorted(counts.items())]
    unknown = [k for k in counts if folder_group(k)[0] is None]
    if unknown: sys.exit(f"Folder names not in the plan's table: {unknown}. Stopping; the plan must be amended from these names first.")
    if a.discover: print(f"total images: {len(src.items)}"); return
    items = src.items
    if a.smoke:
        rng = np.random.default_rng(0); items = [items[i] for i in sorted(rng.choice(len(items), min(a.smoke, len(items)), replace=False))]
    pre = "smoke_" if a.smoke else ""; sess = {m: get_session(m, a.models_dir) for m in MODELS}
    cache = out / f"{pre}bodzas_cache.npz"; P = {m: [] for m in MODELS}; done = 0
    if cache.exists():
        z = np.load(cache); done = int(z["done"]); P = {m: [z[m]] for m in MODELS} if done else P; print(f"resuming after {done} images")
    from concurrent.futures import ThreadPoolExecutor
    ex = ThreadPoolExecutor(4)
    for i in range(done, len(items), a.batch):
        x = np.stack(list(ex.map(lambda it: load(src.read(it)), items[i:i + a.batch])))
        for m, s in sess.items():
            lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P[m].append(e / e.sum(1, keepdims=True))
        n = min(i + a.batch, len(items))
        if (n // a.batch) % 20 == 0 or n == len(items):
            print(f"{n}/{len(items)}", flush=True); np.savez(cache, done=n, **{m: np.concatenate(P[m]) for m in MODELS})
    P = {m: np.concatenate(P[m]) for m in MODELS}
    grp = [folder_group(src.folder(it))[0] for it in items]; fold = [folder_group(src.folder(it))[1] for it in items]
    names = list(GROUPS); res = {"n": len(items), "plan": "BODZAS_PLAN.md", "smoke": bool(a.smoke), "folders": counts,
                                 "model_sha256": {m: MODELS[m][1] for m in MODELS}}
    ok = {}; top = {}; conf = {}
    for m in MODELS:
        top[m] = P[m].argmax(1); conf[m] = P[m].max(1)
        ok[m] = np.array([CLASSES[t] in GROUPS[g] for t, g in zip(top[m], grp)])
        per = {}
        for g in names:
            idx = [i for i, t in enumerate(grp) if t == g]; k = int(ok[m][idx].sum()); lo, hi = wilson(k, len(idx))
            per[g] = dict(n=len(idx), sensitivity=round(k / len(idx), 4) if idx else None, ci95=[round(lo, 4), round(hi, 4)])
        perf = {}
        for f in sorted(set(fold)):
            idx = [i for i, t in enumerate(fold) if t == f]; perf[f] = dict(n=len(idx), sensitivity=round(float(ok[m][idx].mean()), 4))
        lg = np.log(np.clip(P[m], 1e-12, 1)) / TEMPERATURE[m]; lg -= lg.max(1, keepdims=True); Pt = np.exp(lg) / np.exp(lg).sum(1, keepdims=True); ct = Pt.max(1); kt = ct >= THRESHOLD
        scaled = dict(temperature=TEMPERATURE[m], mean_confidence=round(float(ct.mean()), 4), ece_10bins=round(ece(ct, ok[m]), 4), aurc=round(aurc(ct, ok[m]), 4),
                      referral=dict(threshold=THRESHOLD, kept_share=round(float(kt.mean()), 4), kept_accuracy=round(float(ok[m][kt].mean()), 4) if kt.any() else None, wrong_but_kept=int((~ok[m] & kt).sum())))
        keep = conf[m] >= THRESHOLD; normal = np.array([f not in ("myeloblast", "lymphoblast") for f in fold])
        called_blast = np.array([CLASSES[t] == "blast" for t in top[m]]); lo, hi = wilson(int(ok[m].sum()), len(items))
        res[m] = dict(raw_accuracy=round(float(ok[m].mean()), 4), ci95_image_level=[round(lo, 4), round(hi, 4)],
                      macro_sensitivity=round(float(np.mean([v["sensitivity"] for v in per.values() if v["sensitivity"] is not None])), 4),
                      per_group=per, per_folder=perf, normal_cells_called_blast=dict(n=int(normal.sum()), called_blast=int((called_blast & normal).sum()),
                      share=round(float((called_blast & normal).sum() / max(1, normal.sum())), 4)),
                      referral=dict(threshold=THRESHOLD, kept_share=round(float(keep.mean()), 4), kept_accuracy=round(float(ok[m][keep].mean()), 4) if keep.any() else None,
                                    wrong_but_kept=int((~ok[m] & keep).sum())),
                      mean_confidence=round(float(conf[m].mean()), 4), ece_10bins=round(ece(conf[m], ok[m]), 4), aurc=round(aurc(conf[m], ok[m]), 4), temperature_scaled=scaled)
    N, R = "v0.5.0", "v0.4.0"; b = int((ok[N] & ~ok[R]).sum()); c = int((~ok[N] & ok[R]).sum())
    res["paired_v050_vs_v040"] = dict(only_v050_right=b, only_v040_right=c, mcnemar_exact_p=round(mcnemar_exact(b, c), 6))
    rng = np.random.default_rng(0); gi = [np.array([i for i, t in enumerate(grp) if t == g]) for g in names if any(t == g for t in grp)]
    d = ok[N].astype(float) - ok[R].astype(float); boots = [float(np.mean([d[rng.choice(ix, len(ix))].mean() for ix in gi])) for _ in range(2000)]
    point = float(np.mean([d[ix].mean() for ix in gi])); lo, hi = float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))
    res["macro_sens_difference"] = dict(point=round(point, 4), ci95_image_level=[round(lo, 4), round(hi, 4)], method="paired bootstrap, images resampled within group, 2000 draws, seed 0")
    met = res[N]["macro_sensitivity"] > res[R]["macro_sensitivity"] and res["paired_v050_vs_v040"]["mcnemar_exact_p"] < 0.05 and lo > 0
    res["rule_outcome"] = "v0.5.0 shown better than v0.4.0 on Bodzas (all three parts met)" if met else "NOT shown to be better (at least one part of the rule not met)"
    (out / f"{pre}bodzas_results.json").write_text(json.dumps(res, indent=2))
    with open(out / f"{pre}bodzas_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["image", "folder", "true_group", "v0.5.0_top_class", "v0.5.0_max_prob", "v0.4.0_top_class", "v0.4.0_max_prob"])
        for k, it in enumerate(items): w.writerow([Path(it[1]).name, src.folder(it), grp[k], CLASSES[top[N][k]], round(float(conf[N][k]), 4), CLASSES[top[R][k]], round(float(conf[R][k]), 4)])
    np.savez_compressed(out / f"{pre}bodzas_probabilities.npz", images=np.array([Path(it[1]).name for it in items]), classes=np.array(CLASSES), folders=np.array([src.folder(it) for it in items]), **{m.replace(".", "_"): P[m].astype(np.float32) for m in MODELS})
    with open(out / f"{pre}bodzas_confusion.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["model", "true_group"] + CLASSES)
        for m in (N, R):
            for g in names:
                idx = [i for i, t in enumerate(grp) if t == g]; w.writerow([m, g] + [int((top[m][idx] == j).sum()) for j in range(len(CLASSES))])
    print(json.dumps({k: res[k] for k in (N, R, "paired_v050_vs_v040", "macro_sens_difference", "rule_outcome")}, indent=2))
    print(f"\nDone. Send me these 4 files from {out}: {pre}bodzas_results.json, {pre}bodzas_predictions.csv, {pre}bodzas_confusion.csv, {pre}bodzas_probabilities.npz")


if __name__ == "__main__":
    sys.exit(main())
