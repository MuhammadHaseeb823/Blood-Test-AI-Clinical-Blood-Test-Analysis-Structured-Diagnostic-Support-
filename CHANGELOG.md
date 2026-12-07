# Changelog

## 3.11.0 (2026-12-06)
Master-plan release: evidence fusion, uncertainty, trends, blood-film pipeline, reader study, experiment tools; three research-only image models. Research use only; not clinically validated.
- **Integrated view (new page):** the separate engines' findings grouped by evidence line (engines reading the same numbers count as one line), contradictions with human observations, missing information, teaching-card clues and questions, "what would have to change" per flagged value, a structured human review that is saved and exportable, knowledge-card search (BM25) and a citation checker for AI text (checks cited cards exist and that numbers match; it does not prove a claim).
- **Uncertainty and abstention:** model answers now carry a confidence tier relative to the model's own validation threshold, margin, entropy, and simple unvalidated input checks; low-confidence or unsupported input returns "Unclassified, expert assessment required". Occlusion map on the Trained models page shows what the model used (not that it is right).
- **Trends over time (new page):** per-parameter slope, change between results against the reference change value, and several parameters moving together. The biological-variation values are illustrative defaults and are labelled as such.
- **Blood film pipeline (new page):** image quality check, threshold-based cell finder (not a trained detector, not validated), per-cell measurements, optional per-cell candidate labels from a trained model, summary and CSV. Counts are candidate labels, never "percent abnormal".
- **Reader study (new page):** Cohen and Fleiss kappa, consensus with ties left for discussion, and a human-alone / AI / human-with-AI analysis (help, harm, automation bias, McNemar).
- **Experiments and monitoring (new page):** experiment log with CSV export, dataset fingerprint (SHA-256 of a file manifest), drift monitoring of model confidence (PSI, proposal thresholds), SVG figures (confusion matrix, reliability diagram).
- **Statistics module:** Wilson intervals, exact McNemar, cluster and paired bootstrap, kappa, ECE, Brier, risk-coverage, AUC, PSI, reference change value.
- **Outside test of the white cell models RESULT (6 Dec 2026, Acevedo, 14,744 images, run by the owner on Kaggle):** v0.3.0 scored 78.1% on the 7 comparable groups, WORSE than v0.2.0 (82.6%); immature granulocytes 49.6% vs 82.9%, erythroblasts 36% for both; v0.3.0 referral kept 61% at 85.2% accuracy with 1332 of 3232 errors still passing. Recorded in both model cards, MODEL_EVALUATION.md and EVIDENCE_LEVELS.md. v0.2.0 remains the better-supported white cell version.
- **Acevedo error analysis (confusion counts supplied 7 Dec 2026):** erythroblasts are named correctly only about 26% of the time by both white cell models (34-39% are called giant platelet); v0.3.0 turns more immature granulocytes into basophils (19.8% vs 6.5%) and more monocytes into blasts (192 vs 64); normal cells called blast: 899 (v0.3.0) vs 698 (v0.2.0). Counting all 13 classes, accuracy is 73.0% (v0.3.0) and 77.3% (v0.2.0); the pre-registered grouped score ignores blast, giant platelet and platelet cluster and flatters both. Recorded in both model cards.
- **Outside test of the CBC flagging logic (AneRBC reports):** flags matched the reports' own flags in every case (7,345 of 7,345 flags); agreement with the dataset's group names is not interpretable because the 'healthy' group has a median Hb of 11.6 g/dL. AneRBC-II reports are copies of AneRBC-I. Script `tests/external_anerbc_cbc.js`, results in `ml-training/external_results/`.
- **ClinQC link is now two-way:** after a confirmation dialog, BTI can add one QC result to ClinQC (scored by ClinQC's own Westgard/EWMA/ML pipeline) or edit an analyte there (reference interval, TEa, control lot, level mean/SD), and can copy reference intervals either way when units match and sex does not matter. New bridge messages `clinqc:addRun` and `clinqc:setAnalyte`; other ClinQC tabs reload automatically. Tested end to end against the real ClinQC page (rejected values, bad analytes, bad ranges refused). Tests CQ-13 to CQ-16.
- **Haematology in the ClinQC link:** ClinQC Pro now has 16 full blood count presets (WBC, RBC, HGB, HCT, MCV, MCH, MCHC, RDW, PLT, MPV, differential %, reticulocytes); the BTI map covers them (TEa from the 2024 CLIA limits, reference intervals from the OHSU adult table, both cited in each preset; control levels are placeholders to replace from your lot insert). Two-way links: ClinQC sidebar opens BTI, BTI's ClinQC page opens ClinQC.
- **Chula-RBC-12 register entry:** GitHub LICENSE is MIT, paper text carries no ethics statement; still NOT CLEARED until the authors confirm.
- **Outside-test script for the white cell models:** `ml-training/external_acevedo_onnx.py` runs v0.3.0 and v0.2.0 on the Acevedo images from the shipped ONNX files (no training code), with the plan fixed in its header, per-group Wilson intervals, referral behaviour and an exact McNemar comparison on the same images. Not yet run on the real Acevedo data. Register: added Chula-RBC-12 (licence wording unclear, NOT CLEARED, test-only lead) and the Barcelona spherocytosis set (no labels), AneRBC v1 link corrected.
- **ClinQC link (new page, Laboratory):** read-only background link to ClinQC Pro through a hidden frame and a small message bridge (`integrations/clinqc-bridge.js`, protocol in `docs/CLINQC_INTEGRATION.md`). Shows QC failure/warning/unknown/stale alerts on results, Levey-Jennings chart with a Westgard re-check that flags disagreement, lot, reagent and calibration records, optional confirm-before-save when QC failed. Origin and window are checked, messages validated and size-capped, offline mode blocks it. 10 tests plus a browser test against a mock ClinQC. The real bridge for ClinQC Pro is written (branch `bti-bridge` in the ClinQC repository) and was tested against the real ClinQC page with synthetic data. Only 8 analytes overlap with this app (urea, creatinine, iron, calcium, uric acid, bilirubin, ALP, LDH) because ClinQC is biochemistry QC.
- **Sidebar and Manual:** the 37 pages are regrouped into six groups of 5-6 and work as an accordion (8 rows visible at start instead of about 14; the Find-a-page box still searches all). The Manual now has cards for Trained models, Integrated view, Trends, Blood film pipeline, Reader study, Experiments, finding pages and the project documents.
- **Middleware account mode:** per-person logins with server-checked roles, salted scrypt passwords, lockout, session expiry, hash-chained audit log, optional encrypted user file (35 + 11 tests). Not a complete security solution; see SECURITY.md.
- **Documentation set (`docs/`):** architecture, model evaluation (Wilson intervals), statistical analysis plan, evidence levels, formula and reference audit (no arithmetic errors; one misnamed id), clinical rule register (52 rows, all UNREVIEWED), expert review pack, risk file, monitoring plan, reproducibility, paper outlines, collaboration pack.
- **Training configs:** `ml-training/configs/*.json` and `run_config.py` write a run record (config, command, git commit, manifest hash, versions). Unrecorded settings are left null, not guessed.
- **Tests:** 99 core + 49 module + 35 account + 11 middleware checks (`npm test`).
- **Fixed during development:** the cell finder did not flag cells touching the image edge because the opening step removed edge pixels.

## Earlier ML work (2026-12, released in 3.11.0)
- **Red cell model outside test (RedTell, 2026-12-06): FAILED.** 5,701 cells from healthy donors, unstained grayscale brightfield. Plan fixed beforehand (Discocyte to Rounded RBCs, Echinocyte to Burr Cells), one run, no tuning. The model never predicted Rounded RBCs; discocyte recall 0.0%, echinocyte recall 2.1%; only 34% of cells passed the referral threshold. This shows it does not transfer to images unlike its myelofibrosis training slides; it is not a test on other stained-slide labs. Crop style was not matched to the training crops, and there are no donor IDs. Recorded in the model card, register and Trained models page. RedTell's anaemia part has only image-level group labels (no per-cell shape), so it cannot train sickle or target cell classes.
- **Collapsible sidebar:** pages are grouped and each group folds; Engines & library and Help start folded (choice remembered); a "Find a page" box filters all 32 pages; Trained models now sits under Work.
- **Documentation sync:** README, VALIDATION and .zenodo.json no longer say that no trained model exists; test count updated to 99.
- **Dataset register:** now lists the six open-licensed datasets that were checked (Acevedo PBC, Elsafty RBC, AneRBC v1, Bodzas WBC, Park multi-focus WBC, KU-Optofil PBC) and the seven that were NOT cleared; in-app register matches `ml-training/dataset_register.csv` and has `downloaded` / `contents_checked` columns. KU-Optofil marked downloaded and checked.
- **ML pipeline (`ml-training/`):** fetch, manifest, patient-level re-split, EfficientNet-B0 training (resume, strong augmentation), external test on Acevedo, ONNX export with model card.
- **First trained model (research only, not validated for clinical use):** KU-Optofil, 13 classes. Internal test accuracy 92.1%, macro-F1 0.69 (patient-level split). On Acevedo (another scanner) mature cell types scored about 89.5%, erythroblasts were found only 36% of the time, immature-granulocyte calls were right about 80% of the time. Weights are the epoch-3 best checkpoint. Rare classes are unreliable; blast evidence rests on very few patients.
- **Trained models page (Engines & library):** shows the model cards of all three trained models (status, test results, patient-level ranges, referral thresholds, limits, data licences, file checksums) and, when the app is opened from a web address, classifies a cropped cell image **inside the browser** with onnxruntime-web (no server, the image stays on the device). The model file is checked against the SHA-256 in its card before use. Browser output matched onnxruntime (Python) on all three models in a real Chromium test. Needs `models/` and `assets/vendor/ort/` (about 58 MB) next to the app; the single saved HTML file shows the cards only. Cards are regenerated with `python tools/make-models-data.py`. Research only; not validated for clinical use.
- **White cell model v0.3.0 (clean Kaggle retrain, research only, not validated for clinical use):** early-stopped at epoch 6 of 10. Test (5,765 cells, 56 patients): accuracy 94.2% (patient-level range 92.8-95.7%), macro-F1 0.691 (range 0.56-0.72). Compared with v0.2.0 (chosen by validation): +1.5 to +2.8 points accuracy, no evidence of a macro-F1 difference, worse on rare classes (myelocyte, platelet cluster, reactive lymphocyte). Referral threshold 0.759 (validation): keeps 91.3% of test cells at 97.6% accuracy; 129 of 336 errors still pass. ONNX agrees with PyTorch on 512 real images. NOT externally validated (Acevedo download failed with HTTP 403); v0.2.0 remains the externally checked version.
- **Red cell shape model v0.1.0 (research only, not validated for clinical use):** EfficientNet-B0 on the Elsafty RBC set (7 of 9 classes; overlapping-cell classes excluded), split by slide (17 train / 4 val / 4 test, seed 42), trained to the best validation epoch (19, early stopping). Test (4 unseen slides, 25,712 cells): accuracy 97.9%, macro-F1 0.973 (slide-resampling range 0.956-0.975). Weakest: angled cells (F1 0.925). Referral threshold 0.89 chosen on validation: keeps 94.1% of test cells at 99.5% accuracy; 113 of 537 errors still pass. ONNX export agrees with PyTorch on all 512 real test images checked. All 25 patients have myelofibrosis, one lab/scanner; no external red-cell test exists. Target cells, spherocytes, sickle cells are not covered. Model cards: `ml-training/model_cards/`.

## 3.10.1 (2026-11-28)
Fixes from an independent review of 3.10.0.
- **Method Verification:** linearity no longer reports a false PASS on degenerate data (all-zero, constant or too-few expected values); a pass/fail is returned only when every value and the limit are finite, otherwise an error is shown. Carry-over now has an acceptance-limit field and a pass/fail result.
- **Offline mode:** the image-model connection and the CSV-URL import now go through the same guard (`BTI.net.guard`); localhost/LAN addresses are still allowed.
- **Middleware:** secure defaults. Binds to 127.0.0.1; refuses to start with a provider key and no `AUTH_TOKEN` (min. 16 chars) or with a non-loopback host and no token; exact-origin CORS; timing-safe token check; per-IP rate limit; `/health` no longer reveals the provider.
- **Lab profiles:** strict validation, change preview and confirmation, automatic restore point, one-click rollback; sections absent from a bundle are left unchanged.
- **ZIP import:** declared sizes are checked before decompression, inflate is capped, CRC and size are verified, unsafe paths and ZIP64 are rejected.
- **Folder import:** reports supported files found, read and not read (200-file cap).
- New reproducible tests: `tests/fuzz.js` (seeded), `tests/zip-adversarial.js`, `tests/middleware-test.js`, `tests/browser/pages.js` (31 pages, desktop and phone), `tests/browser/features.js`. 93 self-tests (was 86).
- Docs: authentication wording clarified (shared-token middleware, no user accounts); "dependency-free" clarified (optional PDF/OCR use a CDN).
- Metadata: CITATION.cff release date aligned with this changelog.

## 3.10.0 (2026-11-28)
- Engine Sandbox (formula and reference-interval changes compared old vs new on example cases before activation).
- Laboratory Profile Manager (named bundles of reference sets, formulas, rules, analysers, aliases, QC rules, units; export/import; imported profiles never auto-applied).
- Evidence & Knowledge Centre (source, version, status, reviewer, date, validation note and limitations for every formula, reference set, rule set and model; knowledge library with review dates).
- Method Verification Centre (precision, method comparison/bias with Bland-Altman limits, linearity, carry-over, reference-interval check; records saved with raw data).
- Dashboard "Recent & favourite patients" widget; favourites shown first in Ctrl/Cmd+K.
- Folder and sub-folder import (picker and drag-drop).
- Offline mode switch (blocks AI providers, CDN libraries, image search; local servers still work) and an offline cache when served over http(s).
- 86 self-tests (was 76).

## 3.9.0 (2026-11-27)
- Fixed horizontal overflow on the Manual page (desktop and phone); fuzz-tested 1,500 random/garbage inputs through the engine with no errors.
- Second-opinion AI mode (two providers, side-by-side, keyword difference note).
- GitHub Actions workflow (tests, single-file build, Python syntax check).
- `ml-training/fetch_datasets.py`; release metadata (CITATION.cff, .zenodo.json, VALIDATION.md, package.json).
- Version string now reads 3.9.0 everywhere (earlier builds showed 3.0.0).

## 3.8
- Synthetic validation library (VAL-01..12), clinical rule-review sign-off, AI answer checker, command palette (Ctrl/Cmd+K), shortcuts, first-run tour.

## 3.7
- Attachments (pictures, PDF, spreadsheets, Word, text) in the AI explanation panel.

## 3.6
- Gemini refusal handling (retry with laboratory-education framing), Research centre, image-quality check, ML pipeline extras (Grad-CAM, detector).

## 3.2 - 3.5
- Import confidence and verification, ZIP/XLS/ASTM/FHIR, sample workflow with two-person rule, model versioning and external validation, i18n for navigation, draggable dashboard, self-test page.

## 3.1 and earlier
- Master-plan modules: QC, analyzers/HL7, dictionary, operating profiles, ClinQC CSV exchange, chart dashboard.
