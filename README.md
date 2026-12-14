# Blood Test Insight

[![tests](https://github.com/muhammadhaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/actions/workflows/tests.yml/badge.svg)](https://github.com/muhammadhaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/actions)
![version](https://img.shields.io/badge/version-3.11.0-0f766e)
![licence](https://img.shields.io/badge/licence-MIT-blue)
![status](https://img.shields.io/badge/status-education%20and%20research-orange)

A haematology reasoning and teaching app that runs in the browser. It takes blood count results, applies reference intervals, formulas and a transparent rule engine, and shows what each finding rests on, what contradicts it and what is missing. It can also run small research image models on single cell crops.

> **Education and research only.** Not a medical device, not clinically validated, not a diagnosis. Every output is a suggestion for a qualified person to review. Test data in the app is synthetic.

## Live application

https://muhammadhaseeb823.github.io/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/

No install and no login. Press **Try an example case** on the home page.

## Screenshots

| | |
|---|---|
| ![Dashboard](docs/screenshots/01-dashboard.png)<br>**Dashboard** | ![Results](docs/screenshots/02-results.png)<br>**Results** with a tab for each section and the reference source on every value |
| ![Integrated view](docs/screenshots/03-integrated-view.png)<br>**Integrated view**: evidence, contradictions and gaps | ![Manual morphology](docs/screenshots/04-morphology.png)<br>**Morphology** (manual, AI and blood-film tabs) with teaching pictures |
| ![Trained models](docs/screenshots/05-trained-models.png)<br>**Trained models** with model cards | ![Model benchmark](docs/screenshots/06-model-benchmark.png)<br>**Model benchmark**: internal against outside accuracy |
| ![Quality control](docs/screenshots/07-quality-control.png)<br>**Quality control** (Westgard rules) | ![Reports](docs/screenshots/08-reports.png)<br>**Reports** with review and approval |
| ![Clinical explanations](docs/screenshots/09-clinical-explanations.png)<br>**Clinical explanations**, a tab inside Results (research and education only) | ![Hover info](docs/screenshots/10-hover-info.png)<br>**Hover the small i** next to any page title to see what the page is for |

## What it does

- **Results and reference intervals:** age, sex and pregnancy aware intervals, with the source shown on every result.
- **Transparent engines:** formulas, supplied rules, a pattern engine and an evidence-fusion view. The engines stay separate and the comparison never picks a winner.
- **Teaching tools:** 41 morphology findings with schematic pictures, an atlas and a quiz, a reader-study module and a quality control page with Westgard rules.
- **Import and reports:** PDF, spreadsheet, text and image import; reports as PDF, Word, Excel, CSV or JSON.
- **Optional AI explanations:** through your own key or middleware. The app works without any AI.
- **Research image models:** five models that run inside your browser, so images never leave the device.

## What the evidence shows

We tested the models on data from other laboratories, with the plan written down before each run. The honest summary:

| Model | Internal accuracy | Outside test | Verdict |
|---|---|---|---|
| White cell v0.4.0 (default) | 92.6% | 82.9% on the clean Bodzas set | best of the tested versions on the clean set |
| White cell v0.5.0 | 91.6% | 78.6% on the clean Bodzas set | newer, not shown to be better |
| Red cell shape v0.1.0 | 97.9% | failed on RedTell | do not use on images unlike its training slides |
| Spherocyte and target cell | none released | did not transfer between two open datasets | not built |

High scores on a model's own data did not predict performance elsewhere. Details, intervals and limits: [docs/MODEL_EVALUATION.md](docs/MODEL_EVALUATION.md) and [docs/EVIDENCE_LEVELS.md](docs/EVIDENCE_LEVELS.md). What exists and what does not: [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md).

## Quick start

No build step and no dependencies. Open `index.html`, or publish the folder on GitHub Pages. For one portable file use `blood-test-insight-single.html`. Press **Ctrl/Cmd+K** to search.

```
node tests/run-tests.js      # verification suite (240 checks)
```

## Documentation

| Topic | File |
|---|---|
| Full app reference (every page, middleware, layout) | [docs/APP_REFERENCE.md](docs/APP_REFERENCE.md) |
| Feature status (built, research-only, not built) | [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md) |
| Evidence levels and model evaluation | [docs/EVIDENCE_LEVELS.md](docs/EVIDENCE_LEVELS.md), [docs/MODEL_EVALUATION.md](docs/MODEL_EVALUATION.md) |
| Validation and tests | [VALIDATION.md](VALIDATION.md) |
| Risk, safety and monitoring | [docs/RISK_AND_SAFETY_FILE.md](docs/RISK_AND_SAFETY_FILE.md), [docs/MONITORING_PLAN.md](docs/MONITORING_PLAN.md) |
| Model training and data register | [ml-training/](ml-training/) |
| Change history and roadmap | [CHANGELOG.md](CHANGELOG.md), [ROADMAP.md](ROADMAP.md) |
| Security and contributing | [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md) |

## Known limits

- Roles are interface-level only; there is no login or server-side access control.
- Reference intervals are illustrative until your laboratory verifies them.
- The research models are for single, centred cell crops. Each one's limits are on its model card.
- Live AI provider behaviour and analyser gateways are not tested here.

## Related project

[ClinQC Pro](https://github.com/MuhammadHaseeb823/Clinqc-Pro): a separate clinical biochemistry quality control training app. The two can exchange synthetic QC data.

## Cite and licence

Use [CITATION.cff](CITATION.cff) (GitHub shows a "Cite this repository" button). Archived releases will be on Zenodo. Licence: MIT.

M. H. Tariq, 2026. Education and research tool, not a medical device.
