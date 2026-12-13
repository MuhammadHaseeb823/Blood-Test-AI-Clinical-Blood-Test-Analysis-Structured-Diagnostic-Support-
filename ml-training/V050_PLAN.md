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

## Amendment (11 Dec 2026, written before any v0.5.0 outside result existed)
Figshare now blocks scripted downloads (HTTP 202 empty challenge page / 403; shown by `figshare_check.py` on Kaggle), so the 46 GB Bodzas zip cannot be read from Kaggle and its plan could not be written. The primary-test sentence above therefore changes to: **Acevedo is the only outside test of v0.5.0**, with the same rule as v0.4.0 (macro-sensitivity above v0.4.0 on the same images, exact McNemar p < 0.05). It is NOT a clean test: Acevedo was used to judge v0.3.0 and v0.4.0 before v0.5.0 was designed. Park is training data, so it is not an outside test. Bodzas stays cleared and unused. The Park zip is supplied as an attached Kaggle dataset (downloaded in a browser).

## Result (12 Dec 2026, run 2; the owner ran the pipeline on Kaggle after the amendment)
- Model sha256 `bf176503c05195e14a57eac362bd95f0f6bdc5ce7e481f0a59a363f4f6ba9bbf`; manifest sha256 `b98910b1...eb7713` (same as run 1); 65,917 images (KU 31,483, MLL23 14,566, Park 19,868). Internal test 91.6% (n 8,565), macro-F1 0.804, ECE 0.029 (identical to run 1 to the digits recorded). Best validation loss at epoch 10 (0.2219).
- **Acevedo (14,744 images, raw 13-class): v0.5.0 86.3% [85.8-86.9] vs v0.4.0 82.1%; macro sensitivity 0.844 vs 0.795; only v0.5.0 right 1,078, only v0.4.0 right 446, exact McNemar p < 1e-6. Rule met.** Accuracy difference +4.3 points (approximate 95% interval +3.8 to +4.8 from the discordant pairs, image level). Re-run of the same test on 12 Dec 2026 (same model and images, only to save per-image predictions and add the interval; results identical): **macro-sensitivity difference +4.84 points, 95% interval +4.24 to +5.45** (paired bootstrap within groups, image level, no patient IDs so optimistic). The full rule (higher macro-sensitivity, McNemar p<0.05, interval excludes 0) is met on this one non-clean outside set.
- Erythroblast 61.4% (34.5%), immature granulocytes 75.1% (70.4%), neutrophil 96.3% (93.8%), lymphocyte 90.4% (88.2%); monocyte 73.2% (75.5%) and basophil 94.4% (94.7%) not improved. Referral 0.70 keeps 81.2% at 93.4%; 786 wrong answers still pass (v0.4.0: 67.9% at 90.1%, 988).
- Internal weak classes: band neutrophil sensitivity 0.55, reactive lymphocyte precision 0.21 (188 lymphocytes called reactive), metamyelocyte precision 0.48.
- **Update 13 Dec 2026:** the clean Bodzas test was later run and the rule was NOT met (see the Bodzas result section below). The statement that v0.5.0 is shown first as the newest model is no longer a recommendation.
- **Not known:** blast over-calling and focus sensitivity on Park (no outside Park test remains), any other microscope or laboratory. Because the single outside test is not clean and image-level, v0.5.0 is recorded as "rule met on Acevedo" and shown first in the app as the newest research model, not as validated.

## Bodzas plan (12 Dec 2026)
The Bodzas outside test of v0.5.0 is planned in `BODZAS_PLAN.md` (committed before any Bodzas image was opened) and run by `test_bodzas.py` on a local computer. This supersedes the 11 Dec amendment only if the test is actually run; the test was run on 13 Dec 2026 and the rule was NOT met (v0.5.0 78.6% vs v0.4.0 82.9%; macro-sensitivity -3.9 points). See the RESULT section of `BODZAS_PLAN.md`. v0.5.0 is not shown better than v0.4.0.


## Result of the clean outside test (13 Dec 2026)
The Bodzas test failed the success rule above: v0.5.0 macro-sensitivity 0.838 vs v0.4.0 0.877 (difference -0.039, interval -0.045 to -0.034, McNemar p < 1e-6). The Acevedo gain was not clean and did not replicate. v0.5.0 keeps one real advantage (0.11% vs 0.68% normal cells called blast). Details and files: `BODZAS_PLAN.md`, `external_results/bodzas_*`.
