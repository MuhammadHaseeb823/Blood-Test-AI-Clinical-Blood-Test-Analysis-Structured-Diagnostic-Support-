# Download the cleared datasets and train the first model (KU-Optofil)

Nothing in this guide has been run on the real data yet. The licences were read on 29 Nov 2026 (not legal advice).
Expect to send me output at the "Send me" points; I fix scripts from what you send.

## 0. What you need
* A laptop with Python 3.10+ (https://www.python.org/downloads/ - on Windows tick "Add Python to PATH").
* About 10 GB free disk for the first dataset (2 GB download, unzipped images, training files).
* Internet. A GPU is optional; without one use the small settings in step 5, or free Google Colab (https://colab.research.google.com, Runtime > Change runtime type > GPU).

## 1. Set up the folder
1. Unzip the project zip. Open a terminal (Windows: PowerShell; Mac: Terminal) and `cd` into the `ml-training` folder inside it.
2. Create an isolated environment and install packages:
   * Mac/Linux: `python3 -m venv .venv && source .venv/bin/activate`
   * Windows: `python -m venv .venv` then `.venv\Scripts\activate`
3. Install PyTorch for your machine from https://pytorch.org/get-started/locally/ (pick your OS, "Pip", and CPU or your CUDA version), then:
   `pip install numpy pandas pillow scikit-learn onnx onnxruntime fastapi uvicorn python-multipart`
4. Check: `python -c "import torch, torchvision; print(torch.__version__, torch.cuda.is_available())"` (False is fine on CPU).

## 2. Download KU-Optofil PBC (start here)
Record: https://doi.org/10.5281/zenodo.17333317 - CC BY 4.0, 31,489 images, 13 classes, patient IDs.
* `python fetch_datasets.py ku_optofil_pbc`
* The script re-reads the licence from Zenodo and stops if it is not CC BY 4.0, then checks file checksums.
* If it fails (for example a network or proxy error), download `dataset.zip`, `metadata.csv` and
  `metadata_with_patient_level_splits.csv` by hand from the Zenodo page and unzip into `datasets/ku_optofil_pbc/`.

**Send me:** the script output, `ls datasets/ku_optofil_pbc` (Windows: `dir`), and:
`python prepare_ku_optofil.py --inspect` (prints the folder layout and CSV columns; changes nothing).

## 3. Build the manifest (patient-level split)
* `python prepare_ku_optofil.py`
* It uses the authors' patient-level split file, refuses to continue if any patient is in two splits, and writes
  `manifest.csv` and `manifest.report.json` (counts per class and split).
* If it says it cannot find a column, pass the names it prints: `--file-col NAME --label-col NAME --patient-col NAME --split-col NAME`.

**Send me:** `manifest.report.json`.
Then update `dataset_register.csv`: set `downloaded` and `contents_checked` to YES for `ku_optofil_pbc` once the report looks right.

## 4. Know what you will get
Class sizes (from the paper): segmented neutrophil 16,256; lymphocyte 5,764; eosinophil 1,862; reactive lymphocyte 1,039;
blast 816; metamyelocyte 262; erythroblast 243; band neutrophil 199; platelet cluster 188; myelocyte 98.
The authors' own models scored F1 0.08 to 0.39 on myelocyte and band neutrophil. Claim only classes with good results on
your own test split, and say so in the app and any paper.

## 5. Train
Quick first run (checks everything works, small and fast):
`python train_classifier.py --manifest manifest.csv --out runs/ku_v1 --epochs 3 --size 160 --batch 32`
Proper run once that works:
`python train_classifier.py --manifest manifest.csv --out runs/ku_v1 --epochs 15 --size 224`
* It trains EfficientNet-B0 (ImageNet start), uses the val split for early stopping, and touches the test split once at the end.
* Time is a rough guess: on a laptop CPU an epoch may take tens of minutes; on a GPU or Colab, a few minutes. Watch the printed `val_loss`.
* To run on Colab: upload the project and `datasets/ku_optofil_pbc` (or re-run the fetch there), then run the same commands.
* Keep the blurred images out if the report shows many: add `--exclude-blurred`.

**Send me:** the last 20 lines of output and `runs/ku_v1/config.json`.

## 6. Evaluate honestly
1. Pick the "send to a human" threshold on validation data only:
   `python evaluate.py runs/ku_v1/predictions_val.csv --suggest-threshold 0.95`
2. Score the test split once with that threshold:
   `python evaluate.py runs/ku_v1/predictions_test.csv --threshold <t> --out metrics_test.json`
3. Read per-class results, not just overall accuracy. Look at rare classes and at the confusion between band and segmented neutrophils.
4. The number that matters is external validation: images from a different lab or scanner. Acevedo
   (https://data.mendeley.com/datasets/snkd93bnjr/1) and Bodzas (https://doi.org/10.6084/m9.figshare.22680517) are
   different sources. They have different class lists, so only classes present in both can be compared; tell me and I will write the mapping.

**Send me:** `metrics_test.json`.

## 7. Export and try it in the app
* `python export_onnx.py --run runs/ku_v1 --metrics metrics_test.json --threshold <t> --datasets ku_optofil_pbc`
* `MODEL_DIR=runs/ku_v1 API_TOKEN=use-a-long-random-token uvicorn serve:app --port 8000`
  (Windows PowerShell: `$env:MODEL_DIR="runs/ku_v1"; $env:API_TOKEN="use-a-long-random-token"; uvicorn serve:app --port 8000`)
* In the app: AI morphology > Trained image model > enter `http://127.0.0.1:8000` and the token.
* The model card status stays "research - not validated". Do not change it without external validation.

## 8. Other cleared datasets (do after KU-Optofil works)
| Set | Link | Size | How |
|---|---|---|---|
| Elsafty red cell shapes (CC BY 4.0) | https://doi.org/10.6084/m9.figshare.25599981 | 3.5 GB | `python fetch_datasets.py elsafty_rbc`; 25 patients, split by patient |
| Park multi-focus white cells (CC0) | https://doi.org/10.6084/m9.figshare.26781052 | 2.3 GB | `python fetch_datasets.py park_multifocus_wbc`; pick one focal plane per cell |
| Bodzas white cells (CC0) | https://doi.org/10.6084/m9.figshare.22680517 | 46 GB | `python fetch_datasets.py bodzas_wbc`; last, needs the disk; no patient ids |
| Acevedo (CC BY 4.0) | https://data.mendeley.com/datasets/snkd93bnjr/1 | 268 MB | browser download into `datasets/pbc/` |
| AneRBC v1 (CC BY 4.0) | https://data.mendeley.com/datasets/hms3sjzt7f/1 | 7.4 GB | browser download of version 1 into `datasets/anerbc_v1/` |
Each needs its own prepare step; I will write them as you download. Credit lines are in `dataset_register.csv`.
NHANES (`python fetch_datasets.py nhanes_cbc`) is for reference intervals only, not model training.

## 9. When publishing
Keep the credit line of every dataset you used (see `attribution_text` in the register), say you cropped or resized
images, report per-class results with confidence intervals, and state that external validation was or was not done.
