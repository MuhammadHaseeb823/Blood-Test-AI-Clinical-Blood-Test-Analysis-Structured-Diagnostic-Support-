#!/usr/bin/env python3
"""Outside test of the white cell models v0.3.0 and v0.2.0 on the Acevedo PBC dataset, using the shipped ONNX files (no training code needed).

  python external_acevedo_onnx.py --data /kaggle/input/<your-dataset> --out /kaggle/working [--models-dir ../models]

PLAN, FIXED BEFORE RUNNING (6 Dec 2026). Same label mapping as the earlier v0.2.0 check (external_acevedo.py); Acevedo 'platelet' is skipped;
one run, no tuning, whatever comes out is reported.
  Primary:   v0.3.0 overall accuracy on the 7 comparable groups, and mean per-group sensitivity (macro).
  Secondary: v0.3.0 against v0.2.0 on the same images (exact McNemar on correct/incorrect); referral threshold from each model card
             (top-class probability below it = refer), reporting kept share, kept accuracy and wrong answers that still pass.
Limits: Acevedo has no patient IDs, so intervals are image-level (too narrow); normal cells only, so rare classes (blast, myelocyte, ...)
are not tested; one source and scanner. Research only. Not validated for clinical use.
Writes acevedo_onnx_predictions.csv and acevedo_onnx_results.json in --out."""
import argparse, csv, hashlib, json, math, os, sys, urllib.request
from pathlib import Path
import numpy as np

RAW = "https://raw.githubusercontent.com/MuhammadHaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/v3.8-updates/models/"
MODELS = {  # name -> (folder, sha256 from the model card, referral threshold from the model card)
    "v0.3.0": ("ku_wbc_classifier_v0.3.0", "fd45bbdb0a54ef3efaf330253e686094c0b7499183be7267c4bcdc6a34bfe765", 0.759),
    "v0.2.0": ("ku_wbc_classifier_v0.2.0", "9032879be7db66f5487d7acde9b26a79cf0815a92d90570e4e6f9628af9a32d7", 0.703)}
CLASSES = ["band_neutrophil", "basophil", "blast", "eosinophil", "erythroblast", "giant_platelet", "lymphocyte", "metamyelocyte", "monocyte",
           "myelocyte", "platelet_cluster", "reactive_lymphocyte", "segmented_neutrophil"]
GROUPS = {"basophil": ["basophil"], "eosinophil": ["eosinophil"], "erythroblast": ["erythroblast"], "monocyte": ["monocyte"],
          "lymphocyte": ["lymphocyte", "reactive_lymphocyte"], "neutrophil": ["segmented_neutrophil", "band_neutrophil"],
          "ig": ["myelocyte", "metamyelocyte"]}
FOLDER = {k: k for k in GROUPS}   # Acevedo folder (lower case) -> group
MEAN = np.array([0.485, 0.456, 0.406], np.float32); STD = np.array([0.229, 0.224, 0.225], np.float32)


def wilson(k, n, z=1.96):
    if n == 0: return (float("nan"),) * 2
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - h) / d, (c + h) / d)


def mcnemar_exact(b, c):
    n = b + c
    if n == 0: return 1.0
    k = min(b, c)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)


def get_model(name, models_dir, cache):
    folder, sha, _ = MODELS[name]
    local = Path(models_dir) / folder / "model.onnx" if models_dir else Path(cache) / f"{folder}.onnx"
    if not local.exists():
        local.parent.mkdir(parents=True, exist_ok=True); urllib.request.urlretrieve(RAW + folder + "/model.onnx", local)
    got = hashlib.sha256(local.read_bytes()).hexdigest()
    if got != sha: sys.exit(f"{name}: model file does not match its model card ({got[:12]} vs {sha[:12]}). Stopping.")
    import onnxruntime as ort
    return ort.InferenceSession(str(local), providers=["CPUExecutionProvider"])


def load(p):
    from PIL import Image
    im = Image.open(p).convert("RGB").resize((224, 224), Image.BILINEAR)
    return ((np.asarray(im, np.float32) / 255.0 - MEAN) / STD).transpose(2, 0, 1)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--data", required=True); ap.add_argument("--out", default=".")
    ap.add_argument("--models-dir", default=None); ap.add_argument("--batch", type=int, default=64); ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    files, skipped = [], {}
    for p in sorted(Path(a.data).rglob("*")):
        if p.name.startswith(".") or "__MACOSX" in p.parts: continue
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}:
            c = p.parent.name.lower()
            if c in FOLDER: files.append((p, FOLDER[c]))
            else: skipped[c] = skipped.get(c, 0) + 1
    if a.limit: files = files[:a.limit]
    print(f"{len(files)} images used; skipped folders: {skipped}")
    if not files: sys.exit("No images matched. Send me the output of: find <data> -maxdepth 3 | head -30")
    names = list(GROUPS); cols = [[CLASSES.index(c) for c in GROUPS[g]] for g in names]
    sess = {m: get_model(m, a.models_dir, "/tmp/bti_models") for m in MODELS}
    P = {m: [] for m in MODELS}
    for i in range(0, len(files), a.batch):
        x = np.stack([load(p) for p, _ in files[i:i + a.batch]])
        for m, s in sess.items():
            lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P[m].append(e / e.sum(1, keepdims=True))
        if (i // a.batch) % 20 == 0: print("done", min(i + a.batch, len(files)), "of", len(files), flush=True)
    truth = [g for _, g in files]; res = {"n_images": len(files), "skipped_folders": skipped, "image_level_intervals_only": True}; correct = {}
    for m in MODELS:
        Pm = np.concatenate(P[m]); G = np.stack([Pm[:, c].sum(1) for c in cols], 1); pred = [names[i] for i in G.argmax(1)]
        ok = np.array([p == t for p, t in zip(pred, truth)]); correct[m] = ok; top = Pm.max(1); thr = MODELS[m][2]; keep = top >= thr
        per = {}
        for g in names:
            idx = [i for i, t in enumerate(truth) if t == g]
            if idx:
                k = int(ok[idx].sum()); lo, hi = wilson(k, len(idx))
                per[g] = dict(n=len(idx), sensitivity=round(k / len(idx), 3), ci95=[round(lo, 3), round(hi, 3)],
                              most_common_wrong=sorted({p: sum(pred[i] == p for i in idx) for p in set(pred[i] for i in idx) if p != g}.items(), key=lambda kv: -kv[1])[:2])
        raw = Pm.argmax(1); conf = {}
        for g in names:   # what the model said, in its own 13 classes, for every true group (added 7 Dec 2026 for the error analysis; not part of the pre-registered endpoints)
            idx = [i for i, t in enumerate(truth) if t == g]
            if idx: conf[g] = {CLASSES[c]: int((raw[idx] == c).sum()) for c in range(len(CLASSES)) if (raw[idx] == c).any()}
        lo, hi = wilson(int(ok.sum()), len(ok))
        res[m] = dict(raw_confusion=conf, overall_accuracy=round(float(ok.mean()), 4), overall_ci95=[round(lo, 4), round(hi, 4)],
                      macro_mean_sensitivity=round(float(np.mean([v["sensitivity"] for v in per.values()])), 4), per_group=per,
                      referral=dict(threshold=thr, kept_share=round(float(keep.mean()), 3), kept_accuracy=round(float(ok[keep].mean()), 4) if keep.any() else None,
                                    wrong_but_kept=int((~ok & keep).sum()), wrong_total=int((~ok).sum())))
    b = int((correct["v0.3.0"] & ~correct["v0.2.0"]).sum()); c = int((~correct["v0.3.0"] & correct["v0.2.0"]).sum())
    res["paired_v030_vs_v020"] = dict(only_v030_right=b, only_v020_right=c, both_right=int((correct["v0.3.0"] & correct["v0.2.0"]).sum()),
                                     both_wrong=int((~correct["v0.3.0"] & ~correct["v0.2.0"]).sum()), mcnemar_exact_p=round(mcnemar_exact(b, c), 6))
    (out / "acevedo_onnx_results.json").write_text(json.dumps(res, indent=2))
    with open(out / "acevedo_onnx_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["image", "true_group", "v030_right", "v020_right", "v030_top_prob", "v020_top_prob"])
        for i, (p, g) in enumerate(files):
            w.writerow([str(p), g, int(correct["v0.3.0"][i]), int(correct["v0.2.0"][i]), round(float(np.concatenate(P["v0.3.0"])[i].max()), 4), round(float(np.concatenate(P["v0.2.0"])[i].max()), 4)])
    print("\nRESULTS (image-level intervals only; normal cells only; research only)")
    print(f"{'group':14s}{'n':>7s}  {'v0.3.0 sens':>12s}  {'v0.2.0 sens':>12s}")
    for g in names:
        if g in res["v0.3.0"]["per_group"]:
            print(f"{g:14s}{res['v0.3.0']['per_group'][g]['n']:7d}  {res['v0.3.0']['per_group'][g]['sensitivity']:12.3f}  {res['v0.2.0']['per_group'][g]['sensitivity']:12.3f}")
    for m in MODELS:
        r = res[m]; print(f"{m}: accuracy {r['overall_accuracy']} {r['overall_ci95']}  macro-sens {r['macro_mean_sensitivity']}  referral kept {r['referral']['kept_share']} at accuracy {r['referral']['kept_accuracy']}; wrong but kept {r['referral']['wrong_but_kept']} of {r['referral']['wrong_total']}")
    print("\nWHAT EACH MODEL SAID (true group -> its own class: count)")
    for m in MODELS:
        print(m)
        for g, row in res[m]["raw_confusion"].items(): print("  ", g, "->", ", ".join(f"{k}: {v}" for k, v in sorted(row.items(), key=lambda kv: -kv[1])))
    pr = res["paired_v030_vs_v020"]; print(f"paired: only v0.3.0 right {pr['only_v030_right']}, only v0.2.0 right {pr['only_v020_right']}, McNemar exact p {pr['mcnemar_exact_p']}")


if __name__ == "__main__":
    sys.exit(main())
