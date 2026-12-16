# EXP-02 result: robust augmentation over three seeds

Run on Kaggle 16 Dec 2026, following `EXP02_PLAN.md` (written before seeds 1 and 2 were trained). Same training list as EXP-01 (SHA-256 `89f6eb78…1520`), same patient-level split, EfficientNet-B0, 12 epochs with early stopping. Scores come from `exp02_eval.py`; per-model files are in `external_results/exp02/`. Seed 42 is the released v0.4.0 (baseline) and the EXP-01 model (robust); seeds 1 and 2 were trained in this run.

## Outcome: NOT SHOWN TO HOLD. The pre-written rule failed on all three tests.

| Macro-sensitivity | Seed 42 | Seed 1 | Seed 2 | Mean | Robust wins |
|---|---|---|---|---|---|
| Acevedo, baseline | 0.795 | 0.745 | 0.830 | 0.790 | |
| Acevedo, robust | 0.851 | 0.743 | 0.790 | 0.794 | 1 of 3 |
| Park, baseline | 0.653 | 0.638 | 0.625 | 0.639 | |
| Park, robust | 0.675 | 0.658 | 0.573 | 0.635 | 2 of 3 |

1. Mean higher for robust on both sets: **failed**. Acevedo +0.004 (negligible), Park -0.004.
2. Robust wins at least 2 of 3 seeds on each set: **failed** on Acevedo (1 of 3); met on Park (2 of 3).
3. Neutrophil harm check (not more than 5 points lower): **failed** on Acevedo (mean 95.6% baseline, 87.8% robust, -7.8 points); met on Park (80.1% against 79.2%, -0.9 points).

## What this changes
- The EXP-01 result (robust better on Acevedo) was a single draw. It is within the spread that the same recipe gives by seed alone, so it is **not evidence that robust augmentation helps**. EXP-01 stays a lead that did not replicate.
- **Seed alone moves the outside score a lot.** With identical data and recipe, baseline Acevedo accuracy was 82.1%, 75.4% and 83.9%, and macro-sensitivity 0.745 to 0.830. The internal test hid this: all six models sit at 91.4% to 92.6% there. The released v0.4.0 (seed 42) is therefore one draw from a wide range, and single-run comparisons between model versions on one outside set (including v0.4.0 against v0.5.0) should be read with that spread in mind.
- Nothing in the app changes. No model from this run is added.

## Internal test (same 7,219 cells), seeds 1 and 2
Baseline: 92.0% / macro F1 0.787 / ECE 0.024 (seed 1), 92.0% / 0.794 / 0.018 (seed 2). Robust: 91.4% / 0.789 / 0.024 (seed 1), 91.6% / 0.780 / 0.012 (seed 2; early stop at epoch 7).

## Limits
- Three seeds per arm is a small number; it is enough to show the effect is not stable, not to estimate it precisely.
- Acevedo and Park were used before (EXP-01, v0.4.0, v0.5.0), so no result here is a clean first test. No new cleared white cell set remains.
- Park intervals are slide-resampled for each model; the seed-to-seed spread is larger than most of them, so per-model intervals understate the uncertainty of a recipe.
- Published scores were copied from the run log (the Kaggle output folder was not downloaded); they are the values the script printed.
