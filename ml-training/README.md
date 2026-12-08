# Trained image model pipeline (research)

The app's built-in morphology schematics and the general-purpose vision model are **not** a trained, validated classifier.
This folder is the route to one: public CC-licensed datasets → patient-level split → transfer learning → independent
evaluation → ONNX → a small API the app can call. **Nothing here has been run on real data by the author of this
folder** — the data-preparation, evaluation and serving code were exercised on synthetic data only; the training and
export scripts follow the standard PyTorch API but need your GPU/CPU run and your review.

## Order of work
1. **Register datasets** — edit `dataset_register.csv`. Open each dataset page, read the licence *and* the ethics/consent statement, then set `licence_verified` to `YES`. `prepare_data.py` skips anything not verified.
2. **Place images** as `datasets/<dataset_id>/<class_name>/*.jpg` (keep each dataset's own structure; never merge folders blindly).
3. `python prepare_data.py --group-regex "^(P\d+)_"` → `manifest.csv` + report. Splits are **by patient/slide group**. Without a group id the report warns that leakage cannot be excluded (the PBC dataset has no patient ids in its file names — treat its results as optimistic).
4. `python train_classifier.py --manifest manifest.csv --out runs/wbc_v1` → best checkpoint, `predictions_val.csv`, `predictions_test.csv` (test used once).
5. `python evaluate.py runs/wbc_v1/predictions_val.csv --suggest-threshold 0.95` → pick the abstention threshold **on validation data**; then `python evaluate.py runs/wbc_v1/predictions_test.csv --threshold <t> --out metrics_test.json`.
6. **External validation** — run the same model on images from another microscope/laboratory, build a predictions CSV in the same format, and run `evaluate.py` again. This is the number that matters.
7. `python export_onnx.py --run runs/wbc_v1 --metrics metrics_test.json --threshold <t> --datasets pbc` → `model.onnx` + `model_card.json` (status stays *research – not validated*).
8. `MODEL_DIR=runs/wbc_v1 API_TOKEN=... uvicorn serve:app --port 8000`, then in the app: **AI morphology → Trained image model**, enter the URL and token.

## What the app does with it
* Sends **cropped single cells** (the boxes you draw or accept on the picture) to `/classify`; shows the model's own label, probabilities, abstain/review flags and the model card.
* Results stay in a separate column labelled *trained model* — never merged into AI-vision or manual findings, never auto-accepted.
* Corrections you make are only *candidate* annotations; retraining on them needs a second reviewer and a new, versioned run.

## Hard rules
* PBC-type models classify **single centred cells**, not whole fields.
* Report CIs and external validation, not just internal accuracy.
* Keep the model card's `status` honest; changing it is a governance decision, not a code change.
* Datasets: keep attribution text from the register in anything you publish.

## Optional extras (not run by the author)
* `gradcam.py` — Grad-CAM overlays for reviewing failures of the EfficientNet classifier (`--only-wrong`). Explains where the model looked; it is not validation.
* `train_detector.py` — YOLO whole-field detection (needs a box-annotated dataset you are licensed to use; PBC-style single-cell sets cannot train it). Segmentation (U-Net/Mask R-CNN) is not included.
* In the app, **Research centre** holds the editable dataset register (download it as `dataset_register.csv`), the image-quality check, exported candidate annotations and the history of connected model servers.


## Status of trained models (read before using anything)
* `ku_wbc_classifier` v0.2.0 (externally checked on Acevedo) and v0.3.0 (clean retrain, higher internal accuracy, worse on rare classes, WORSE than v0.2.0 on Acevedo (78.1% vs 82.6%), better than v0.2.0 on MLL23 (41.3% vs 37.2%): both failed outside their source): research only. Trained on KU-Optofil (CC BY 4.0). See the model card `known_limits` and `external_validation` fields: it is weak on erythroblasts and rare granulocyte stages and was tested on one outside dataset only.
* Datasets used and not used are recorded in `dataset_register.csv`; only rows with licence_verified = YES may be used. Step-by-step instructions: `GUIDE_DOWNLOAD_AND_TRAIN.md`.
* `rbc_shape_classifier` (research only): trained on Elsafty RBC (CC BY 4.0, Licence line confirmed on the Figshare record page 5 Dec 2026). 7 classes, slide-level split, internal test accuracy 97.9% on 4 unseen slides from the same lab. Not tested on any other scanner or disease. See its model card `known_limits`.

## Using a trained model without a server
Copy a model folder (model.onnx + model_card.json + classes.json) into `models/<name>/`, then run `python tools/make-models-data.py`. The app's **Trained models** page lists it and can classify a cropped cell image in the browser when the app is served over http(s) (GitHub Pages or `python -m http.server`). The server route (`serve.py`) still works for the AI morphology card.
