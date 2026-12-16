# EXP-04 result: ensemble of the three v0.5.0 seeds (exploratory, Acevedo only)

Run on Kaggle 16 Dec 2026 following `EXP04_PLAN.md`. Averaging the probabilities of the three v0.5.0 models (seeds 42, 1, 2) on Acevedo (14,744 images), threshold 0.70.

## Outcome: THE RULE WAS MET. The ensemble is better than the average single seed, but not better than the best single seed.

| Acevedo | Seed 42 | Seed 1 | Seed 2 | Mean of members | Ensemble |
|---|---|---|---|---|---|
| Macro-sensitivity | 0.844 | 0.787 | 0.814 | 0.815 | **0.834** |
| Raw accuracy | 86.3% | 79.5% | 82.7% | 82.9% | 84.7% |
| Wrong answers kept at 0.70 | 786 | 1,363 | 806 | 985 | **614** |
| Kept share / kept accuracy | 81.2% / 93.4% | 71.1% / 87.0% | 66.9% / 91.8% | | 67.9% / 93.9% |

1. Macro-sensitivity above the members' mean (0.834 against 0.815): met.
2. Wrong-but-kept not above the members' mean (614 against 985): met.
- Against the best member (seed 42, 0.844) the ensemble is 0.010 lower, but seed 42 cannot be picked in advance, and the ensemble removes the weak draws (seed 1 at 0.787). Fewest wrong-but-kept answers of any model (614).
- Per group: lymphocytes 0.954 (best of all), neutrophils 0.972 (best), basophils 0.966 (best); erythroblasts 0.565 and immature granulocytes 0.658 sit between the members.

## Limits
Acevedo is not a clean test and has been used for several comparisons: this is an exploratory look. The members differ only by seed, so the ensemble cannot fix a shift between laboratories (the clean Bodzas test showed that is the main problem). Three members, one dataset. Research only. The app is unchanged.
