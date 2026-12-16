# EXP-04 plan: does averaging the three v0.5.0 seeds beat a single model?

Fixed on 16 December 2026, before the ensemble was scored. Research only; not clinically validated.

## Question
EXP-03 showed that the same v0.5.0 recipe gives different models from different seeds (Acevedo macro-sensitivity 0.844, 0.787, 0.814). Does averaging their predicted probabilities give a better and steadier model than any one of them?

## What is run
- **Members:** the three v0.5.0 models of EXP-03: seed 42 (released, `models/ku_wbc_classifier_v0.5.0/model.onnx`), seed 1 and seed 2 (`experiments/exp03/`). Nothing is trained.
- **Ensemble:** the plain average of the three models' 13-class probabilities for each image; the answer is the highest averaged probability. No weights, no tuning.
- **Scoring:** Acevedo only (14,744 images, the groups and raw 13-class scoring of `exp02_eval.py`), at the fixed referral threshold 0.70 applied to the averaged probability. Park is v0.5.0 training data and is not used. CPU only.

## Rule (fixed now)
The ensemble is called **better than a single seed** only if both hold:
1. its Acevedo macro-sensitivity is higher than the mean of its three members (0.8147);
2. its number of wrong answers kept at threshold 0.70 is not higher than the mean of its members (985: 786, 1,363 and 806).

Otherwise: **not shown better than a single seed**.

## Reported with no pass bar
Comparison with the best member (seed 42, 0.8438), raw accuracy, per-group sensitivity, kept share and kept accuracy at 0.70, the spread between members.

## Limits
Acevedo is not a clean test and has now been used for several comparisons, so this is an exploratory look and is listed as such. Members differ only by seed, so the ensemble cannot help with a shift between laboratories, which the clean Bodzas test showed is the main problem. Research only.
