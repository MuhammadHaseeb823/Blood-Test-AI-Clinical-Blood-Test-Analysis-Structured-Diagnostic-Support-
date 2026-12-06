# Formula, rule and reference-interval audit

Register: `CLINICAL_RULE_EVIDENCE_REGISTER.csv` (regenerate with `node tools/make-docs-register.js`). It lists 21 formulas, 1 reference set (182 age/sex band entries) and 29 supplied rules. **Every item is UNREVIEWED**: no clinician has reviewed it. Reviewer and date columns are empty on purpose.

## Arithmetic check (done 2026-12-06)
Each formula was re-derived by hand and compared with the code's expression and a worked example.

| Formula | Result |
|---|---|
| Calculated MCV = Hct% x 10 / RBC; MCH = Hb x 10 / RBC; MCHC = Hb / Hct | Correct (example Hct 0.30, RBC 5.4: MCV 55.6 fL) |
| ANC, AEC, ALC, AMC, ABC = WBC x % / 100 | Correct |
| Mentzer = MCV / RBC; RDWI = MCV x RDW / RBC; Shine-Lal = MCV^2 x MCH / 100; Green-King = MCV^2 x RDW / (Hb x 100) | Correct as published definitions |
| TSAT = iron / TIBC x 100 | Correct |
| Corrected calcium (Payne) = Ca + 0.02 x (40 - albumin g/L) | Correct |
| eGFR CKD-EPI 2021 (creatinine) | Constants match the published equation (kappa 0.7/0.9, alpha -0.241/-0.302, 1.200, 0.9938^age, x1.012 female). Adults only |
| Absolute reticulocytes = retic% x RBC x 10 | Correct |
| Corrected WBC = WBC x 100 / (100 + NRBC per 100 WBC) | Correct |

## Issues found
1. The formula id `rdwCheck` is misnamed: it computes Hct% / Hb (the "rule of three" check), not anything to do with RDW. Cosmetic; rename in a later release because saved profiles use the id.
2. Mentzer, RDWI, Shine-Lal and Green-King are screening heuristics with limited accuracy. The code labels them so. They should not be shown as diagnostic.
3. Supplied rules (29) have author-defined thresholds ("rule table supplied with the project") and no per-rule citation. A reviewer should decide a source or remove each.
4. The internal reference set is illustrative and is labelled `validated=false`. It must be replaced by laboratory-verified intervals before any use beyond teaching.

## What this audit is not
It checks arithmetic and wording against the definitions the code cites. It does not judge clinical appropriateness, thresholds or population fit. That needs the expert review in `EXPERT_REVIEW_PACK.md`.
