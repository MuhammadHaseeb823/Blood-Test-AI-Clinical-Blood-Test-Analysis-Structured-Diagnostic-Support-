#!/usr/bin/env python3
"""Outside test of the white cell models v0.3.0 and v0.2.0 on MLL23 (Boushehri et al., Sci Data 12:1773, 2025; Zenodo 10.5281/zenodo.14277609; CC BY 4.0;
LMU Munich ethics approval 25-0744), using the shipped ONNX files. Never used in training.

  python external_mll23_onnx.py --zips /kaggle/temp/mll23 --out /kaggle/working [--models-dir ../models] [--cap 1500]

PLAN, FIXED BEFORE RUNNING (7 Dec 2026). One run, no tuning, whatever comes out is reported.
 Images: up to --cap (1500) per class, chosen with random seed 0 from the sorted file names; classes with fewer are used whole.
 Scoring uses the model's own 13 classes (argmax over all 13; NO group renormalisation, unlike the Acevedo score, which flattered both models).
 Correct answers by MLL23 class: basophil->basophil; eosinophil->eosinophil; lymphocyte->lymphocyte or reactive_lymphocyte; lymphocyte_reactive->reactive_lymphocyte;
   monocyte->monocyte; myeloblast->blast; metamyelocyte->metamyelocyte; myelocyte->myelocyte; neutrophil_band->band_neutrophil;
   neutrophil_segmented->segmented_neutrophil; normoblast->erythroblast. promyelocyte has no matching class: NOT scored, reported descriptively.
 Primary:   macro-mean sensitivity over the scored classes with at least 30 images (so every class counts equally despite the cap), and overall accuracy.
 Secondary: per-class sensitivity with Wilson 95% intervals; v0.3.0 against v0.2.0 on the same images (exact McNemar); the referral threshold from each model
            card (kept share, accuracy on kept, wrong answers that still pass); the number of normal-class cells (basophil, eosinophil, lymphocyte, monocyte,
            band, segmented) called blast; what the models say for promyelocytes.
 Limits: MLL23 is disease-heavy (leukaemia, hairy cell and other diagnoses), 288x288 px crops of 25 um fields (different framing from the training data);
 no patient IDs on the record page, so intervals are image-level (too narrow); class mix is set by the cap, not by real prevalence; atypical lymphocytes
 (plasma, hairy, large granular, neoplastic, smudge, atypical promyelocytes) are not scored. Research only. Not validated for clinical use.
Writes mll23_onnx_results.json and mll23_onnx_predictions.csv in --out."""
import argparse, csv, hashlib, io, json, math, random, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np

RAW = "https://raw.githubusercontent.com/MuhammadHaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/clean-history/models/"
MODELS = {"v0.3.0": ("ku_wbc_classifier_v0.3.0", "fd45bbdb0a54ef3efaf330253e686094c0b7499183be7267c4bcdc6a34bfe765", 0.759),
          "v0.2.0": ("ku_wbc_classifier_v0.2.0", "9032879be7db66f5487d7acde9b26a79cf0815a92d90570e4e6f9628af9a32d7", 0.703)}
CLASSES = ["band_neutrophil", "basophil", "blast", "eosinophil", "erythroblast", "giant_platelet", "lymphocyte", "metamyelocyte", "monocyte",
           "myelocyte", "platelet_cluster", "reactive_lymphocyte", "segmented_neutrophil"]
CORRECT = {"basophil": ["basophil"], "eosinophil": ["eosinophil"], "lymphocyte": ["lymphocyte", "reactive_lymphocyte"], "lymphocyte_reactive": ["reactive_lymphocyte"],
           "monocyte": ["monocyte"], "myeloblast": ["blast"], "metamyelocyte": ["metamyelocyte"], "myelocyte": ["myelocyte"], "neutrophil_band": ["band_neutrophil"],
           "neutrophil_segmented": ["segmented_neutrophil"], "normoblast": ["erythroblast"], "promyelocyte": []}
NORMAL = ["basophil", "eosinophil", "lymphocyte", "monocyte", "neutrophil_band", "neutrophil_segmented"]
MEAN = np.array([0.485, 0.456, 0.406], np.float32); STD = np.array([0.229, 0.224, 0.225], np.float32)
IMG = {".tif", ".tiff", ".png", ".jpg", ".jpeg", ".bmp"}


def wilson(k, n, z=1.96):
    if n == 0: return (float("nan"),) * 2
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - h) / d, (c + h) / d)


def mcnemar_exact(b, c):
    n = b + c
    return 1.0 if n == 0 else min(1.0, 2 * sum(math.comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n)


def get_model(name, models_dir, cache):
    folder, sha, _ = MODELS[name]
    local = Path(models_dir) / folder / "model.onnx" if models_dir else Path(cache) / f"{folder}.onnx"
    if not local.exists():
        local.parent.mkdir(parents=True, exist_ok=True); urllib.request.urlretrieve(RAW + folder + "/model.onnx", local)
    got = hashlib.sha256(local.read_bytes()).hexdigest()
    if got != sha: sys.exit(f"{name}: model file does not match its model card ({got[:12]} vs {sha[:12]}). Stopping.")
    import onnxruntime as ort
    return ort.InferenceSession(str(local), providers=["CPUExecutionProvider"])


def load(data):
    from PIL import Image
    im = Image.open(io.BytesIO(data)).convert("RGB").resize((224, 224), Image.BILINEAR)
    return ((np.asarray(im, np.float32) / 255.0 - MEAN) / STD).transpose(2, 0, 1)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--zips", required=True); ap.add_argument("--out", default="."); ap.add_argument("--models-dir", default=None)
    ap.add_argument("--cap", type=int, default=1500); ap.add_argument("--batch", type=int, default=64)
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    items, missing, available = [], [], {}
    for cls in CORRECT:
        zp = next((p for p in Path(a.zips).rglob(cls + ".zip")), None)
        if zp is None: missing.append(cls); continue
        zf = zipfile.ZipFile(zp); names = sorted(n for n in zf.namelist() if Path(n).suffix.lower() in IMG and "__MACOSX" not in n)
        available[cls] = len(names)
        pick = names if len(names) <= a.cap else random.Random(0).sample(names, a.cap)
        items += [(cls, str(zp), n) for n in sorted(pick)]
    print("classes missing:", missing, "| images available:", available, "| used:", len(items))
    if not items: sys.exit("No images found. Send me: find <zips dir> | head -30")
    sess = {m: get_model(m, a.models_dir, "/tmp/bti_models") for m in MODELS}; P = {m: [] for m in MODELS}; opened = {}
    def read(zp, n):
        if zp not in opened: opened[zp] = zipfile.ZipFile(zp)
        return opened[zp].read(n)
    for i in range(0, len(items), a.batch):
        x = np.stack([load(read(zp, n)) for _, zp, n in items[i:i + a.batch]])
        for m, s in sess.items():
            lg = s.run(None, {s.get_inputs()[0].name: x})[0]; e = np.exp(lg - lg.max(1, keepdims=True)); P[m].append(e / e.sum(1, keepdims=True))
        if (i // a.batch) % 20 == 0: print("done", min(i + a.batch, len(items)), "of", len(items), flush=True)
    truth = [t for t, _, _ in items]; res = {"n_images": len(items), "available": available, "classes_missing": missing, "cap": a.cap, "image_level_intervals_only": True}; okm = {}
    scored = [i for i, t in enumerate(truth) if CORRECT[t]]
    for m in MODELS:
        Pm = np.concatenate(P[m]); pred = Pm.argmax(1); top = Pm.max(1); thr = MODELS[m][2]
        ok = np.array([bool(CORRECT[t]) and CLASSES[p] in CORRECT[t] for t, p in zip(truth, pred)]); okm[m] = ok
        per, conf = {}, {}
        for cls in CORRECT:
            idx = [i for i, t in enumerate(truth) if t == cls]
            if not idx: continue
            conf[cls] = {CLASSES[c]: int((pred[idx] == c).sum()) for c in range(len(CLASSES)) if (pred[idx] == c).any()}
            if CORRECT[cls]:
                k = int(ok[idx].sum()); lo, hi = wilson(k, len(idx)); per[cls] = dict(n=len(idx), sensitivity=round(k / len(idx), 3), ci95=[round(lo, 3), round(hi, 3)])
        big = [v["sensitivity"] for v in per.values() if v["n"] >= 30] or [v["sensitivity"] for v in per.values()]; keep = top >= thr
        sc = np.array(scored); lo, hi = wilson(int(ok[sc].sum()), len(sc))
        nb = int(sum(1 for t, p in zip(truth, pred) if t in NORMAL and CLASSES[p] == "blast")); nn = sum(1 for t in truth if t in NORMAL)
        res[m] = dict(overall_accuracy_scored=round(float(ok[sc].mean()), 4), overall_ci95=[round(lo, 4), round(hi, 4)], macro_mean_sensitivity=round(float(np.mean(big)), 4),
                      per_class=per, raw_confusion=conf, normal_cells_called_blast=dict(count=nb, of=nn, share=round(nb / max(nn, 1), 4)),
                      referral=dict(threshold=thr, kept_share_scored=round(float(keep[sc].mean()), 3), kept_accuracy=round(float(ok[sc][keep[sc]].mean()), 4) if keep[sc].any() else None,
                                    wrong_but_kept=int((~ok[sc] & keep[sc]).sum()), wrong_total=int((~ok[sc]).sum())))
    s = np.array(scored); c3, c2 = okm["v0.3.0"][s], okm["v0.2.0"][s]; b = int((c3 & ~c2).sum()); c = int((~c3 & c2).sum())
    res["paired_v030_vs_v020"] = dict(only_v030_right=b, only_v020_right=c, both_right=int((c3 & c2).sum()), both_wrong=int((~c3 & ~c2).sum()), mcnemar_exact_p=round(mcnemar_exact(b, c), 6))
    (out / "mll23_onnx_results.json").write_text(json.dumps(res, indent=2))
    with open(out / "mll23_onnx_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["file", "mll23_class", "v030_pred", "v030_top", "v020_pred", "v020_top"]); P3, P2 = np.concatenate(P["v0.3.0"]), np.concatenate(P["v0.2.0"])
        for i, (t, zp, n) in enumerate(items): w.writerow([n, t, CLASSES[P3[i].argmax()], round(float(P3[i].max()), 4), CLASSES[P2[i].argmax()], round(float(P2[i].max()), 4)])
    print("\nRESULTS (image-level intervals only; disease-heavy set; research only)")
    print(f"{'class':22s}{'n':>6s}  {'v0.3.0':>8s}  {'v0.2.0':>8s}")
    for cls in CORRECT:
        if cls in res["v0.3.0"]["per_class"]: print(f"{cls:22s}{res['v0.3.0']['per_class'][cls]['n']:6d}  {res['v0.3.0']['per_class'][cls]['sensitivity']:8.3f}  {res['v0.2.0']['per_class'][cls]['sensitivity']:8.3f}")
    for m in MODELS:
        r = res[m]; print(f"{m}: accuracy {r['overall_accuracy_scored']} {r['overall_ci95']}  macro-sens {r['macro_mean_sensitivity']}  normal cells called blast {r['normal_cells_called_blast']['count']} of {r['normal_cells_called_blast']['of']}  referral kept {r['referral']['kept_share_scored']} at {r['referral']['kept_accuracy']}; wrong but kept {r['referral']['wrong_but_kept']} of {r['referral']['wrong_total']}")
    print("\nWHAT EACH MODEL SAID (MLL23 class -> model class: count)")
    for m in MODELS:
        print(m)
        for cls, row in res[m]["raw_confusion"].items(): print("  ", cls, "->", ", ".join(f"{k}: {v}" for k, v in sorted(row.items(), key=lambda kv: -kv[1])[:6]))
    pr = res["paired_v030_vs_v020"]; print(f"paired: only v0.3.0 right {pr['only_v030_right']}, only v0.2.0 right {pr['only_v020_right']}, McNemar exact p {pr['mcnemar_exact_p']}")


if __name__ == "__main__":
    sys.exit(main())
