# EXP-07 result: self-supervised pre-training, then fine-tuning (exploratory, Acevedo only)

Run on Kaggle 17 Dec 2026 following `EXP07_PLAN.md` (rule fixed before any run). Pre-training: 30 epochs on the 50,820 training images only, no labels (backbone SHA-256 `f6d59a60...cc2b5`). Fine-tuning: v0.5.0 recipe, same training list (SHA-256 `b98910b1...eb7713`, confirmed in the configs), seeds 42, 1 and 2. Scores: `external_results/exp07/`. Model files kept in `experiments/exp07/` for reproducibility, not in the app (seed 2 SHA-256 `6dd2c426...b3a210d3b293` matches its score file).

## Outcome: THE RULE WAS NOT MET. Self-supervised pre-training did not help.

| Acevedo | Seed 42 | Seed 1 | Seed 2 | Mean |
|---|---|---|---|---|
| Macro-sensitivity, v0.5.0 recipe (EXP-03) | 0.844 | 0.787 | 0.814 | 0.815 |
| Macro-sensitivity, self-supervised start | 0.771 | 0.821 | 0.780 | **0.791** |
| Raw accuracy, v0.5.0 recipe | 86.3% | 79.5% | 82.7% | 82.9% |
| Raw accuracy, self-supervised start | 81.2% | 80.8% | 82.2% | 81.4% |
| Neutrophil sensitivity, self-supervised start | 0.907 | 0.892 | 0.961 | 0.920 |
| Wrong answers kept at 0.70, self-supervised start | 1,508 | 1,264 | 1,300 | 1,357 |

1. Mean macro-sensitivity above 0.8147 (0.791): **not met**.
2. Higher than the same seed of the v0.5.0 recipe in at least 2 of 3 seeds: **not met** (1 of 3; only seed 1 was higher).
3. Neutrophil harm check (mean not more than 5 points below 95.7%, i.e. at least 0.907): met (0.920), but it does not rescue the result.

## How to read it
- The mean is lower than the plain ImageNet start (-0.024 macro-sensitivity, -1.5 points accuracy), and wrong answers kept at 0.70 rose to a mean of 1,357 from 985. This is within the seed spread we measured in EXP-02 and EXP-03, so the honest statement is "no improvement shown", not "it hurts".
- Internal test (8,565 cells): 91.4% / 91.2%-92.1% across seeds, macro-F1 0.80 to 0.81, ECE 0.023 to 0.025 (the lowest calibration error of any recipe so far); no accuracy gain internally either.
- Per group (mean of three seeds): immature granulocytes 0.64 (v0.5.0 0.62), monocytes 0.66 (0.70), basophils 0.85 (0.95), neutrophils 0.92 (0.957), erythroblasts 0.66 (0.548).
- Pre-training was 30 epochs with the loss still falling slowly at the end; the plan fixed 30 and it was not extended, so a longer or larger pre-training is untested.

## Limits
Three seeds, one pre-training setting (96 px, 30 epochs, own training images only), Acevedo not clean and used for several comparisons (exploratory). Research only; the app is unchanged.
