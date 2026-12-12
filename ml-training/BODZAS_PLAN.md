# Bodzas outside test of v0.5.0 (plan fixed 12 Dec 2026, BEFORE any Bodzas image is opened)

**Status when written:** no Bodzas image has been downloaded, opened or scored by anyone on this project. The model files are frozen (checked by SHA-256 inside the script). Nothing below may change after the first image is read, except a written amendment that says why and is committed first.

## Question
Does v0.5.0 (KU-Optofil + MLL23 + Park) hold up on a laboratory, microscope and camera it has never seen, with disease-rich cells (blasts), and does v0.5.0 beat v0.4.0 on the same cells?

## Data
Bodzas A, Kodytek P, Zidek J. A high-resolution large-scale dataset of pathological and normal white blood cells. Sci Data 10, 466 (2023). CC0 data; Ostrava City Hospital, Olympus BX51 + Basler acA5472-17uc camera, 100x oil, May-Grunwald-Giemsa; 16,027 single-cell crops (1200 x 1200 px .bmp); 78 patients (18 AML, 15 ALL, 45 non-leukaemic) per the paper. Nine folders, one per cell type. Never used for training or for judging any earlier version (register: `dataset_register.csv`).

**Correction of an earlier statement:** the paper says 78 patients but does not say that patient identifiers are stored with the images. Unless the archive turns out to contain them, intervals are **image-level** (too narrow) exactly as for Acevedo. If patient IDs are found, a patient-level interval is added as a second, clearly labelled result; the rule below stays image-level either way.

## Scoring (fixed now)
Every answer is the model's top class among its own 13 classes (no renormalising). Folder -> accepted model classes:

| Bodzas folder (case-insensitive keyword) | Group | Counts as correct if the model's top class is |
|---|---|---|
| neutrophil segments (`segment`) | neutrophil | segmented_neutrophil or band_neutrophil |
| neutrophil bands (`band`) | neutrophil | segmented_neutrophil or band_neutrophil |
| eosinophils (`eosin`) | eosinophil | eosinophil |
| basophils (`baso`) | basophil | basophil |
| lymphocytes (`lymphocyte`, but not `lymphoblast`) | lymphocyte | lymphocyte or reactive_lymphocyte |
| monocytes (`mono`) | monocyte | monocyte |
| normoblasts (`normo` or `erythro`) | erythroblast | erythroblast |
| myeloblasts (`myelo`) | blast | blast |
| lymphoblasts (`lymphoblast`) | blast | blast |

The script stops and prints the folder names if any folder does not match one of these keywords (no guessing). If that happens the table is amended, before any image is scored, from the folder names only.
All images are used (no sampling). Preprocessing is identical to every earlier test: whole crop resized to 224 x 224 (bilinear), ImageNet normalisation. (The 1200 px crops are scaled down far more than the training images; this may lower scores for all models alike and is a limit, not a tuning knob.)

## Rule (primary, image level)
v0.5.0 is "shown better than v0.4.0 on Bodzas" only if ALL hold, on the same images:
1. macro-sensitivity over the 7 groups (neutrophil, eosinophil, basophil, lymphocyte, monocyte, erythroblast, blast) is higher for v0.5.0;
2. exact McNemar p < 0.05 on per-image correct/incorrect;
3. the 95% paired-bootstrap interval of the macro-sensitivity difference (images resampled within group, 2000 draws, seed 0) excludes 0.
Otherwise the result is reported as "not shown to be better" and v0.4.0 stays listed as the reference. Whatever comes out is reported, including a loss.

## Also reported (no pass bar)
Per-group and per-folder sensitivity with Wilson intervals; raw 13-class accuracy; confusion table (true group x predicted class); share of normal-cell images (all folders except myeloblast and lymphoblast) called blast; blast sensitivity; referral at the fixed 0.70 threshold (kept share, kept accuracy, wrong answers kept); expected calibration error (10 bins) and area under the risk-coverage curve; comparison with the internal numbers.

## Secondary analysis: does a temperature fitted on internal data transfer? (added 12 Dec 2026, before any Bodzas image was opened)
Temperature scaling divides the model's log-probabilities by a number T before the softmax. It never changes which class is the top answer, so accuracy and the primary rule are untouched; it only changes the stated confidence. T was fitted once, by minimising log-loss on each model's **own internal test predictions** (v0.5.0: 8,565 cells, T = 1.38, log-loss 0.278 to 0.257; v0.4.0: 7,219 cells, T = 1.25, 0.235 to 0.227) and is fixed in `test_bodzas.py`. The internal test split is therefore no longer untouched for calibration figures (internal accuracy figures are unaffected). T is never refitted on Bodzas.
Reported for each model on Bodzas, before and after scaling: mean confidence, expected calibration error (10 bins), area under the risk-coverage curve, and the result at the fixed 0.70 threshold (kept share, kept accuracy, wrong answers kept).
Stated expectation and how it is judged: scaling is expected to lower the calibration error on Bodzas but not to remove it, because a single number fitted on in-distribution data cannot undo a change of laboratory. It counts as "helped" if the calibration error on Bodzas is lower after scaling for v0.5.0 with a non-overlapping image-level bootstrap interval; otherwise it is reported as not helping. No further recalibration is tried on Bodzas.

## Procedure
One run, no tuning, no threshold changes, no re-run with different settings. A second run is allowed only if the first crashed before writing results (the script resumes from a cache and gives identical output). `--smoke N` writes files with a `smoke_` prefix and is never reported.

## Limits (stated in advance)
No clinical validation; labels are the dataset authors' (blast lineage by flow cytometry); one laboratory, one microscope/camera; image-level intervals unless patient IDs exist; 9 folders cover only 7 groups of the model's 13 classes (no myelocyte, metamyelocyte, giant platelet, platelet cluster test); crops are much larger than the training images so scale may matter; the same cells appear in no other test we ran.
