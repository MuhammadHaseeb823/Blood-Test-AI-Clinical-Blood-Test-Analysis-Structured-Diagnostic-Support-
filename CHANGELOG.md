# Changelog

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
