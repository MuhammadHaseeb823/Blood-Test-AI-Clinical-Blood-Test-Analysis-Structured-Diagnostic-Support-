# ClinQC Pro link (read-only background integration)

ClinQC Pro stays the master QC record. Blood Test Insight only **reads** a status message from it and shows it next to results. It never writes to ClinQC and never decides that a result is safe to report.

## How it works
Both are browser apps. Blood Test Insight opens ClinQC in a hidden frame and sends one message (`clinqc:status`). A small bridge file inside ClinQC answers with the current QC state. Blood Test Insight checks the answer, caches it, and uses it to:
- show a **QC failure / warning / no data** alert on any result for that analyte,
- warn when the status is **older than a limit** (default 24 h) or has never been read,
- draw ClinQC's control points as a Levey-Jennings chart and **recompute the Westgard rules** as a cross-check (it flags a disagreement),
- list lot, reagent lot and calibration records,
- optionally **ask for confirmation before saving a record** when QC has failed (the choice is written to the audit log).

## Setup (about 10 minutes, doable on a phone through GitHub)
1. In the ClinQC Pro repository, add the file `integrations/clinqc-bridge.js` from this repository (copy it as `clinqc-bridge.js`).
2. In ClinQC's `index.html`, add `<script src="clinqc-bridge.js"></script>` before `</body>`.
3. Edit `provider()` in that file so it returns ClinQC's current data (the shape is in the file's comment). I need ClinQC's data layout to write this for you: send the part of ClinQC that stores QC results.
4. Commit and wait for GitHub Pages to update.
5. In Blood Test Insight open **Laboratory, ClinQC link**, check the address, switch **Use ClinQC status on results** on, save, press **Read ClinQC now**.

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
It is not a replacement for ClinQC or for your laboratory's QC procedures, it has not been validated against ClinQC's real data, and the Westgard re-check uses this app's rule settings. Do not use it for patient care.
