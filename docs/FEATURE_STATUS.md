# Feature status register

One list of what exists, what is only research, and what does not exist. As of 2026-12-12. Edit `docs/feature-status.json` and run `node tools/make-feature-status.js`; a test checks that every file named here exists.

**Nothing in this application is clinically validated and it is not for patient care.**

Evidence key: `S` = software verified by automated tests; `I` = internal test on the model's own data; `E` = outside test on another dataset; `I+E` = internal and outside tests; `I; failed E` = internal test; outside test failed; `-` = none; `clinical validation` = none for any item.

## Analysis

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| CBC and biochemistry analysis | implemented | S | `assets/js/insight.js`, `assets/js/units.js` | Reference intervals are illustrative. |
| Formula engine (21 formulas) | implemented | S | `assets/js/formulas.js` | Every formula is UNREVIEWED in docs/CLINICAL_RULE_EVIDENCE_REGISTER.csv. |
| Supplied rule table (29 rules) | implemented | S | `assets/js/rules-supplied.js` | UNREVIEWED; no clinical review done. |
| Evidence fusion and disagreement reporting | implemented | S | `assets/js/fusion.js` | Compares what separate engines raised; agreement is not proof. |
| Competing-explanation prompts (DIS-01 to DIS-05) | implemented | S | `assets/js/fusion.js` | Teaching prompts, unreviewed, not decision rules. |
| Uncertainty and abstention | implemented | S | `assets/js/uncertainty.js` | Not validated. |
| Reference intervals | implemented-illustrative | S | `assets/js/refs.js` | Illustrative only; a laboratory must verify its own. |

## AI

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Provider policy: timeout, retries, health, token counts | implemented | S | `assets/js/ai.js`, `middleware/server.js` | Token counts only; no prices; kept for the session. |
| AI interpretation through a provider you choose | implemented-research | S | `assets/js/ai.js` | Needs your own key; no accuracy evaluation of the AI text. |

## Image models

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Cell isolation from blood-film photos | implemented-classical | S | `assets/js/images.js` | Thresholding and connected components, not a trained detector. |
| White cell classifiers v0.2.0 to v0.5.0 (13 classes) | implemented-research | I+E | `models/`, `docs/MODEL_EVALUATION.md` | Outside tests on 2 to 3 open sets; no clinical validation. Bodzas clean outside test run 13 Dec 2026: v0.5.0 not shown better than v0.4.0 (78.6% vs 82.9%). |
| Red cell shape model (7 classes) | implemented-research | I; failed E | `models/rbc_shape_classifier/` | Failed its outside test on RedTell. |
| Trained cell detector (YOLO) | needs-outside-input | - | `ml-training/train_detector.py` | Script only; needs an annotated, licensed dataset. |
| Platelet count or platelet morphology model | not-built | - |  | Only 'giant platelet' and 'platelet cluster' exist as WBC-model classes; platelets are excluded from scoring. |
| Red cell classes such as spherocyte, schistocyte, target cell, sickle cell, acanthocyte | not-built | - |  | The RBC model has 7 other classes (angled, borderline ovalocyte, burr, fragmented, ovalocyte, rounded, teardrop). A pre-registered attempt to learn spherocyte and target cell from two open datasets (13 Dec 2026, ml-training/RBC_V020_PLAN.md) did NOT transfer between sources (spherocyte 0 of 2,000 and 0 of 559 found), so nothing was built or released. |
| Parasite (malaria), reticulocyte, inclusion or crystal models | not-built | - |  |  |
| Disease-level diagnosis from images | not-built | - |  | No model does this; none is intended to. |

## Morphology

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Manual morphology protocol and image review | implemented | S | `assets/js/morph-ui.js`, `assets/js/morph-data.js` | Human-entered; AI suggestions are candidates for review. |

## Longitudinal

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Trends, reference change values (symmetric and direction-aware), CUSUM shift | implemented | S | `assets/js/trend.js`, `assets/js/stats.js` | Biological-variation values are illustrative defaults. |

## Laboratory

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Levey-Jennings and Westgard rules | implemented | S | `assets/js/lab-ops.js` | Needs real-world verification. |
| QC failure investigation prompts | implemented | S | `assets/js/lab-ops.js` | Areas to check, never a cause; unreviewed. |
| Method comparison (Bland-Altman, bias, correlation) | implemented | S | `assets/js/verify.js` |  |
| Import: CSV, HL7 and FHIR files | partial | S | `assets/js/importer.js`, `assets/js/import-ui.js` | Files only. |
| Live analyzer links (TCP, serial, ASTM) | needs-outside-input | - |  | Needs a gateway or backend; the app is static. |
| Lot-to-lot comparison | not-built | - |  | Would need a lot field on every QC point. |

## Reports

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Nine-section structured report with provenance labels | implemented | S | `assets/js/reports.js` | Exports to PDF, Word, Excel, CSV, JSON. |
| Model benchmark page | implemented | S | `assets/js/benchmark.js` | Fixed records of completed tests. |

## Platform

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Navigation in six sections | implemented | S | `assets/js/app.js` |  |
| Accounts and roles | implemented-client-side | S | `assets/js/admin.js` | Enforced in the browser only; not secure for patient data. |
| Interface languages | partial | S | `assets/js/i18n.js` | Partly translated; not every page. |
| Secure server database for patient data | not-built | - |  | Records live in browser storage. Not for patient care. |
| Literature retrieval and guideline lookup | not-built | - | `assets/js/retrieval.js` | Search is over local knowledge cards only. |
| Voice data entry | not-built | - |  |  |

## Validation

| Feature | Status | Evidence | Where | Note |
| --- | --- | --- | --- | --- |
| Clinical validation | not-done | - | `VALIDATION.md` | No model or rule has been compared with a laboratory's routine results or outcomes. |
| Expert review of rules, intervals and thresholds | not-done | - | `docs/CLINICAL_RULE_EVIDENCE_REGISTER.csv` | All 58 register rows are UNREVIEWED. |
