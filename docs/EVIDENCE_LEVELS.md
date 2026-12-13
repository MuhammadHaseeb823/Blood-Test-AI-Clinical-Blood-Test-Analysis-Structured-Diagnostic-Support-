# Evidence levels

Four different questions are often mixed up. This file keeps them apart.

| Level | Question | What exists now | What is missing |
|---|---|---|---|
| 1. Software verification | Does the code do what it says? | 240 automated checks (99 core, 95 modules, 35 accounts, 11 middleware); seeded fuzz and adversarial ZIP tests; Playwright page tests; all synthetic data | Independent code review; testing on every browser |
| 2. Internal model testing | Does the model work on held-out data from the same source? | WBC v0.2.0 (92.1%), v0.3.0 (94.2%), v0.4.0 (92.6%, MLL23 part optimistic), v0.5.0 (91.6%), RBC v0.1.0 (97.9%) with patient/slide-level splits and ranges | Expert re-labelling; rare classes remain weak |
| 3. External testing | Does it work on another lab/scanner? | WBC v0.2.0 on Acevedo: 82.6% on 7 groups, erythroblasts found 36%. WBC v0.3.0 on the same images: 78.1% (worse; immature granulocytes 49.6% vs 82.9%). Second source MLL23 (12,311 cells, 13-class scoring): v0.3.0 41.3%, v0.2.0 37.2%, both failed. WBC v0.4.0 (plans fixed in advance): Acevedo raw 82.1% vs 73.0% for v0.3.0, Park 68.5% vs 40.6%. WBC v0.5.0: Acevedo raw 86.3% vs 82.1% for v0.4.0 (macro sensitivity +4.8 points, interval 4.2 to 5.5); not a clean test, Park is training data for v0.5.0. **Bodzas (clean, 13 Dec 2026, 16,027 images, plan fixed first): v0.5.0 78.6% vs v0.4.0 82.9%, macro-sensitivity 0.838 vs 0.877; the pre-registered rule was NOT met, so the Acevedo gain did not replicate.** RBC v0.1.0 on RedTell: **failed** (0% discocytes called Rounded). **Red cell v0.2.0 attempt (13 Dec 2026, plan fixed first): spherocyte and target cell did not transfer between the Tyas and Chula datasets (spherocyte 0 of 2,000 and 0 of 559 found); no model released.** | Another unseen outside set for v0.5.0; RBC test on stained slides from another lab; erythroblasts, monocytes, immature granulocytes, band neutrophils remain weak |
| 4. Clinical validation | Does it help or harm real patients? | None | Prospective or retrospective clinical study, expert reference standard, regulatory assessment |

Rules and formulas sit at level 1 only: the code was checked against the stated definitions (`FORMULA_AND_REFERENCE_AUDIT.md`), but no clinician has signed them off (`CLINICAL_RULE_EVIDENCE_REGISTER.csv`, all UNREVIEWED).
Reference intervals are illustrative defaults, not validated.
Nothing in this project is clinically validated.
