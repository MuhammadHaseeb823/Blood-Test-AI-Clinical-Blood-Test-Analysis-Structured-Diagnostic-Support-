# EXP-05 result: out-of-distribution flag and conformal confidence under laboratory shift (v0.4.0, exploratory)

Run on Kaggle 16 Dec 2026 following `EXP05_PLAN.md` (rules fixed before any number was computed). No training.

## Outcome: rule 1 NOT met, rule 2 met (sanity), rule 3 NOT met.

**1. Can the model's confidence flag "this is not a white cell"? Not reliably.** Acevedo (in) against 3,000 red cell crops (out):

| Score | AUROC |
|---|---|
| Maximum probability | 0.772 |
| Negative entropy | 0.799 |
| Energy | 0.781 |

The rule needed at least 0.90. With the app's existing 0.70 referral threshold, 32.1% of white cells are referred, but only **65.5% of red cell crops**: about one red cell crop in three still gets a confident white cell label. The existing threshold is a confidence check for white cells, not a guard against images that are not white cells.

**2. Does the conformal promise survive a change of laboratory? Only in part.** The cutoff (90% target) was calibrated on half of Acevedo:

| Set | Coverage (target 0.90) | Top-1 accuracy |
|---|---|---|
| Acevedo, other half | 0.905 (sanity check, rule 2 met) | 82.2% |
| Bodzas | 0.915 | 82.9% |
| Park | **0.824** (below the 0.85 line) | 68.5% |

Rule 3 needed at least 0.85 on both Park and Bodzas, so it is **not met**: the promise held on Bodzas but not on Park, where the model is weaker (accuracy 68.5%, focus-sensitive). Typical answer sets contain about 1.4 to 1.5 classes.

## What it means
- Do not describe the confidence threshold as a way to catch images that are not white cells. An input check (is this a white cell image at all?) would need its own tested component.
- A confidence cutoff set on one laboratory can under-deliver on another: 90% became 82% on Park. Two laboratories is too few to say how often.

## Limits
Red cell crops are an easy kind of out-of-distribution image; subtler shifts are what rule 3 measures. Acevedo has no patient IDs (image-level calibration split). One model, three laboratories, and Acevedo and Park were used before. Research only; the app is unchanged.
