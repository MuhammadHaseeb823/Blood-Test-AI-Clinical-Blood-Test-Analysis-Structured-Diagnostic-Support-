# EXP-02 plan: do the EXP-01 result and its baseline hold up across training seeds?

Fixed on 15 December 2026, after the EXP-01 result (`EXP01_RESULT.md`) and before any seed-1 or seed-2 model was trained. Research only; not clinically validated.

## Question
EXP-01 (robust augmentation) beat the v0.4.0 baseline on Acevedo with one seed. One seed cannot tell a real effect from luck in initialisation and image order. Does the difference survive three seeds, and does it also appear on Park?

## What is run
- **Baseline arm:** the v0.4.0 recipe (KU-Optofil + MLL23, manifest SHA-256 `89f6eb78...1520`, strong augmentation, class-weighted loss, up to 12 epochs, early stopping, threshold 0.70).
- **Robust arm:** the same, plus `--robust-aug` (settings fixed in `EXP01_PLAN.md`, not changed).
- **Seeds:** 42 (already trained: baseline = the released v0.4.0, robust = EXP-01), plus new seeds **1 and 2** for both arms. Four new models in all, about 70 minutes each on a Kaggle GPU. The train, validation and test split is the same patient-level split for every model; only the seed changes.
- All six models are scored by one script (`exp02_eval.py`) on the same two outside sets, with the same groups and sampling as the earlier tests:
  - **Acevedo** (14,744 images, 7 groups, raw 13-class scoring);
  - **Park** (plane z = 4, up to 1,000 cells per scored class, sampling seed 0, intervals by resampling slides).

## Rule (fixed now)
Pair the arms by seed. The robust arm is **adopted as the better recipe** only if all hold:
1. Mean macro-sensitivity over the three seeds is higher for robust than for baseline **on Acevedo and on Park**;
2. robust beats baseline on macro-sensitivity in at least 2 of the 3 seeds on each set;
3. harm check: mean sensitivity for neutrophils (Acevedo "neutrophil", Park "segmented_neutrophil") is not more than 5 percentage points lower for robust than for baseline.

Otherwise the result is reported as **not shown to hold** (EXP-01 stays a single-seed lead). No setting is changed after the results are seen. If the rule is met, the recipe becomes a candidate for a v0.6.0 trained on a larger plan, not an app change.

## Reported with no pass bar
Per-group sensitivity, accuracy, referral at 0.70 (kept share, accuracy, wrong answers kept), internal test metrics for every model, the spread across seeds.

## Limits
- **No unused cleared white cell set is left.** Acevedo, Park and Bodzas have all been used before (Acevedo and Park to judge or design earlier versions, Bodzas twice). Every result here is provisional. Bodzas is not used because it needs a 46 GB download on a computer.
- Three seeds give a rough spread, not a confidence interval. Acevedo intervals would be image-level and too narrow, so seeds are the main evidence.
- One architecture, one training source pair, one augmentation strength. No ablation of the four effects, so the plan cannot say which one matters.
- Park cell mix is set by the sampling cap, not by prevalence.

## How to run
`python run_exp02_kaggle.py --seeds 1 2` on Kaggle (GPU and Internet on; Acevedo and Park attached). Or one seed per session: `--seeds 1`, then `--seeds 2`. Re-running skips finished models.
