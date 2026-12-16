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
