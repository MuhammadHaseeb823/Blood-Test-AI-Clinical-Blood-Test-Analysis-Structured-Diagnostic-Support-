# EXP-06 result: lineage-aware (hierarchical) loss (exploratory, Acevedo only)

Run on Kaggle 16 to 17 Dec 2026 following `EXP06_PLAN.md` (rule and lineage groups fixed before any run). v0.5.0 recipe plus `--hier-lambda 0.5`, same training list (SHA-256 `b98910b1...eb7713`, confirmed in the configs), seeds 42, 1 and 2. Scores: `external_results/exp06/`. The three model files are kept in `experiments/exp06/` for reproducibility, not in the app (SHA-256 `3ea68bb0...` seed 42, `d29b6290...` seed 1, `accb43f1...` seed 2, matching the scores).

## Outcome: THE RULE WAS MET. Weaker evidence than the numbers look: one seed drives much of the gain, and Acevedo is not a clean test.

| Acevedo | Seed 42 | Seed 1 | Seed 2 | Mean |
|---|---|---|---|---|
| Macro-sensitivity, v0.5.0 recipe (EXP-03) | 0.844 | 0.787 | 0.814 | 0.815 |
| Macro-sensitivity, with lineage loss | 0.820 | 0.820 | 0.880 | **0.840** |
| Raw accuracy, v0.5.0 recipe | 86.3% | 79.5% | 82.7% | 82.9% |
| Raw accuracy, with lineage loss | 85.1% | 83.8% | 88.0% | **85.6%** |
| Wrong answers kept at 0.70, v0.5.0 recipe | 786 | 1,363 | 806 | 985 |
| Wrong answers kept at 0.70, with lineage loss | 829 | 965 | 589 | **794** |

1. Mean macro-sensitivity above 0.8147 (0.840): met.
2. Higher than the same seed of the v0.5.0 recipe in at least 2 of 3 seeds: met (seeds 1 and 2; seed 42 was lower, -0.024).
3. Neutrophil harm check: mean neutrophil sensitivity 97.0% against 95.7%: met.

## How to read it
- The per-seed differences are -0.024, +0.033 and +0.066, so the mean gain (+0.025 macro-sensitivity, +2.8 points of accuracy) rests mostly on seed 2, which is also the highest score of any model so far (0.880). One more seed could change the picture.
- Per group (mean of three seeds, v0.5.0 to lineage loss): immature granulocytes 0.62 to 0.71, monocytes 0.70 to 0.77, basophils 0.95 to 0.965, neutrophils 0.957 to 0.970, lymphocytes unchanged, erythroblasts 0.548 to 0.536 (slightly lower).
- Internal test (8,565 cells): 91.5% / macro-F1 0.802 / ECE 0.028 (seed 42), 90.9% / 0.808 / 0.035 (seed 1), 91.7% / 0.819 / 0.028 (seed 2); no clear change against the v0.5.0 recipe (about 91 to 92%).
- **Same lesson as before:** the Acevedo gain of v0.5.0 over v0.4.0 held across seeds but did not carry to the clean Bodzas test. This result is also Acevedo-only, so it is a lead that needs a clean laboratory to confirm, not evidence that the lineage loss helps in general.

## Limits
Three seeds per recipe, one lineage grouping (a haematologist among the authors should review it), one weight (0.5, not tuned), Acevedo not clean and used for several comparisons (exploratory). Research only; the app is unchanged.
