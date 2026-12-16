# EXP-01 result: robust augmentation (provisional, research only)

> **Update 16 Dec 2026:** EXP-02 repeated this over three seeds. The result did not hold (see `EXP02_RESULT.md`): treat the findings below as a single-seed lead, not evidence that robust augmentation helps.

Plan: `EXP01_PLAN.md` (fixed 14 Dec 2026, revised 15 Dec 2026 before the outside test was run; the first Kaggle attempt on 15 Dec stopped on a dropped download and produced no results). One run, one seed (42). Run on Kaggle 15 Dec 2026. The model is **not** added to the app.

Model file SHA-256: `85b7e6af7c481eca1b18d55302aefdf6d5139fee9d22239164954dcc9a9ddcb3`. Training list SHA-256 `89f6eb78...1520` is the same as v0.4.0, so the internal test set (7,219 cells) is identical.

## Rule (written before the outside test)
EXP-01 macro-sensitivity above 0.7954 **and** the lower end of its 95% interval for raw accuracy above 0.8205 (v0.4.0 on Acevedo).

## Outcome: rule met (provisional)
| Acevedo, 14,744 images | v0.4.0 | EXP-01 |
|---|---|---|
| Raw 13-class accuracy | 82.05% (81.43 to 82.66) | 84.98% (84.4 to 85.5) |
| Macro sensitivity (7 groups) | 0.7954 | 0.8506 |
| At threshold 0.70: kept / accuracy / wrong kept | 67.9% / 90.1% / 988 | 66.6% / 91.9% / 797 |

Per group (sensitivity):

| Group | n | v0.4.0 | EXP-01 |
|---|---|---|---|
| basophil | 1,218 | 94.7% | 91.1% |
| eosinophil | 3,117 | 99.7% | 99.9% |
| erythroblast | 1,551 | 34.5% | 71.1% |
| monocyte | 1,420 | 75.5% | 82.0% |
| lymphocyte | 1,214 | 88.2% | 95.1% |
| neutrophil | 3,329 | 93.8% | 83.9% |
| ig | 2,895 | 70.4% | 72.3% |

Internal test (same 7,219 cells): accuracy 92.4% against 92.6%, macro F1 0.782 against 0.794, ECE 0.021 against 0.018. The new model is slightly lower on its own source.

## How to read it
- Gains on Acevedo for erythroblasts, monocytes, lymphocytes and immature granulocytes; losses for neutrophils (93.8% to 83.9%) and basophils (94.7% to 91.1%). The neutrophil loss was not explained; the internal confusion matrix shows 99 of 3,439 segmented neutrophils called band neutrophils.
- Acevedo informed earlier design choices, its intervals are image-level (no patient identifiers) and too narrow, and this is one seed. So this is **a lead, not a result**: it is not a clean test.
- The sensible next test is a set not used before, then a repeat with other seeds. Bodzas has been used twice and is a weak test now.
- Not clinical, not for any use on patients, and not shipped in the app.
- The script's own "v0.3.0 comparison" and "outcome: better" lines compare with the old v0.3.0 model and are ignored.
