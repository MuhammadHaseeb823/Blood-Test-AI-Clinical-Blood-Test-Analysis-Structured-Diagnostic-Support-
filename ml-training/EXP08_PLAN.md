# EXP-08 plan (not yet runnable): a red cell retry on the shapes three sources share

Written on 16 December 2026 and corrected the same day. **No script yet, because it needs data whose layout has not been checked.** Research only.

## What cannot be tested
The first red cell experiment (`RBC_V020_PLAN.md`) failed its pre-registered rule: spherocyte and target cell did not transfer between Tyas and Chula, and a colour-only classifier scored about twice the majority class, so a slide-colour shortcut could not be ruled out. **No third cleared source contains spherocytes or target cells** (checked in `dataset_register.csv`): Elsafty has round, oval, teardrop, burr and fragmented cells from 25 myelofibrosis patients; RedTell has discocytes, echinocytes and stomatocytes from healthy donors in grey-scale, and its disease images are labelled by group only; the Barcelona hereditary spherocytosis smears carry no cell labels. So the spherocyte and target cell question stays **unanswered with open, cleared data**, and is reported that way.

## What can be tested instead
Whether the shapes that several sources share transfer between laboratories, with a colour control:
- **Classes:** normal, ovalocyte and teardrop (Tyas, Chula, Elsafty); burr cell and fragmented/schistocyte (Chula, Elsafty); stomatocyte only where two sources have it.
- **Design:** leave-one-source-out over Tyas, Chula and Elsafty; EfficientNet-B0, seed 42 and two more seeds, no tuning. Rule to be written when the data are in: sensitivity at least 0.60 with Wilson lower bound above 0.50 in every held-out direction, per class.
- **Colour control fixed in advance:** repeat on grey-scale crops and report whether the result survives. Without it any gain could be colour.
- Elsafty patients all have myelofibrosis, so the disease context differs from the thalassaemia (Tyas) and unknown (Chula) sources; this is stated, not corrected.

## Next step (yours)
Elsafty (figshare 10.6084/m9.figshare.25599981, CC BY 4.0) blocks scripted downloads, so it has to be downloaded in a browser and uploaded to Kaggle as a dataset. First send me the file list from its figshare page (names and sizes); I then say which file to take.

---

## Update 17 December 2026: data checked, design and rule fixed (before any model of this experiment was trained)
**Data checked (file names only).** Elsafty is on Kaggle as a private dataset. Cropped class folders hold: Class 1 rounded 46,338; Class 2 ovalocytes 55,073; Class 3 fragmented 7,186; Class 6 burr 8,948; Class 7 teardrops 16,298 crops. Each file name carries the slide ("Slide 10 (100,194,191,222,217).png"), so the group is the **slide** and no slide is split across train and test. Classes 4, 5 (overlapping), 8 (angled) and 9 (borderline ovalocytes) are not used, as in `RBC_V020_PLAN.md`. Tyas and Chula crops come from the existing `rbc_pack`.

**Classes (six, fixed):** normal, ovalocyte, teardrop (all three sources); burr cell and fragmented/schistocyte (Chula, Elsafty); stomatocyte (Tyas, Chula). Spherocyte, target cell and the other Tyas/Chula classes are not trained here, because no third source has them.

**Design.** Leave-one-source-out over Tyas, Chula and Elsafty (train on two, test on the held-out one); EfficientNet-B0, ImageNet weights, 96 x 96, plain augmentation, up to 15 epochs, patience 4, no tuning; seeds 42, 1, 2. At most 2,000 crops per class per source (seed 0). Early stopping uses 10% of the training sources' groups. **Same preprocessing for every source:** each crop is padded to a square with its own border colour (so oval and round shapes are not squashed) and resized to 96 pixels. Elsafty crops are tight boxes and Chula crops are 80-pixel windows, so framing still differs between sources; that is a limit, stated here.

**Colour controls, both fixed now.**
1. **Grey-scale arm:** the whole study is repeated on grey-scale copies (3 x 3 more runs). 
2. **Colour-only classifier** (mean and spread of R, G, B) on each source, to show whether colour alone separates its classes.
Total: 2 arms x 3 held-out sources x 3 seeds = 18 short trainings.

**Rule (fixed now; applied in code by `run_exp08_kaggle.py --stage report`).**
- A class in one held-out direction **passes** if sensitivity is at least 0.60 and the lower Wilson 95% bound is above 0.50, in at least 2 of the 3 seeds. A class needs at least 30 test crops in the held-out source to be scored there.
- A class **transfers** in an arm only if it is testable in at least two held-out directions and passes in every direction where it is testable.
- **Final label per class:** "transfers" only if it transfers in **both** the colour and grey-scale arms; "possibly colour-driven" if only in colour; otherwise "does not transfer".
- All other numbers (per-class sensitivity per direction and seed, confusions) are reported with no pass bar. If a colour-only classifier clearly beats the majority class on a source (over 0.15 above it), that source's results are marked possibly colour-driven, as in the first red cell plan.

**Limits.** Image-level intervals are too narrow (Tyas has no patient IDs; Chula is grouped by smear image; Elsafty by slide, 25 myelofibrosis patients). Disease context differs between sources. Labels are the dataset authors'. Research only; no clinical claim; nothing goes into the app. Spherocyte and target cell remain untested on open, cleared data.
