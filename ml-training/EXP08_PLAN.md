# EXP-08 plan (not yet runnable): a red cell retry with a third source

Written on 16 December 2026. **No script yet, because it needs data whose layout has not been checked.** Research only.

## Why a retry is only worth doing with new data
The first red cell experiment (`RBC_V020_PLAN.md`) failed its pre-registered rule: spherocyte and target cell did not transfer between the Tyas and Chula datasets, and a colour-only classifier scored about twice the majority class, so a slide-colour shortcut could not be ruled out. Repeating it on the same two sources would repeat the answer.

## What a fair retry needs
- A **third source** with the same shape classes, cleared in `dataset_register.csv`: Elsafty RBCs (CC BY 4.0, 25 patients, 9 shapes, figshare DOI to be confirmed) or the RedTell dataset (CC BY 4.0, Zenodo 7801430). Both must be attached on Kaggle as datasets (figshare blocks scripted downloads), and the folder layout listed.
- **Test on a source never used for training or design.** The primary test is leave-one-source-out over three sources; the rule of `RBC_V020_PLAN.md` (sensitivity at least 0.60, Wilson lower bound above 0.50, in every held-out direction) stays.
- **A colour control fixed in advance:** train and test on stain-normalised or grey-scale crops as well, and report whether the result survives. Without it any gain could be colour.

## Next step (yours)
Attach the extra source on Kaggle and send me the folder listing (`!find <dataset folder> -maxdepth 3 -type d | head -40`). I then write the manifest builder and the script, fix the rule, and push them before any model is trained.
