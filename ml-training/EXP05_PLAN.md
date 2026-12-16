# EXP-05 plan: out-of-distribution flag and conformal confidence under laboratory shift (v0.4.0, no training)

Fixed on 16 December 2026, before any of these numbers was computed. Research only; not clinically validated. Exploratory: it uses sets that earlier experiments have already used.

## Question
1. **Out-of-distribution (OOD).** Can the model's own confidence tell that an image is not a white cell at all? Test: white cells (Acevedo) against red cell crops (the `rbc_pack` of the red cell experiments), which the white cell model has never been trained on and should not be trusted with.
2. **Conformal confidence.** A split-conformal rule promises that the right answer is among the accepted ones for about 90% of cells, IF the calibration images come from the same distribution as the new ones. Does that promise survive a change of laboratory?

## Model and data
- **Model:** v0.4.0 (`models/ku_wbc_classifier_v0.4.0/model.onnx`), the app default. It was never trained on Acevedo, Park or Bodzas, so all three are outside data for it. No training is done.
- **Acevedo** (14,744 images) is the in-distribution set and the calibration set.
- **Red cell crops** (`rbc_pack`): 3,000 crops drawn with seed 0 from `manifest_rbc_all.csv`, used only as the OOD set.
- **Park** (plane z = 4, up to 1,000 cells per class, seed 0, as `exp02_eval.py`) and **Bodzas** (the saved probabilities in `external_results/bodzas_probabilities.npz`) are the other laboratories.

## Scores
- OOD: maximum probability (MSP), negative entropy and energy (log-sum-exp of the 13 outputs); each scored by AUROC for Acevedo (in) against red cell crops (out). Also the share of each set that the app's existing 0.70 referral threshold would refer.
- Conformal: the "true mass" of an image is the probability the model gives to the classes accepted as correct for it (the same accepted classes the earlier tests use). The score is 1 minus the true mass. Acevedo is split at random in two halves (seed 0, image level); the cutoff q is the 90% conformal quantile of the calibration half; an image is covered when its score is at most q. Coverage is then measured on the other Acevedo half, on Park and on Bodzas. Also reported: the mean number of classes whose probability is at least 1 - q (a descriptive set size).

## Rules (fixed now)
1. **OOD flag usable:** MSP AUROC (Acevedo against red cell crops) is at least 0.90. Otherwise "not reliable".
2. **Conformal sanity:** coverage on the Acevedo test half lies in 0.88 to 0.92. If not, the code is wrong and nothing else is read.
3. **Conformal holds under laboratory shift:** coverage is at least 0.85 on Park AND on Bodzas. Otherwise "does not hold under laboratory shift".

## Limits
Red cell crops are an easy OOD case; subtle OOD (another stain, other scanner) is the shift measured by rule 3, not by rule 1. Acevedo has no patient IDs, so the calibration split is image-level. One model, three laboratories. No clinical claim; the app is unchanged.
