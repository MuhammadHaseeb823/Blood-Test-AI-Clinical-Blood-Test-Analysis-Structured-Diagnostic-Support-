#!/usr/bin/env python3
"""Rebuild assets/js/models-data.js from models/*/model_card.json (run after adding or changing a model).
The page summary is a copy of the model cards, so it also works when the app is opened as a single saved file."""
import json, hashlib, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORDER = [("ku_wbc_classifier_v0.5.0", "White cell classifier", "White blood cells"), ("ku_wbc_classifier_v0.4.0", "White cell classifier", "White blood cells"), ("rbc_shape_classifier", "Red cell shape classifier", "Red blood cells"), ("ku_wbc_classifier_v0.3.0", "White cell classifier", "White blood cells"), ("ku_wbc_classifier_v0.2.0", "White cell classifier", "White blood cells")]
EXTRA = {
 "ku_wbc_classifier_v0.5.0": dict(referral="Referral threshold 0.70, fixed in the plan (not tuned). On the outside Acevedo set it keeps 81.2% of images at 93.4% accuracy; 786 wrong answers still pass.", outside="Acevedo outside test (12 Dec 2026, raw 13-class scoring, same 14,744 images as v0.4.0): 86.3% vs 82.1% for v0.4.0; macro sensitivity 0.844 vs 0.795 (difference +4.8 points, image-level interval +4.2 to +5.5); the rule fixed in advance was met (McNemar p<0.000001). Erythroblasts 61.4% (v0.4.0 34.5%), immature granulocytes 75.1%, monocytes 73.2%. NOT a clean test: Acevedo informed the design. Bodzas clean outside test (13 Dec 2026, 16,027 images, plan fixed beforehand): v0.5.0 78.6% vs v0.4.0 82.9%; macro sensitivity 0.838 vs 0.877 (difference -3.9 points, image-level interval -4.5 to -3.4); the rule was NOT met, so v0.5.0 is not shown better. Monocytes 54.6% (v0.4.0 71.2%), blasts 64.4% (72.7%); normal cells called blast 0.11% (0.68%). Not a clinical validation."),
 "ku_wbc_classifier_v0.4.0": dict(referral="Referral threshold 0.70, fixed in the plan (not tuned). On the outside Acevedo set it keeps 67.9% of images at 90.1% accuracy; 988 wrong answers still pass.", outside="Acevedo outside test (8 Dec 2026, never used in training, raw 13-class scoring): 82.1% vs 73.0% for v0.3.0 on the same 14,744 images (passed the rule fixed in advance). Erythroblasts only 34.5%, immature granulocytes 70.4%. Park outside test (9 Dec 2026, CC0): 68.5% (v0.3.0 40.6%), band neutrophils 32.9%, strongly focus-dependent. Bodzas clean outside test (13 Dec 2026): 82.9%, macro sensitivity 0.877, higher than v0.5.0 (78.6%, 0.838); 0.68% of normal cells called blast. Normal cells in Acevedo, one set-up in Park; not a clinical validation."),
 "rbc_shape_classifier": dict(referral="Referral threshold 0.89, fixed on validation: keeps 94.1% of test cells at 99.5% accuracy; 113 of 537 errors still pass.", outside="Outside test FAILED (RedTell, healthy donors, grayscale brightfield, 5,701 cells): no discocyte was called Rounded RBCs and 2.1% of echinocytes were called Burr Cells; the model never predicted Rounded RBCs. It does not transfer to images unlike its training slides. All 25 training patients have myelofibrosis."),
 "ku_wbc_classifier_v0.3.0": dict(referral="Referral threshold 0.759, fixed on validation: keeps 91.3% of test cells at 97.6% accuracy; 129 of 336 errors still pass.", outside="Acevedo outside test (6 Dec 2026): 78.1% on 7 groups, WORSE than v0.2.0 (82.6%); immature granulocytes 49.6% vs 82.9%; referral at 0.759 kept 61% at 85.2% accuracy, 1332 of 3232 errors still pass. Internal gains did not carry over."),
 "ku_wbc_classifier_v0.2.0": dict(referral="Referral threshold 0.703, fixed on validation. On the outside Acevedo set it keeps 69% of images at 94.7% accuracy; 539 of 2,560 wrong answers still pass.", outside="Acevedo PBC (another scanner, normal cells only): mature cell types about 89.5%; erythroblasts found only 36% of the time; immature granulocyte calls right about 80%."),
}
out = []
for d, title, area in ORDER:
    p = os.path.join(R, "models", d); c = json.load(open(os.path.join(p, "model_card.json"))); tm = c["test_metrics"]
    onnx = os.path.join(p, "model.onnx"); sha = hashlib.sha256(open(onnx, "rb").read()).hexdigest()
    ds = c["datasets"][0]
    rng = tm.get("accuracy_range_patient_resampling_95") or tm.get("accuracy_range_slide_resampling_95")
    frng = tm.get("macro_f1_range_patient_resampling_95") or tm.get("macro_f1_range_slide_resampling_95")
    out.append(dict(id=d, dir="models/" + d, title=title, area=area, name=c["name"], version=c["version"], status=c["status"], intended_use=c["intended_use"],
        input_size=c["input_size"], mean=c["mean"], std=c["std"], threshold=c["abstain_below"], classes=c["classes"],
        dataset=dict(name=ds["name"], licence=ds["licence"], source=ds["source"], attribution=ds.get("attribution", "")),
        test=dict(n=tm["n"], accuracy=round(tm["accuracy"], 4), macro_f1=round(tm["macro_f1"], 4), acc_range=rng, f1_range=frng,
            per_class=[dict(label=r["label"], support=r["support"], precision=round(r["precision"], 3), recall=round(r.get("sensitivity", r.get("recall")), 3), f1=round(r["f1"], 3)) for r in tm["per_class"]]),
        referral=EXTRA[d]["referral"], outside=EXTRA[d]["outside"], limits=c["known_limits"], onnx_sha256=sha, onnx_bytes=os.path.getsize(onnx)))
js = "/* GENERATED by tools/make-models-data.py from the model cards in models/ - do not edit by hand. */\n(function (root) { const BTI = (root.BTI = root.BTI || {}); BTI.modelCards = " + json.dumps(out, indent=1, ensure_ascii=False) + "; })(typeof window !== \"undefined\" ? window : globalThis);\n"
open(os.path.join(R, "assets", "js", "models-data.js"), "w", encoding="utf-8").write(js); print("wrote", len(out), "models,", len(js), "bytes")
