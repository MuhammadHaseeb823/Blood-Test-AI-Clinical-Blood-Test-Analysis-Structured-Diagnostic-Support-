# ClinQC Pro link (read-only background integration)

ClinQC Pro stays the master QC record. Blood Test Insight only **reads** a status message from it and shows it next to results. It never writes to ClinQC and never decides that a result is safe to report.

## How it works
Both are browser apps. Blood Test Insight opens ClinQC in a hidden frame and sends one message (`clinqc:status`). A small bridge file inside ClinQC answers with the current QC state. Blood Test Insight checks the answer, caches it, and uses it to:
- show a **QC failure / warning / no data** alert on any result for that analyte,
- warn when the status is **older than a limit** (default 24 h) or has never been read,
- draw ClinQC's control points as a Levey-Jennings chart and **recompute the Westgard rules** as a cross-check (it flags a disagreement),
- list lot, reagent lot and calibration records,
- optionally **ask for confirmation before saving a record** when QC has failed (the choice is written to the audit log).

## Setup (about 5 minutes, doable on a phone through GitHub)
The ready-made bridge is in the ClinQC Pro repository on the branch `bti-bridge` (file `clinqc-bridge.js` plus one script line in `index.html`).
1. Merge that branch into ClinQC's `main` (open https://github.com/MuhammadHaseeb823/Clinqc-Pro/compare/main...bti-bridge, Create pull request, Merge). Wait about a minute for GitHub Pages.
2. In Blood Test Insight open **Laboratory, ClinQC link**, check the address, switch **Use ClinQC status on results** on, save, press **Read ClinQC now**.
3. Open ClinQC Pro once on the same device and enter or import some QC runs. The bridge reads the signed-in user's saved data (IndexedDB `ClinQC_Pro_DB`, key `clinqc_db_<email>`, guest if nobody is signed in), so both apps must run in the same browser.

## How ClinQC data becomes a status
For each analyte and control level, from the latest run: **rejected** if it broke a Westgard rule (1-3s, 2-2s, R-4s, 4-1s, 10x); **warning** if it raised only a ClinQC trend/AI alert (EWMA, isolation forest, one-class SVM); **in control** if it raised no alert; **no data** if there are no runs or no target mean and SD.

## Which analytes connect
ClinQC Pro is a clinical **biochemistry** QC tool; this app is haematology. They share only: urea, creatinine, iron, calcium, uric acid, total bilirubin, ALP and LDH. Other ClinQC analytes (ALT, glucose, sodium, ...) are shown on the ClinQC link page as "not mapped" and raise no warning on results. Haematology analytes (Hb, WBC, platelets) have no ClinQC counterpart, so QC for them still has to be entered on the QC page here. ClinQC holds simulated/training data, so this link is for teaching and research.

## Message format (version 1)
Request from Blood Test Insight: `{source:"bti", type:"clinqc:status", id, version:1}`.
Reply: `{source:"clinqc-bridge", type:"clinqc:status", id, version:1, generated:ISO time, analytes:[...]}`.
Each analyte: `name` (required), `code`, `instrument`, `level`, `lot`, `reagentLot`, `calibration{date,status}`, `status` (`in_control` | `warning` | `rejected` | `no_data`), `rules[]`, `lastRun`, `mean`, `sd`, `points[{ts,value}]`.

## Safety and security
- Only the configured ClinQC address is trusted. Replies from another origin or window are ignored. The bridge only answers listed origins.
- Replies are validated: wrong version, missing time, unknown status or oversize data are rejected or dropped (limits: 200 analytes, 2,000 points each). Text is escaped before display.
- Offline mode blocks the link. Read-only: the bridge accepts no commands.
- Analytes are matched to result fields by exact name or code, or by your own mapping. An unmapped analyte raises no warning, so check the mapping table on the ClinQC link page.
- A cached status goes stale. The warning on results says how old it is.

## What this is not
It is not a replacement for ClinQC or for your laboratory's QC procedures. It was tested against the real ClinQC Pro page with synthetic data only, and the Westgard re-check uses this app's rule settings. Do not use it for patient care.

## Haematology (added 7 Dec 2026)

ClinQC Pro now carries 16 full blood count presets (WBC, RBC, HGB, HCT, MCV, MCH, MCHC, RDW, PLT, MPV, NEUT%, LYMPH%, MONO%, EOS%, BASO%, RETIC%). BTI maps them by abbreviation (HGB to Hb, the percent differentials to their percent fields, the rest by identical id), so haematology QC now reaches the results page, not only the eight chemistry analytes listed above. Notes: the preset control means and SDs are illustrative; replace them with the assigned values of your control lot. TEa limits were written from recalled CLIA limits: verify them. Only QC status travels through the link, so units that differ between the two apps (for example HCT in % in ClinQC, L/L in BTI) do not matter.
