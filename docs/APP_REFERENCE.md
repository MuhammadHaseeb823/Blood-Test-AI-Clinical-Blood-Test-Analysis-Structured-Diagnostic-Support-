# Blood Test Insight: full app reference (v3.11.0)

This is the detailed reference that used to be the front page. The short overview is in the [README](../README.md).

[![tests](https://github.com/muhammadhaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/actions/workflows/tests.yml/badge.svg)](https://github.com/muhammadhaseeb823/Blood-Test-AI-Clinical-Blood-Test-Analysis-Structured-Diagnostic-Support-/actions)

Modular haematology reasoning and teaching platform: a static front end (GitHub Pages) with an optional Node middleware. **For education and research only. Not a medical device, not clinically validated, not a diagnosis. Use synthetic or properly de-identified, openly licensed data in any public deployment.** See [VALIDATION.md](../VALIDATION.md) for exactly what has and has not been tested.

**What exists and what does not:** see [docs/FEATURE_STATUS.md](FEATURE_STATUS.md), the single status register (implemented, research-only, not built, not done).

## Documentation
Science and safety documents are in [`docs/` (this folder)]() (evidence levels, model evaluation, statistical plan, risk file, expert review pack, paper outlines).

## Quick start
No build step and no dependencies. Open `index.html`, or publish the folder on GitHub Pages. For a single portable file use `blood-test-insight-single.html`. Press **Ctrl/Cmd+K** for search, and use "Load example" on first run.

## Cite
Use [CITATION.cff](../CITATION.cff) (GitHub shows a "Cite this repository" button). Archived releases are on Zenodo: add the DOI here after the first release, in the form `https://doi.org/10.5281/zenodo.XXXXXXX`.

## Known limits
- Roles are interface-level only; there is no login or server-side access control.
- Built-in validation cases are synthetic; reference ranges are illustrative until your laboratory verifies them.
- Five research-only image models are included (white cell v0.2.0, v0.3.0, v0.4.0 and v0.5.0, red cell shape v0.1.0; see the **Trained models** page and `ml-training/model_cards/`). Each was tested on held-out data from its own datasets, and the white cell models also on other centres' images (Acevedo, MLL23, Park) under plans fixed in advance: v0.3.0 did worse than v0.2.0 outside, v0.4.0 and v0.5.0 improved (v0.5.0 raw 86.3% on Acevedo against 82.1%; Acevedo is not a clean test for v0.5.0), and weak classes remain (see `docs/MODEL_EVALUATION.md`). The red cell model was tested on RedTell (unstained grayscale brightfield, healthy donors) and **failed to transfer** (see its model card). The red cell data come from 25 myelofibrosis patients at one lab. No model is clinically validated.
- Live AI-provider behaviour, analyser gateways and the ClinQC API are not tested here (the ClinQC link was tested against the real ClinQC Pro page with synthetic data only; it needs the bridge from ClinQC's `bti-bridge` branch).
- Interface translation covers navigation and titles only.

## Run
No build step. Open `index.html` or publish the folder on GitHub Pages. There is no access code or login screen.

## Pages → master-plan sections
| Page | What it does |
|---|---|
| Dashboard | KPI tiles with sparklines, analyses-per-day chart, result-status and reference-profile donuts, most-abnormal and automated-finding bars, range gauges for the latest analysis, review list, engine status; one-click synthetic sample data |
| Patient & results | patient fields (age + unit, sex, pregnancy/trimester, sample date, lab, context), **automatic reference profile** (neonate/infant/paediatric/adolescent/adult/pregnancy) with **logged manual override**, inline unit selectors, draft autosave |
| Batch import | PDF, XLSX, CSV, TXT, JSON, XML, DOCX, images/scans (OCR); parameter + unit matching, validation, preview/edit, duplicate detection, patient-match confirmation, history, rollback, export |
| Results | colour **and written** status, reference source on every result, calculated indices (labelled), alerts, critical flags, delta checks, engine comparison |
| AI interpretation | separate engine, 7-section structure, provenance shown; Claude / ChatGPT / Gemini / compatible / your middleware |
| Manual morphology | 41 findings with schematic teaching pictures, per-finding protocols (grade, count+fields, ICSH schistocytes, NRBC/100 WBC, lobes, distribution), summary, atlas + quiz; feeds rule engines if enabled |
| AI morphology | separate page; image → suggested cells with confidence + coordinates + annotation; human accept/reject/reclassify/add; never overwrites manual record; manual-vs-AI disagreement table |
| Comparison | trends, % change, abnormality tracking, delta checks, morphology and AI history |
| Patients & records / search | structured local records, global search |
| Unit converter | top bar, own page and inline |
| Reference library | internal library on/off, your own sets (manual or CSV import), active set, source shown everywhere |
| Formula manager | add/edit/disable, validity + required inputs, version history, restore, test box (no AI involved) |
| Administration | integrations (each genuinely gates its feature), interpretation rules/thresholds, critical + delta limits, age bands, unit factors, grading scale, audit log, config backup/restore, role (UI-level) |
| Quality control | Levey-Jennings charts, Westgard rules (1-2s warning, 1-3s, 2-2s, R-4s, 4-1s, 10x), lots, corrective actions, QC status shown on results, CSV exchange with ClinQC Pro and a read-only live status link (ClinQC link page; needs a bridge file in ClinQC) (file-based) |
| Analyzers | instrument registry, per-analyzer test-code/unit mapping, HL7 v2 message tester; `.hl7` files also read by Batch import |
| Test dictionary | standard names, codes, units, formula use, your own import aliases |
| Reports | 7 report types → PDF (print), DOCX, XLSX, CSV, JSON; sections labelled automatic / AI / manual; review & approval block |
| ML engine & data | open/in-house CSV training in the browser (kept separate from the other engines) |

Six engines stay separate: formula, rule, AI, ML, manual morphology, AI morphology (+ your supplied rule table and the pattern engine). The comparison matrix shows agreement and disagreement and never picks a winner.

## Layout
`assets/js/`: `core` `units` `refs` `formulas` `insight` `interp` `rules-supplied` `morph-data` `api` `db` `zip` `importer` `import-ui` `morph-ui` `pages-core` `compare` `ai` `ai-pages` `admin` `reports` `images` `ml` `kb` `app`. Engines load in Node too (used by the middleware).

## Middleware
```
ANTHROPIC_API_KEY=... AUTH_TOKEN=use-a-long-random-token-16+chars ALLOWED_ORIGIN=https://your-site.example node middleware/server.js   # or OPENAI_API_KEY / GEMINI_API_KEY
```
Routes: `GET /health`, `POST /api/analyse`, `POST /api/explain` (also `/api/interpret`, `/api/morphology`). Set Settings → Middleware to its URL; keys never reach the browser.

See `ROADMAP.md` for exactly what is complete, partial or needs a backend.

## Single file
`blood-test-insight-single.html` is the same app with all CSS and JS inlined — it works alone (e.g. opened from a phone or uploaded as the only file). Rebuild it after edits with the inliner described in ROADMAP.md.

## Operating profiles
Administration → Integrations has one-click profiles (Basic, Laboratory, Research, AI-assisted, Manual morphology, Full hybrid); each switch can still be tuned.

## Tests
`node tests/run-tests.js` runs the built-in verification suite (reference selection, formulas, units, QC rules, import parsers). The same suite runs in-app under Engines & library → Self-test. `node tests/build-single.js` regenerates `blood-test-insight-single.html`.
