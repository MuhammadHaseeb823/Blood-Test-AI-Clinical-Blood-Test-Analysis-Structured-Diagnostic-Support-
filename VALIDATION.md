# Validation status

**This software has not been clinically validated.** Read this before citing results from it.

| Area | What has been done | What has not |
|---|---|---|
| Code correctness | 194 automated checks (99 core self-tests, 49 module tests, 35 account tests, 11 middleware tests; `npm test`); seeded fuzz, adversarial-ZIP and middleware tests (`tests/*.js`); Playwright page and feature tests (`tests/browser/`), all on mocked inputs | Independent code review; testing on every browser |
| Rules and patterns | 10 synthetic textbook-style cases (VAL-01..12) check that the code applies the stated rules | Comparison against real, de-identified patient results; sign-off by a clinical pathologist |
| Reference ranges | Internal ranges are labelled "illustrative, not validated"; per-set metadata and citations are supported | Verification against a laboratory's own population and analyser |
| Import | Parsers tested on small synthetic fixtures | Testing on real analyser/LIS output at scale |
| AI explanations | Mocked-endpoint tests; automatic answer checker (missing sections, numbers not in the supplied data) | Accuracy of any model's explanations; live-provider soak testing |
| Image models | Three EfficientNet-B0 models trained on open-licensed data with patient/slide-level splits, held-out test results with patient-level ranges, ONNX output checked against PyTorch, model cards in `ml-training/model_cards/`. White cell v0.2.0 also tested on a second scanner's data (Acevedo). Browser output matched Python on synthetic test images | Outside-lab test of white cell v0.3.0; any red cell result on stained slides from another lab (the one outside test done, on RedTell grayscale brightfield images, failed: no discocyte was called Rounded RBCs); expert re-labelling; rare classes (e.g. myelocyte, erythroblast) are weak; no target cells, spherocytes, sickle cells, platelet morphology or parasites; any prospective or clinical evaluation |
| Security | Roles in the browser app are interface-level only. The optional middleware has a shared-token mode and an account mode (per-person logins, server-checked roles, salted scrypt passwords, hash-chained audit log); both tested on synthetic requests | TLS, multi-factor login, password reset, penetration testing, data-protection arrangements; browser app still stores records in local storage |
| Fusion, trends, film pipeline, reader study, experiments | Unit-tested pure functions (stats, kappa, fusion, uncertainty, trend, segmentation on synthetic images) and page load tests | Any evaluation on real patient data; the cell finder is a threshold method, not a validated detector; biological-variation values are illustrative |

Intended use: teaching, method exploration and research prototyping with synthetic or properly de-identified, openly licensed data.
Not intended for: patient care, triage or any decision about a person's health.

To validate for your own use, follow the Rule-review card (Administration, Rules) and the 200-case comparison described in the project guide.

## Outside test of the CBC flagging logic (AneRBC reports, 7 Dec 2026)

Plan fixed before the run (`tests/external_anerbc_cbc.js`, header). Data: the CBC reports of AneRBC (CC BY 4.0). Results file: `ml-training/external_results/anerbc_cbc_results.json`.

**Data findings (made after the first run, before any conclusion):** the 1,000 AneRBC-II reports are exact copies of the AneRBC-I reports, and 102 reports repeat another report's text, so 898 distinct reports are used (421 "anemic" group, 428 "healthy" group, 49 unreadable or without ranges). The first parser read only 62% of the files and was corrected for the formats found; definitions and labels were not changed.

**Software check: passed.** Across 584 to 849 reports per analyte (9 analytes), the app's low/normal/high flag equalled the report's own flag (value outside the range printed on the report) in every case (7,345 of 7,345 flags).

**Agreement with the dataset group: not interpretable as diagnostic accuracy.** Giving the app each report's own range, "haemoglobin flagged low" matched the anemic group with sensitivity 68% (95% CI 64 to 72) and specificity 51% (46 to 55); adding low MCV or MCH gave 88% and 38%. The reason is the label, not the software: in the dataset's "healthy" group the median Hb is 11.6 g/dL and 53% of reports have Hb below 12 g/dL (anemic group: median 10.05). So the group names do not describe the blood counts, and many "false positives" are correct low-Hb flags. Intervals are report-level (no patient IDs) and too narrow. The reports look paediatric and age/sex are not given, so default adult ranges (second set of rows in the JSON) are not appropriate for them.

**What this does and does not show:** the flagging code reads and compares real-world report values correctly. It says nothing about diagnostic accuracy, because the dataset has no laboratory diagnosis column. Research only. Not validated for clinical use.

## Further documents
See `docs/`: `EVIDENCE_LEVELS.md`, `MODEL_EVALUATION.md`, `STATISTICAL_ANALYSIS_PLAN.md`, `FORMULA_AND_REFERENCE_AUDIT.md`, `CLINICAL_RULE_EVIDENCE_REGISTER.csv` (all rows unreviewed), `EXPERT_REVIEW_PACK.md`, `RISK_AND_SAFETY_FILE.md`, `MONITORING_PLAN.md`, `REPRODUCIBILITY.md`, `ARCHITECTURE.md`, `PAPERS.md`, `COLLABORATION.md`.
