# EXP-03 result: does the v0.5.0 gain on Acevedo hold across seeds?

Run on Kaggle 16 Dec 2026, following `EXP03_PLAN.md` (written before seeds 1 and 2 of v0.5.0 were trained). Same v0.5.0 training list (manifest SHA-256 `b98910b1...eb7713`, confirmed in the run log), recipe unchanged, only the seed differs. Seed 42 is the released v0.5.0 model (re-scored here with `exp02_eval.py`); seeds 1 and 2 are new. Scores: `external_results/exp03/`. The two new model files are kept in `experiments/exp03/` for reproducibility and are not in the app (SHA-256 `ed3130bb...b6f0` for seed 1, `952574be...59e1` for seed 2, matching the scores).

## Outcome: THE RULE WAS MET. The Acevedo gain holds across seeds, but it is smaller than the single run suggested, and it is not a clean test.

| Acevedo | Seed 42 | Seed 1 | Seed 2 | Mean |
|---|---|---|---|---|
| Macro-sensitivity, v0.4.0 recipe | 0.795 | 0.745 | 0.830 | 0.790 |
| Macro-sensitivity, v0.5.0 recipe | 0.844 | 0.787 | 0.814 | 0.815 |
| Raw accuracy, v0.4.0 recipe | 82.1% | 75.4% | 83.9% | 80.4% |
| Raw accuracy, v0.5.0 recipe | 86.3% | 79.5% | 82.7% | 82.9% |

1. Mean macro-sensitivity higher for v0.5.0 (0.815 against 0.790): **met**.
2. v0.5.0 higher in at least 2 of 3 seeds: **met** (seeds 42 and 1; seed 2 favoured v0.4.0, 0.814 against 0.830).
3. Neutrophil harm check: mean Acevedo neutrophil sensitivity 95.7% against 95.6%: **met**.

## How to read it
- The single-run gap was +4.3 points of accuracy. Averaged over three seeds it is **+2.4 points** (macro-sensitivity +0.025), and in one of three seeds v0.4.0 was ahead. The earlier figure was partly seed luck.
- Per group (mean of three seeds, v0.4.0 to v0.5.0): erythroblasts 0.39 to 0.55, immature granulocytes 0.55 to 0.62, lymphocytes 0.90 to 0.93, basophils 0.96 to 0.95, monocytes **0.77 to 0.70 (lower)**, neutrophils unchanged.
- Internal test (8,565 cells): seed 1 90.8%, macro-F1 0.805, ECE 0.034; seed 2 91.7%, macro-F1 0.808, ECE 0.027. The first v0.5.0 run was 91.6%, macro-F1 0.804, ECE 0.029.
- **The clean Bodzas result stands unchanged:** v0.4.0 was better than v0.5.0 on Bodzas (82.9% against 78.6%). EXP-03 does not overturn it, and Park cannot be used (it is v0.5.0 training data). Taken together: v0.5.0 does a little better than v0.4.0 on Acevedo across seeds, and did worse on a clean dataset from another laboratory, so the Acevedo gain did not carry over. The Bodzas comparison itself still rests on one run of each model.

## Limits
Three seeds per recipe give a rough spread, not a confidence interval. Acevedo is not a clean test (it influenced the v0.5.0 design), and image-level intervals would be too narrow. The recipes differ in training data, so seeds are paired by number only. Provisional; research only.
