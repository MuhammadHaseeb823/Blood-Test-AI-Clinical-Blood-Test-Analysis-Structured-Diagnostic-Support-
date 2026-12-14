> **Note (December 2026).** This file is a dated log of build passes. Lines saying something is "not done" were true when written, and some have since changed (FHIR import and research-only trained image models now exist). **The current, authoritative list is [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md).** What is planned next, and what is deliberately not claimed, is in [docs/NEXT_STEPS.md](docs/NEXT_STEPS.md).

# Status and limits (read before relying on anything)

## Complete and tested in this build
Formula engine, rule engine, supplied-rule parity, unit conversion, automatic profile selection + logged override, reference library (internal/external/custom, source on every result), integration gating, manual morphology with protocols, NRBC→corrected WBC, CSV/XLSX/DOCX/JSON import paths (CSV/TXT/JSON/XML tested; XLSX/DOCX read via built-in ZIP reader), duplicate detection and rollback, records, comparison and delta checks, reports (XLSX/DOCX validated with openpyxl/python-docx), configuration backup/restore, audit log, middleware routes.

## Partial — works but with caveats
- **PDF, scanned PDF and image OCR**: use PDF.js / Tesseract.js loaded from a CDN on first use. Not exercised offline here; OCR values are flagged for checking and are less reliable.
- **AI interpretation**: works with your key/middleware; output depends on the model and is not clinically validated.
- **AI morphology**: asks a general vision model for boxes. It is *not* a trained, validated classifier; no sensitivity/specificity is claimed. A real model needs expert-labelled images, QC and validation.
- **Morphology pictures**: original schematic illustrations, not microscopy. You can attach your own properly licensed images with attribution.
- **Internal reference ranges**: illustrative defaults, not a validated source — load your laboratory's own.
- **ML engine**: in-browser classical models (logistic regression, forest, boosting, SVM). Separate trained image models now exist as research-only ONNX files (see Trained models and docs/MODEL_EVALUATION.md); none is clinically validated, and a red cell shape model failed its outside tests.
- **PDF reports**: via the browser print dialog ("Save as PDF").

## Needs a secured backend (not possible on GitHub Pages)
Real authentication and per-user permissions (roles here are UI-only), encrypted storage, server-side audit trail, shared multi-user database, consent management, patient-data retention/deletion policy, protected AI/ML hosting.

## Added in v3.1 (partial by nature)
- **QC**: charts and rules run in the browser on points you enter/import; it does not replace your laboratory QC system or ClinQC Pro. There is no live ClinQC API (ClinQC Pro documents none) — exchange is by CSV (`Date, Analyte, Level, Value`).
- **Analyzers**: registry, mapping and HL7 parsing are real; live TCP/serial/ASTM links, bidirectional worklists and LIS/FHIR need a gateway service (not possible on GitHub Pages).
- **Test dictionary**: user aliases are applied to import; the dictionary does not yet hold sample types or method-specific mappings.
- **Sandbox**: formulas have a test box and version compare; there is no general approve/rollback sandbox for rules, references and protocols yet.
- **Sample manager / authorisation workflow**: records have review/approval fields, but no full sample-status workflow (registered → validated → authorised → released) or configurable pipeline.
- **Dashboard widgets** are fixed (not user-rearrangeable).
- FHIR R4 import exists (fourth pass below). TIFF and ZIP-batch import are not built.

## Not implemented yet
Multi-language interface/reports; trained CBC, platelet and trend ML models (white cell and red cell image models exist as research-only files); validated protocol library beyond the editable defaults; literature citation database per rule.

## External review (Nov 2026) — status

Done: auto-selection OFF no longer assumes an adult profile (results show "not assessed" until a profile is chosen); missing age/sex warnings; internal reference set labelled "not validated"; formulas RDWI, Shine & Lal, Green & King, PLR, MLR added (with limitation notes); unknown inputs now report "missing" instead of "invalid"; 41-case self-test (Engines & library → Self-test, or `node tests/run-tests.js`, writes `tests/report.csv`); `node tests/build-single.js` rebuilds the single file.
Already present (review was mistaken): override reason is mandatory and audit-logged; schistocyte 1,000-cell provisional protocol; manual/AI morphology comparison table.
Also done (second pass): per-result import confidence (high/medium/low; low needs a 'verified' tick); reference-set citation/version/population/specimen/analyzer/validated fields (unvalidated sets are labelled on every result); Evidence trace card on Results; ML model versions with explicit approval (training never replaces the active model); morphology draft report built only from entered observations; ZIP batch import (max 200 files / 80 MB, unsupported files reported).
Third pass: per-interval citation (CSV `citation` column + editor field); random forest, gradient boosting and linear SVM beside logistic regression, with sensitivity, specificity, ROC-AUC, 95% CI, calibration error/Brier, and external validation on an independent CSV; ASTM E1394 file import; legacy .xls import (OLE2/BIFF8); sample workflow (analysed → reviewed → authorised by a *different* person, reject, re-open with reason; authorised records cannot be deleted); interface language for navigation/titles (es, fr, ar, ur; RTL) — clinical text, rules and reports remain English.
Fourth pass: FHIR R4 import (Bundle/Observation, LOINC-coded, age from birth date); patient-grouped ML split (optional group column keeps each patient wholly in train or test); dashboard widgets can be dragged, hidden and reset (saved per browser).
Still not done (cannot be done in a static page, or needs outside input): live analyzer links (TCP/serial/ASTM streams) — need a gateway service; real microscopy images — need licensed images (add your own via image upload); secure backend, real authentication and server-side permissions — roles and the two-person rule are UI-level only; translation of clinical content and reports; TIFF/DICOM import (browsers cannot render TIFF; DICOM needs a dedicated viewer); live ClinQC API (it documents none).

## Fifth pass — AI attachments, real-image gallery, trained-model route
Done: attach pictures, PDFs, XLSX/XLS/DOCX/CSV/text to the AI (Claude, ChatGPT, Gemini; local vision models for pictures) with a question box, also included in "Run AI interpretation"; Gemini safety-filter blocks and short refusals are explained with what to try; Image gallery (own uploads + Wikimedia Commons search, with licence/source/attribution required, "verified by a morphologist" flag, shown under each finding on the Manual morphology page); `ml-training/` (dataset register with licence gate, patient-group split, EfficientNet-B0 training, evaluation with CIs/ECE/abstention, ONNX export + model card, token-protected inference API); "Trained image model" card on AI morphology that classifies your boxes through that API and keeps results separate.
Verified here: data preparation (licence gate, duplicate/corrupt removal, no group straddles splits), evaluation, the inference API with a synthetic ONNX model, and the app hook against it; attachment payloads for all three providers against mocked endpoints.
NOT verified here: actual model training/export (no PyTorch in this environment), the Commons search against the live service and live Claude/ChatGPT/Gemini calls (no network access to them from here), whole-field detection/segmentation (YOLO/U-Net: not built), Grad-CAM, ONNX-in-browser, haemoglobinopathy-specific numeric model (needs a labelled dataset with a proper reference standard).

## Sixth pass — Gemini refusals, Research centre, detector/Grad-CAM scripts
Done: vision/PDF requests that Gemini (or any provider) blocks or declines are retried once automatically with a plain laboratory-education framing, and Gemini's adjustable safety filters are set to BLOCK_NONE for those calls (its non-adjustable policy can still decline — the message then says to switch provider); false "refusal" detection on normal answers fixed; Research centre page (objective image-quality check — resolution, focus, brightness, contrast, clipping, colour cast; editable dataset register with licence/ethics gates and CSV export compatible with `ml-training/`; candidate annotations with AI original, human final, reviewer and date, exported as *candidates* not labels; history of connected image-model servers; numeric-model CSV template); AI morphology shows the quality check and stamps every accept/reject/reclassify with reviewer and original AI label; `ml-training/gradcam.py` and `ml-training/train_detector.py` (YOLO whole-field detection).
Verified here: Gemini retry and safety settings against a mock endpoint; image-quality logic on synthetic and generated images; register and candidate-annotation flows in the browser.
NOT verified here: Gradcam/detector scripts (syntax-checked only — no PyTorch/ultralytics/GPU), live Gemini behaviour, U-Net/Mask R-CNN segmentation (not written), ONNX Runtime Web in-browser inference (not built), any trained model's accuracy — no real model has been trained in this environment. Real datasets (PBC etc.) must be downloaded and checked by you; this environment cannot reach them.

Seventh pass: the AI explanation panel on the Results page now has its own "Attach pictures or files" control (pictures, PDF, XLSX/XLS, DOCX, CSV/text); attachments are shared with the AI interpretation page and sent with every message (tested against a mocked Claude endpoint: PDF, image and CSV text all arrive).

## Eighth pass (v3.8)
Added: synthetic validation library (VAL-01..12, 73 self-tests total); clinical rule-review sign-off (Admin → Rules, shown on reports and evidence trace); AI answer checker (missing sections, numbers not in the supplied data) plus bracketed-citation prompt line; Ctrl/⌘+K command palette, "g then letter" shortcuts, "?" help, first-run tour; `BTI.openPatient`; `BTI.db.patients()` made tolerant of minimal records.
Still NOT done (needs outside resources): second-opinion mode (needs two provider keys), live analyzer gateway, real authentication/backend, a trained image model/segmentation, the real ClinQC API, clinical-content translation, licensed microscopy images. Validation cases are synthetic, not clinical validation.

## Ninth pass (v3.9)
Added: second-opinion mode (Settings -> AI -> Second opinion; same prompt to two providers in parallel, side-by-side view, keyword difference note; 3 self-tests, 76 total; browser-tested against mocked endpoints only); GitHub Actions workflow running the tests and single-file build; `ml-training/fetch_datasets.py` (Chula RBC-12 with checksum, NHANES CBC to CSV; syntax-checked, not run because this environment has no access to those hosts).

## Tenth pass (v3.10.0, hardened in v3.10.1)
Added: Engine Sandbox, Laboratory Profile Manager, Evidence & Knowledge Centre, Method Verification Centre, favourites and recent-patients widget, folder import, offline mode and cache (see CHANGELOG).
Still not done (needs outside resources): server-side authentication and database, live analyser/LIS adapters, trained image/ML models, segmentation, real ClinQC API, clinical-text translation, licensed microscopy images, report template manager with logos, DICOM, training/competency module, interactive annotation tool with masks.
