# EXP-01 plan: does stain, resolution, compression and focus augmentation help on other sources?

Fixed on 14 December 2026 and revised on 15 December 2026, before any training run. Run on 15 December 2026; the result is in `EXP01_RESULT.md` (rule met, provisional). Research only; not clinically validated.

## Question
White cell models score 91% to 94% on their own source and between 37% and 86% on other sources (docs/MODEL_EVALUATION.md). Does adding laboratory-style variation to the training images, and changing nothing else, raise accuracy on images from another source?

## What is compared
- **Baseline: v0.4.0**, already trained and tested. EfficientNet-B0, KU-Optofil plus MLL23 (manifest v0.4.0), strong augmentation, class-weighted loss, seed 42, up to 12 epochs, early stopping, referral threshold 0.70.
- **EXP-01 model:** the same data, split, recipe and seed. The only change is `--robust-aug` (`robust_aug.py`), applied to each training image before the existing strong augmentation:
  - stain jitter: per-channel optical-density scale of +/- 25% and shift of +/- 0.05, with probability 0.60;
  - resolution loss: shrink to 40% to 100% of the size and back, probability 0.35;
  - JPEG compression: quality 35 to 95, probability 0.35;
  - defocus: Gaussian blur sigma 0.5 to 3.0, probability 0.40.
  These ranges are fixed here and are not tuned. One run, one seed. Run with `python run_exp01_kaggle.py` on Kaggle; the result is an experiment and is **not added to the app**.

## Outside test (revised 15 December 2026, still before any training run)
The Bodzas test is dropped: it needs a 46 GB download and a computer, and it has already been used twice. The only outside test is **Acevedo, run on Kaggle by `run_exp01_kaggle.py`**. Acevedo shaped earlier design decisions, so every result here is **provisional**, not a clean test.

## Success rule (on Acevedo)
Compared with the recorded v0.4.0 Acevedo result (raw accuracy 0.8205, macro-sensitivity 0.7954, `external_results/acevedo_v040_results.json`):
- EXP-01 macro-sensitivity higher than 0.7954, and
- the lower end of the EXP-01 95% interval for raw accuracy above 0.8205.
(The script's "paired" and "outcome" lines compare with v0.3.0 and are ignored for this rule.)

## Also reported, no pass bar
Per-class sensitivity and precision, confusion matrix, expected calibration error, accuracy at the 0.70 referral threshold with the share kept, internal test accuracy (optimistic), accuracy by focal plane on Park.

## If the rule is not met
It is reported as not met. The augmentation would not be adopted, and the failure goes in the experiment log like the red cell result.

## Limits
One seed, one architecture, one training source pair. Augmentation can hide real morphology if too strong (a blurred nucleus), so a separate ablation of each effect would be needed before claiming which one matters. No clinical validation.
