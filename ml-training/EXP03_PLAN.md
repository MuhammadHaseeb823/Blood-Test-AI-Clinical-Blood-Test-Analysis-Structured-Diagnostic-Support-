# EXP-03 plan: does the v0.5.0 gain on Acevedo hold across training seeds?

Fixed on 16 December 2026, after the EXP-02 result (`EXP02_RESULT.md`) and before any new v0.5.0 seed was trained. Research only; not clinically validated.

## Question
v0.5.0 (v0.4.0's data plus Park multi-focus) scored 86.3% on Acevedo against 82.1% for v0.4.0, a gain of 4.3 points from one run of each. EXP-02 then showed that the same recipe moves by up to 8 points on Acevedo between seeds. Is the v0.5.0 gain larger than that seed-to-seed spread, or could it be seed luck?

## What is run
- **v0.4.0 recipe (baseline):** already done in EXP-02, seeds 42 (the released v0.4.0), 1 and 2. Acevedo macro-sensitivity 0.7953, 0.7452, 0.8296 (mean 0.7900); mean neutrophil sensitivity 95.6%. These saved scores are used as they are; nothing is re-trained.
- **v0.5.0 recipe:** exactly `V050_PLAN.md` (KU-Optofil + MLL23 + Park cells split by slide, manifest SHA-256 `b98910b1...eb7713`, strong augmentation, class-weighted loss, up to 12 epochs, early stopping, threshold 0.70). Seed 42 is the released v0.5.0 model (re-scored here with `exp02_eval.py`); seeds **1 and 2** are trained now. Two new models, each about 1.5 hours on a Kaggle GPU.
- All three v0.5.0 models are scored on **Acevedo only** with `exp02_eval.py` (14,744 images, 7 groups, raw 13-class scoring), the same code that scored the v0.4.0 seeds.

## Rule (fixed now)
Pair the recipes by seed. The Acevedo gain is called **holding across seeds** only if all hold:
1. mean macro-sensitivity over the three v0.5.0 seeds is higher than 0.7900;
2. v0.5.0 is higher than v0.4.0 on macro-sensitivity in at least 2 of the 3 seeds (42, 1, 2);
3. harm check: mean Acevedo neutrophil sensitivity for v0.5.0 is not more than 5 percentage points below 95.6%.

Otherwise the result is reported as **not shown to hold across seeds**. No setting is changed after the results are seen.

## What either result can and cannot say
- Park is training data for v0.5.0, so it is not an outside test for it. No Park score is used.
- Acevedo is not a clean test (it influenced the v0.5.0 design), so this is a check on seed luck, not a new validation.
- **The clean Bodzas result stands as pre-registered either way:** v0.4.0 was better than v0.5.0 on Bodzas (82.9% against 78.6%). This experiment cannot overturn it. It can only say whether the earlier Acevedo advantage was larger than seed spread. The Bodzas comparison itself still rests on one run of each model.

## Reported with no pass bar
Per-group sensitivity, accuracy, referral at 0.70 (kept share, accuracy, wrong answers kept), internal test metrics for each new seed, the spread across seeds.

## Limits
Three seeds per recipe give a rough spread, not a confidence interval. One outside set, not clean. The two recipes differ in training data (Park), so seeds are paired by number only.
