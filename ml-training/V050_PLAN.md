# White cell model v0.5.0 plan (fixed 9 Dec 2026, before training)

**Why.** v0.4.0 beat v0.3.0 on two outside sets (Acevedo 82.1% vs 73.0%; Park 68.5% vs 40.6%) but is weak on band neutrophils (32.9%), basophils (45.7%), giant platelets (41.9%), myelocytes/metamyelocytes, over-calls blast (6.7% of normal cells on Park) and is focus-sensitive (Park accuracy 31% / 68% / 51% at planes 0 / 4 / 9). v0.5.0 tests whether a third training source fixes this.

**Training data.** KU-Optofil + MLL23 exactly as v0.4.0 (same caps and split), PLUS Park multi-focus (CC0, IRB S2019-2564-0004):
- 12 mapped Park classes (same name rules as `external_park_onnx.py`; promyelocyte, abnormal lymphocyte, immature WBC, smudge, broken, artifact, unknown are not used).
- Up to 1,500 cells per class (seed 0; smaller classes use all cells); for every chosen cell TWO focal planes drawn at random from planes 1 to 8 (seed 0), so the model sees blurred and sharp versions of the same cell.
- Split BY SLIDE (80/10/10 of slides, seed 0), so no slide is in two splits. Both planes of a cell stay together. Park lymphocytes keep the label "lymphocyte" (not "reactive").
**Recipe.** Identical to v0.4.0 (EfficientNet-B0, strong augmentation, class-weighted loss, seed 42, up to 12 epochs, early stopping on validation loss, patience 4). One run, no tuning. Referral threshold fixed at 0.70.

**What is NOT used for training:** Acevedo, Bodzas. Park is now training data, so it is no longer an outside test for v0.5.0.

**Honesty about test sets.** Acevedo and Park results influenced this design, so they cannot be a clean test for v0.5.0. Acevedo is still run (same scoring, never trained on) for comparison, but the **primary outside test is Bodzas (CC0)**, never opened. Its own plan (class mapping, sampling, rule) will be written, committed and pushed BEFORE any Bodzas image is opened, after a discovery step shows its layout.

**Primary success rule (Bodzas, to be confirmed in the Bodzas plan):** v0.5.0 macro-sensitivity above v0.4.0 on the same cells, exact McNemar p < 0.05, and the 95% interval of the difference (resampling patients or slides where IDs exist) excludes 0. Otherwise: "not shown to be better", and v0.4.0 stays the recommended research model.
**Secondary (reported, no pass bar):** Acevedo raw 13-class accuracy vs v0.4.0 (82.05%); per-class sensitivities; normal cells called blast; referral; internal test metrics (optimistic).

**Limits.** No clinical validation; one source per outside test; image-level intervals where patient IDs are absent. Research only.

## Run log (9 Dec 2026)
- **Run 1** (same plan and settings): trained all 12 epochs; internal test 91.6% (n 8,565), macro-F1 0.804, ECE 0.029; manifest sha256 b98910b1...eb7713. The Kaggle session ended before the files were saved, so the model file and the Acevedo test were lost. No outside test was ever run on this model, so nothing was selected on test results.
- **Run 2** = the same plan, settings and seed, run again because the files of run 1 were lost. Only run 2 is reported and shipped; run 1's internal figures are mentioned here for transparency. If run 2 differs from run 1, that is ordinary GPU run-to-run variation, not tuning.
