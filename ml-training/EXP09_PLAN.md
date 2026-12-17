# EXP-09 plan: does the lineage-aware loss help on two outside laboratories?

**Status (17 December 2026): not being run.** The owner decided not to do this extra white cell training. No EXP-09 model was trained or scored; no result exists, and none is claimed. EXP-06 therefore stays recorded as a lead on Acevedo only. The plan and script are kept for anyone who wants to run it.

Fixed on 17 December 2026, before any model of this experiment was trained. Research only; not clinically validated.

## Question
EXP-06 found the lineage-aware loss helpful on Acevedo, but mostly through one seed, and Acevedo has been used for many comparisons. Here the idea is repeated on the **v0.4.0 training list, which contains no Park cells**, so Park is a second laboratory the models have never seen, next to Acevedo.

## What is run
- **Recipe:** the v0.4.0 recipe (KU-Optofil + MLL23, manifest SHA-256 `89f6eb78...1520`, checked by the script; EfficientNet-B0, strong augmentation, up to 12 epochs, early stopping) plus `--hier-lambda 0.5`, with the same lineage groups as EXP-06 (not changed, not tuned).
- **Seeds:** 42, 1, 2 (three new models, about 1.2 hours each on a Kaggle GPU).
- **Baseline (nothing retrained):** the three v0.4.0-recipe models already scored on both sets in EXP-02.
  - Acevedo macro-sensitivity 0.7953 / 0.7452 / 0.8296 (mean 0.7900); mean neutrophil 0.956.
  - Park macro-sensitivity 0.6531 / 0.6376 / 0.6253 (mean 0.6387); segmented neutrophil 0.838 / 0.794 / 0.772 (mean 0.801).
- **Scoring:** `exp02_eval.py` on Acevedo (14,744 images) and Park (z=4, up to 1,000 cells per class, seed 0), the same code as the baseline.

## Rule (fixed now)
The lineage loss is called **helpful on two laboratories** only if all hold:
1. mean macro-sensitivity over the three seeds above the baseline mean on **both** Acevedo (0.7900) and Park (0.6387);
2. higher than the baseline of the same seed in at least 2 of 3 seeds on **each** of Acevedo and Park;
3. harm checks: mean Acevedo neutrophil sensitivity at least 0.906 (not more than 5 points below 0.956) and mean Park segmented-neutrophil sensitivity at least 0.751 (not more than 5 points below 0.801).
If it passes on one laboratory only: **mixed, not shown helpful**. Otherwise: **not shown helpful**. Weight and groups are not tuned.

## Reported with no pass bar
Per-group sensitivity on both sets, raw accuracy, referral at 0.70, internal test metrics, seed spread, Park slide-resampled intervals.

## Limits
Three seeds; one grouping and one weight; Acevedo is still not clean (exploratory), though Park is clean for these models. v0.4.0-list models are the older recipe, so a pass would support the idea, not release a model. The clean Bodzas result is unaffected. A haematologist among the authors should review the groups.
