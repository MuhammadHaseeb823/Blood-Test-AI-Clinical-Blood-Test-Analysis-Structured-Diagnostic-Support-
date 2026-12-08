# Statistical analysis plan (model evaluation)

Status key: **[implemented]** exists in the repo; **[planned]** not yet.

1. **Unit of analysis.** Split by patient (or slide where slide = patient). Never by image. [implemented in `prepare_resplit.py`]
2. **Test set use.** Test set scored once, after the model and the referral threshold are fixed on validation data. [implemented as practice; recorded in model cards]
3. **Primary metrics.** Accuracy and macro-F1 (macro-F1 is primary when classes are imbalanced). Per-class precision, recall, F1. [implemented in `evaluate.py`]
4. **Uncertainty.** Patient-level cluster bootstrap (image-level intervals are too narrow). Wilson intervals for proportions. [implemented in `stats.js` and `evaluate.py`; Wilson per-class recall in `MODEL_EVALUATION.md`]
5. **Model comparison.** Paired bootstrap on the same test images with patient clusters; exact McNemar for paired correct/incorrect. [implemented in `stats.js`; the v0.2.0 vs v0.3.0 comparison is in the v0.3.0 card]. A per-image prediction file is needed to repeat it independently. [planned: store predictions with each card]
6. **Calibration.** Expected calibration error, Brier score, reliability diagram. [implemented in `stats.js`, `experiments.js`]
7. **Selective prediction.** Referral threshold chosen on validation to reach a stated accuracy among kept cells; report kept share, kept accuracy, and the number of errors that still pass. [implemented]
8. **External validation.** Write down the label mapping and the success criterion before running. One run. No tuning on the external set. Report failure. Example: RedTell test of the red cell model (plan fixed first, result: failed). [practice adopted]
9. **Multiple comparisons.** Per-class results are descriptive; state the number of classes examined. No claim of a difference from a single per-class interval that excludes another point estimate. [planned wording for papers]
10. **Missing data.** Report skipped items and why (RedTell: 322 cells referred to missing images, 2 masks too small). [practice adopted]
11. **Reader studies.** Cohen/Fleiss kappa with interpretation caveats; human-alone vs human-with-AI by McNemar; report automation bias (cases where AI was wrong and the reader followed it). [implemented in `readers.js`]
12. **Reporting guidelines.** TRIPOD+AI (prediction models), CLAIM 2024 (imaging AI), STARD-AI (diagnostic accuracy), DECIDE-AI (early clinical evaluation). Checklists to be completed per paper. [planned]
13. **What intervals do not cover.** Label error, dataset bias, other laboratories, other scanners, other populations.
