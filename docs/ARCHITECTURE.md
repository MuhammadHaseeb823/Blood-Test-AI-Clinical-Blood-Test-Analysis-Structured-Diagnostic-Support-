# Architecture

Blood Test Insight (3.11.0) is a static web application (HTML, CSS, JavaScript, no build step for normal use) with an optional Node middleware. It is a research and teaching platform. It is not a medical device and is not clinically validated.

## Design rule: separate engines
Each engine reads the same patient data and produces its own findings. Engines are never merged into one score. The comparison matrix and the Integrated view show where they agree, disagree or did not run.

```mermaid
flowchart LR
  IN[Patient data / import] --> F[Formula engine]
  IN --> R[Rule engine]
  IN --> T[Supplied rule table]
  IN --> P[Pattern engine]
  IN --> AI[AI interpretation]
  IN --> ML[In-browser ML]
  IMG[Blood film image] --> PIPE[Film pipeline: quality, cell finder]
  PIPE --> MODELS[Trained ONNX models]
  MAN[Manual morphology] --> FUS
  F & R & T & P & AI & ML & MODELS --> CMP[Comparison matrix]
  CMP --> FUS[Evidence fusion: evidence lines, contradictions, gaps]
  FUS --> REV[Structured human review]
  REV --> OUT[Reports / audit]
```

## Layers
1. **Core** (`core.js`, `units.js`, `refs.js`): parameter model, units (incompatible conversions refused), reference intervals with provenance, local storage, audit log.
2. **Engines** (`formulas.js`, `interp.js`, `rules-supplied.js`, `insight.js`, `ai.js`, `ml.js`, `morph-*.js`): independent of each other.
3. **Comparison and fusion** (`compare.js`, `fusion.js`, `trend.js`, `retrieval.js`, `uncertainty.js`, `explain.js`): combine outputs without hiding disagreement.
4. **Imaging** (`pipeline.js`, `models-ui.js`, `models-data.js`): image quality, threshold cell finder, per-cell classification with three ONNX models run by onnxruntime-web in the browser. The model file is checked against the SHA-256 in its model card before use.
5. **Research tools** (`research.js`, `stats.js`, `readers.js`, `experiments.js`): dataset register, statistics, reader-agreement study, experiment log, monitoring, figure export.
6. **Laboratory operations** (`lab-ops.js`, `lab.js`, `verify.js`, `db.js`): QC (Levey-Jennings, Westgard), method verification, profiles, records with a two-person workflow.
7. **Middleware** (`middleware/server.js`, `middleware/accounts.js`): AI proxy with shared-token mode or account mode (per-person logins, roles, hash-chained audit log). See `SECURITY.md`.

## Data and storage
Patient records and settings live in the browser's local storage. That is not a secure clinical record system. Images used with the models stay on the device. The optional middleware is the only server component.

## Quality
`npm test` runs the core self-tests (99), module tests (49), account tests (35) and middleware tests (11). All use synthetic data. They verify the code does what it states, not that the clinical content is right (see `EVIDENCE_LEVELS.md`).

## Modules added in the master-plan phases 2-4
| Module | Purpose |
|---|---|
| `fusion.js` | Groups engine findings into evidence lines (engines reading the same numbers count once), flags contradictions with human observations, lists missing information, "what would have to change" per flagged value. Never outputs a diagnosis. |
| `retrieval.js` | BM25 search over knowledge cards; checks that cited cards exist and numbers in AI text match the data. Does not prove a claim. |
| `uncertainty.js` | Confidence tier relative to each model's validation threshold, margin, entropy, simple input checks; returns "Unclassified, expert assessment required" when unsure. Heuristics are not validated. |
| `explain.js` | Occlusion maps: which part of the image the model's answer depended on. Not evidence that the model is right. |
| `trend.js` | Slope, change against reference change value, several parameters moving together. Biological-variation values are illustrative. |
| `pipeline.js` | Image quality, threshold cell finder, per-cell measurements, summary. Not a trained detector. |
| `readers.js` | Cohen and Fleiss kappa, consensus, human-alone vs AI vs human-with-AI analysis. |
| `stats.js` | Wilson intervals, exact McNemar, cluster and paired bootstrap, ECE, Brier, risk-coverage, AUC, PSI, reference change value. |
| `experiments.js` | Experiment log, dataset manifest hash, confidence drift monitoring, SVG figures. |
| `phase-ui.js` | Pages for the above. |
| `middleware/accounts.js` | Salted scrypt passwords, lockout, sessions, roles, hash-chained audit log, optional AES-GCM user file. |
