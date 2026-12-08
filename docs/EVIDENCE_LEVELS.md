# Evidence levels

Four different questions are often mixed up. This file keeps them apart.

| Level | Question | What exists now | What is missing |
|---|---|---|---|
| 1. Software verification | Does the code do what it says? | 194 automated checks (99 core, 49 modules, 35 accounts, 11 middleware); seeded fuzz and adversarial ZIP tests; Playwright page tests; all synthetic data | Independent code review; testing on every browser |
| 2. Internal model testing | Does the model work on held-out data from the same source? | WBC v0.2.0 (92.1%), WBC v0.3.0 (94.2%), RBC v0.1.0 (97.9%) with patient/slide-level splits and ranges | Expert re-labelling; rare classes remain weak |
| 3. External testing | Does it work on another lab/scanner? | WBC v0.2.0 on Acevedo: 82.6% on 7 groups, erythroblasts found 36%. WBC v0.3.0 on the same images: 78.1% (worse; immature granulocytes 49.6% vs 82.9%). Second source MLL23 (12,311 cells, 13-class scoring): v0.3.0 41.3%, v0.2.0 37.2%, both failed. RBC v0.1.0 on RedTell: **failed** (0% discocytes called Rounded) | Second outside set for WBC; RBC test on stained slides from another lab |
| 4. Clinical validation | Does it help or harm real patients? | None | Prospective or retrospective clinical study, expert reference standard, regulatory assessment |

Rules and formulas sit at level 1 only: the code was checked against the stated definitions (`FORMULA_AND_REFERENCE_AUDIT.md`), but no clinician has signed them off (`CLINICAL_RULE_EVIDENCE_REGISTER.csv`, all UNREVIEWED).
Reference intervals are illustrative defaults, not validated.
Nothing in this project is clinically validated.
