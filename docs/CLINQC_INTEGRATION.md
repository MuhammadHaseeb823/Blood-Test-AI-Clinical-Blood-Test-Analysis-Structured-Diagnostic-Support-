# ClinQC Pro link (two-way background integration)

ClinQC Pro stays the master QC record. Blood Test Insight **reads** its status and shows it next to results, and, only after the person confirms in a dialog, can **write two kinds of change** into it: add one QC result, or edit an existing analyte. It never deletes anything, never creates an analyte, and never decides that a result is safe to report.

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
- Offline mode blocks the link. The bridge accepts exactly three messages (below) and nothing else; it ignores any other message.
- Analytes are matched to result fields by exact name or code, or by your own mapping. An unmapped analyte raises no warning, so check the mapping table on the ClinQC link page.
- A cached status goes stale. The warning on results says how old it is.

## What this is not
It is not a replacement for ClinQC or for your laboratory's QC procedures. It was tested against the real ClinQC Pro page with synthetic data only, and the Westgard re-check uses this app's rule settings. Do not use it for patient care.

## Haematology (added 7 Dec 2026)

ClinQC Pro now carries 16 full blood count presets (WBC, RBC, HGB, HCT, MCV, MCH, MCHC, RDW-SD, PLT, MPV, NEUT%, LYMPH%, MONO%, EOS%, BASO%, RETIC%). BTI maps them by abbreviation, so haematology QC reaches the results page as well as the eight chemistry analytes above.

What is sourced and what is not:

- **Allowable error (TEa):** only where CLIA sets one, taken from the 2024 CLIA acceptance limits (42 CFR 493.931, Federal Register 2022-14513, 11 Jul 2022, effective 11 Jul 2024): WBC 10%, RBC 4%, HGB 4%, HCT 4%, PLT 25%. The Westgard page summarising them was read on 7 Dec 2026. No CLIA limit exists for MCV, MCH, MCHC, RDW, MPV or reticulocytes, and the differential is judged in SD against peer groups, so those presets carry no TEa.
- **Reference intervals:** OHSU Heme Reference Ranges, adult, updated 6/5/2018 (https://www.ohsu.edu/sites/default/files/2019-07/cbcrefrange.pdf), one laboratory's ranges, widened to cover both sexes. Use your own laboratory's intervals. RDW is the SD version because that is the one the source lists.
- **Control levels (mean, SD) are placeholders and come from no publication.** Control targets are assigned per lot by the control manufacturer; enter the values from your lot's insert and your own SD before using a preset.

## Two-way link

BTI opens ClinQC from the ClinQC link page ("Open ClinQC Pro"); ClinQC opens BTI from its sidebar ("Blood Test Insight"). Both are plain links that open in a new tab. Data flows one way only: ClinQC answers read-only status questions from BTI; nothing is sent from BTI to ClinQC.

## Protocol v1 additions (writes)

Both go through the same hidden frame, the same origin and window checks, and need the role that may change settings. The reply is `{source:"clinqc-bridge", type:"clinqc:result", id, version:1, request, ok, error, detail}`.

| Message | Fields | What ClinQC does |
|---|---|---|
| `clinqc:addRun` | `code` or `name`, `level`, `value` (number), `date` (ISO, optional) | Finds exactly one analyte, requires that level to have a target mean and SD above zero, scores the result with ClinQC's own pipeline (z-score, EWMA, isolation forest, one-class SVM, Westgard), stores the alerts, saves, and tags the run "Blood Test Insight". Reply `detail`: `z`, `rules`, `alerts`. |
| `clinqc:setAnalyte` | `code` or `name`; any of `refLo`, `refHi`, `tea` (0 to 100), `lot` (60 characters), `levels{<level>:{mean,sd}}` | Validates every number (lower limit below upper, mean and SD above zero), changes only those fields, appends a short "Edited from Blood Test Insight" line to the analyte's notes, saves. Reply `detail.changed`. |

Status messages now also carry `unit`, `refLo`, `refHi` and `tea` for each analyte.

Safety: ClinQC reloads its saved data just before a write, saves with its own `saveDB()`, and tells other open ClinQC tabs (BroadcastChannel) to reload so a stale tab cannot overwrite the change. If ClinQC is not signed in in that browser the write is refused with a clear message. Values are bounded (result within +-1,000,000). A QC result sent here is a real record in ClinQC: enter only results you would enter there.

## Reference intervals both ways

The ClinQC link page compares ClinQC's interval with this app's for the selected analyte. "Use ClinQC's interval in this app" writes it into this app's own range overrides (Settings can still edit it); "Send this app's interval to ClinQC" edits ClinQC. Copying is offered only when the units are the same and this app's interval does not depend on sex; otherwise the page says why and you edit it by hand in either app. Use your own laboratory's intervals: the OHSU values in the ClinQC presets are only a cited starting point.


## Audit note (10 Dec 2026)
- Found and fixed: the bridge looked for QC data under `clinqc_db_guest@clinqc.pro`, but this ClinQC build signs in a default user with no email and saves under `clinqc_db_undefined`, so `clinqc:status` returned no analytes on a real site. The bridge now tries the signed-in email, then `clinqc_db_undefined`, then the guest key, and uses the first that holds analytes. The app's own storage is unchanged.
- End-to-end test under the real site addresses (`tests/e2e_bridge_playwright.js`, needs Playwright): status read, add one result, edit reference interval / TEa / SD / lot, live update in a second open ClinQC tab, read back, bad requests rejected, a foreign origin refused. 13 of 13 checks pass.
