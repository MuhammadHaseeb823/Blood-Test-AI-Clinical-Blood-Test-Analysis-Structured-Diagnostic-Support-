# Red cell model v0.2.0 plan (fixed 13 Dec 2026, before any Tyas or Chula image was opened)

**Aim.** Find out, honestly, whether red cell classes that the first red cell model could not cover (spherocyte, target cell, stomatocyte, hypochromic, acanthocyte, pencil cell) can be learned from open data and whether they transfer between laboratories. A positive answer is NOT expected. A negative answer is reported in full.

## Sources and their status (see `dataset_register.csv`)
| Source | Classes used | Licence / ethics | Patients |
|---|---|---|---|
| Elsafty RBCs (figshare 25599981), existing slide-split manifest | normal (rounded), ovalocyte, teardrop, burr cell, fragmented (schistocyte) | CC BY 4.0; IRB ZU-IRB#:11225-24-10-2023, written consent | 25 patients, split by slide |
| Tyas RBCdataset (Mendeley 10.17632/rfdz6wfzn4.1) | normal, ovalocyte (elliptocyte folder), teardrop, acanthocyte, stomatocyte, target cell, spherocyte, hypochromic, pencil cell | CC BY 4.0 (record page); ethics NOT stated | 4 thalassaemia patients + 1 healthy smear |
| Chula-RBC-12 (Zenodo 5656057 / GitHub Chula-PIC-Lab) | normal, spherocyte, target cell, stomatocyte, ovalocyte (incl. elliptocyte), teardrop, burr cell, schistocyte (fragmented), hypochromic | MIT text in the repository, Zenodo "Other (Open)"; ethics NOT stated | unknown; 706 smear images |

Owner decision (13 Dec 2026): Tyas and Chula are used as research data with citation, the MIT notice kept, no images redistributed, and the missing ethics statements disclosed in every output. The owner works on this privately, not as part of an NHS role, and uses no NHS data.
Not used: macrocyte and microcyte (size depends on magnification), uncategorised, angled cells (artefact class), borderline ovalocytes (subjective), overlapping cells, ThalassemiaPBS and Zenodo 14936017 (licence or provenance not cleared), Wikimedia Commons.

## Merged class list (11)
normal, ovalocyte, teardrop, burr_cell, schistocyte_fragment (from Elsafty and Chula) and spherocyte, target_cell, stomatocyte, hypochromic, acanthocyte, pencil_cell (from Tyas and Chula only, or Tyas only: acanthocyte, pencil_cell).

## Known threats, stated in advance
1. **Slide colour shortcut (Chula).** The Chula paper says each cell type was collected on its own slides with its own colour cast. A model can learn colour, not shape. Check: a colour-only classifier (mean and standard deviation of R, G, B per crop) is trained and tested on the same split. If it clearly beats the majority-class baseline, colour confounds the labels and results for those classes are marked "possibly colour-driven".
2. **Few patients (Tyas).** With 5 patients a file-level split puts the same patient in train and test, so internal results are optimistic.
3. **Disease context.** Tyas spherocytes and target cells come from thalassaemia smears, not hereditary spherocytosis or haemolysis.
4. **Point labels (Chula).** Cells are cropped 80 x 80 pixels around the labelled point, resized to 96 x 96. Crops near the border are skipped.

## Tests (single run each, seed 42, no tuning)
- **Cross-source transfer (primary).** Train on one source, test on the other, for classes present in both: Chula to Tyas and Tyas to Chula (spherocyte, target cell, stomatocyte, hypochromic, normal, ovalocyte, teardrop). Elsafty-trained and Elsafty-tested runs cover the five Elsafty classes.
- **Leave-one-source-out.** Train on two sources, test on the third (three runs). Report per-class sensitivity with Wilson 95% intervals (image level, optimistic).
- **Final model.** Train on all three sources with the splits below. Its internal accuracy is reported only as optimistic and never as the headline.

**Primary rule for spherocyte and target cell.** A class counts as "transfers between laboratories" only if, in BOTH directions (Chula to Tyas and Tyas to Chula), sensitivity is at least 0.60 and the lower Wilson bound is above 0.50. Otherwise it is reported as "does not transfer" and the app lists the class as not covered.
**Colour check.** Reported next to every Chula result (see threat 1).

## Splits and caps
Elsafty: existing slide-level split. Chula: grouped by source smear image, 80/10/10 with seed 0. Tyas: no patient IDs, so grouped by file name, 80/10/10 with seed 0 (optimistic). At most 2,000 crops per class per source, chosen with seed 0 from sorted names. Duplicates removed by SHA-256.

## Procedure
1. `python build_rbc_manifest.py --discover ...` lists the folders and class names found; if any folder matches no rule the script stops and prints it. The mapping is amended, before any image is scored, only from folder names.
2. `python build_rbc_manifest.py ...` writes `manifest_rbc_all.csv` and the three leave-one-source-out manifests.
3. Train each with `train_classifier.py --manifest ... --size 96` (EfficientNet-B0, ImageNet weights, class-weighted loss).
4. `python rbc_transfer_report.py ...` writes the per-class tables and the colour check.

## Limits (stated in advance)
No clinical validation. Labels are the dataset authors'. At most five patients cover spherocytes and target cells in Tyas and an unknown number in Chula. Intervals are image level and too narrow. Any positive result is a research result only; none of it is shown in the app as a validated finding. If the primary rule fails (expected), the result is recorded as a negative finding.

## Amendment 13 Dec 2026 (from file names only; no Tyas or Chula image had been scored)
The Tyas download is nine zips, one per class: "1 Elliptocyte 1211", "2 pencil 24", "3 teardrop 2076", "4 normal 1426", "5 stomatocyte 382", "6 TARGETSEL 851", "7 hypochromic 222", "8 SPERO bulat 562", "9 acantocyte 354" (7,108 cells, as the paper states). Two name rules were added so the Indonesian spellings map to the planned classes: "spero" to spherocyte and "acanto" to acanthocyte. The script now reads the zips in place. The Chula discover run found 706 images, 591 label files and 16,026 cuttable cells (3,694 skipped near the border); the 80-pixel crop size is unchanged. Pencil cells (24) are too few to learn and will be reported as untestable.

## Amendment 2, 13 Dec 2026 (before any model was trained): phase 1 uses Tyas and Chula only
The Elsafty slide-split manifest from the first red cell run is not on the owner's PC, so phase 1 runs the primary question (spherocyte and target cell transfer) with the two sources that have those classes. Runs: train on Tyas and test on Chula; train on Chula and test on Tyas; train on both (optimistic internal check, not the headline). In the hold-out manifests the only test rows are the held-out source; the other source is split 90/10 into train and validation by group. The Elsafty runs are a later phase 2 and do not change the primary rule. Settings for every run: EfficientNet-B0, ImageNet weights, 96 x 96 input, 15 epochs at most, early stop patience 4, seed 42, class-weighted loss, plain augmentation.

---

## RESULT (13 Dec 2026, phase 1, single run, seed 42, plan not changed after seeing results)

Primary rule (spherocyte and target_cell must each reach sensitivity >= 0.60 with Wilson lower bound > 0.50 in BOTH directions): **NOT MET. Neither class transfers.**

| Direction | Train on | Test on (held out) | n | Accuracy | Spherocyte | Target cell |
|---|---|---|---|---|---|---|
| A | Tyas | Chula | 11,934 | 0.7% | 0.000 (0/2000) | 0.0045 |
| B | Chula | Tyas | 7,029 | 34.2% | 0.000 (0/559) | 0.596 (95% CI 0.562-0.628) |

- Direction A: almost every Chula cell was called pencil_cell (the rarest Tyas class). Normal cells: 0.1% correct.
- Direction B: spherocyte 0/559 (called burr_cell or ovalocyte); target cell 0.596, just under the 0.60 line and the interval lower bound is above 0.50, but the rule needs both directions, and direction A failed. Normal cells were called ovalocyte (1% correct).
- "All sources mixed" 90/10 split: 88.9% accuracy, spherocyte 0.977, target cell 0.926. **This is a same-source split and is optimistic (leakage); it is not evidence of transfer.** It is the exact pattern this project warns about (internal high, outside near zero).
- Colour-only baseline (mean/std RGB, logistic regression): Chula 40.9% (majority class 19.1%), Tyas 42.8% (majority 26.7%). Colour alone carries real signal, about twice the majority share, so a slide-colour shortcut cannot be ruled out. (The script label "does not separate strongly" is mild; the regression did not fully converge.)

Disclosed defects (not used to change the result):
1. In direction A, training data (Tyas) had no burr_cell or schistocyte_fragment, so those class weights divided by zero (warning in console). Direction A also cannot score those two classes. This does not explain the near-zero scores on normal, spherocyte and target cell.
2. One seed, one run. No re-tuning was done or is planned to try to pass the rule.

Decision: spherocyte and target-cell classification is **not** offered as a model. No weights from this experiment are released. The morphology paper stays on hold, or becomes a short negative-result report. Files: `external_results/rbc_v020/`.
