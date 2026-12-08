# White cell model v0.4.0: multi-source training plan (fixed 8 Dec 2026, before any training)

**Why.** v0.2.0 and v0.3.0 learned one scanner (KU-Optofil) and both failed on outside images (Acevedo raw 13-class accuracy 73.0% / 77.3%; MLL23 failed too). v0.4.0 tests whether training on two sources helps.

**Training data.** KU-Optofil PBC (CC BY 4.0, patient-level split kept) plus MLL23 (CC BY 4.0, LMU ethics 25-0744), up to 2,000 images per mapped class (seed 0).
MLL23 classes used: basophil, eosinophil, lymphocyte, lymphocyte_reactive (to reactive_lymphocyte), monocyte, myeloblast (to blast), metamyelocyte, myelocyte,
neutrophil_band, neutrophil_segmented, normoblast (to erythroblast). Not used: promyelocyte and the atypical classes (no matching class).
**Not used for training: Acevedo (the outside test), Bodzas and Park (kept for a later test).**

**Training.** Same recipe as v0.3.0 (EfficientNet-B0, ImageNet weights, strong stain/scale/colour augmentation, class-weighted loss, seed 42), at most 12 epochs, early stopping on validation loss (patience 4). One run. No tuning.

**Internal splits.** KU-Optofil: the authors' patient-level split. MLL23: random 80/10/10 by image (no patient IDs, so optimistic). Internal numbers are NOT evidence of outside performance.

**Outside test (primary).** Acevedo, same images and same 7 comparable groups as the earlier tests, raw 13-class scoring (no renormalisation).
Reported: raw accuracy and macro sensitivity with Wilson 95% intervals; paired exact McNemar against v0.3.0 on the same images; referral at 0.70.
**Success** = v0.4.0 raw accuracy above v0.3.0 AND McNemar p < 0.05. Anything else is reported as "not shown to be better". Failures are reported in the model card.

**Second outside test (later).** Bodzas (CC0) or Park (CC0), plan to be written before the first image is opened.

**Limits.** No clinical validation. Acevedo has no patient IDs (intervals too narrow) and holds normal cells only, so blasts and immature cells are not tested there.
MLL23 is disease-heavy. Research only.
