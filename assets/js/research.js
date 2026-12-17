/* Research centre: image quality check, dataset register, candidate annotations, image-model history, numeric-ML template.
   Everything here is bookkeeping and measurement that supports a trained-model workflow; it does not itself train or validate anything. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------------- image quality (pure function over RGBA pixels, so it can be unit-tested) ---------------- */
  BTI.imageQualityFromPixels = function (px, w, h, origW, origH, mode) {
    const n = w * h, g = new Float32Array(n); let sum = 0, sumR = 0, sumG = 0, sumB = 0, clipHi = 0, clipLo = 0;
    for (let i = 0; i < n; i++) { const r = px[i * 4], gg = px[i * 4 + 1], b = px[i * 4 + 2], y = 0.299 * r + 0.587 * gg + 0.114 * b; g[i] = y; sum += y; sumR += r; sumG += gg; sumB += b; if (r > 250 && gg > 250 && b > 250) clipHi++; if (r < 5 && gg < 5 && b < 5) clipLo++; }
    const mean = sum / n; let v = 0; for (let i = 0; i < n; i++) v += (g[i] - mean) * (g[i] - mean); const sd = Math.sqrt(v / n);
    let lv = 0, lc = 0, lm = 0; const lap = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; lap.push(l); lm += l; lc++; }
    lm /= lc || 1; lap.forEach(l => { lv += (l - lm) * (l - lm); }); lv /= lc || 1;
    /* background colour cast: brightest 20% of pixels should be near-neutral */
    const sorted = Array.from(g).sort((a, b) => a - b), thr = sorted[Math.floor(n * 0.8)]; let br = 0, bg = 0, bb = 0, bn = 0;
    for (let i = 0; i < n; i++) if (g[i] >= thr) { br += px[i * 4]; bg += px[i * 4 + 1]; bb += px[i * 4 + 2]; bn++; }
    br /= bn || 1; bg /= bn || 1; bb /= bn || 1; const bm = (br + bg + bb) / 3 || 1, cast = Math.max(Math.abs(br - bm), Math.abs(bg - bm), Math.abs(bb - bm)) / bm;
    const minSide = Math.min(origW, origH), cell = mode === "cell", items = [];
    const add = (name, value, status, note) => items.push({ name, value, status, note });
    add("Resolution", origW + " × " + origH + " px", minSide < (cell ? 48 : 300) ? "poor" : minSide < (cell ? 64 : 600) ? "limited" : "ok", cell ? "Single-cell crops are usually ≥ 64 px." : "Whole fields are usually ≥ 600 px on the short side.");
    add("Focus (Laplacian variance)", lv.toFixed(0), lv < 40 ? "poor" : lv < 120 ? "limited" : "ok", "Heuristic — calibrate on your own in-focus images; stain and magnification change this number.");
    add("Brightness (mean grey)", mean.toFixed(0) + " / 255", mean < 60 || mean > 235 ? "poor" : mean < 90 || mean > 215 ? "limited" : "ok", "Very dark or washed-out images hide cell detail.");
    add("Contrast (SD of grey)", sd.toFixed(0), sd < 20 ? "poor" : sd < 35 ? "limited" : "ok", "Low contrast makes edges and pallor hard to judge.");
    add("Clipped pixels", ((clipHi + clipLo) / n * 100).toFixed(1) + " %", (clipHi + clipLo) / n > 0.25 ? "poor" : (clipHi + clipLo) / n > 0.08 ? "limited" : "ok", "Pure white/black areas lose information (a mostly empty background is normal for sparse fields).");
    add("Background colour cast", (cast * 100).toFixed(0) + " %", cast > 0.2 ? "poor" : cast > 0.1 ? "limited" : "ok", "A strong tint suggests white-balance or stain differences; models trained on other colour profiles may mis-classify.");
    const worst = items.some(i => i.status === "poor") ? "inadequate" : items.some(i => i.status === "limited") ? "limited" : "acceptable";
    return { overall: worst, items, mean: [br, bg, bb] };
  };
  BTI.imageQuality = function (img, mode) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, k = Math.min(1, 800 / Math.max(W0, H0)), w = Math.max(3, Math.round(W0 * k)), h = Math.max(3, Math.round(H0 * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    return BTI.imageQualityFromPixels(x.getImageData(0, 0, w, h).data, w, h, W0, H0, mode);
  };
  BTI.imageQualityHTML = function (q) {
    const tag = s => `<span class="tag ${s === "ok" ? "s-ok" : s === "limited" ? "s-mild" : "s-crit"}">${s === "ok" ? "OK" : s === "limited" ? "Limited" : "Poor"}</span>`;
    return `<div class="alert ${q.overall === "acceptable" ? "ok" : q.overall === "limited" ? "warn" : "crit"}"><b>Image ${q.overall === "acceptable" ? "acceptable for analysis" : q.overall === "limited" ? "usable with limitations — review every result manually" : "inadequate — re-capture before relying on any model"}</b>Computed in your browser with simple heuristics (not a validated quality model).</div><div class="table-wrap"><table><thead><tr><th>Check</th><th>Value</th><th></th><th>Note</th></tr></thead><tbody>${q.items.map(i => `<tr><td>${esc(i.name)}</td><td>${esc(i.value)}</td><td>${tag(i.status)}</td><td class="mini">${esc(i.note)}</td></tr>`).join("")}</tbody></table></div>`;
  };

  /* ---------------- dataset register ---------------- */
  const COLS = ["dataset_id", "name", "source_url_or_doi", "licence", "licence_verified", "ethics_statement_checked", "permitted_uses", "restrictions", "attribution_text", "added_by", "date_checked", "downloaded", "contents_checked"];
  const SEED_ALL = [
 [
  "pbc",
  "Peripheral Blood Cell dataset (Acevedo et al.)",
  "https://data.mendeley.com/datasets/snkd93bnjr/1",
  "CC BY 4.0",
  "YES",
  "PARTIAL",
  "model training, redistribution with attribution",
  "Paper gives no ethics-approval statement; 8 normal classes only. Manual download from Mendeley. Re-read 5 Dec 2026: Mendeley licence CC BY 4.0; Data in Brief paper is CC BY; images anonymised with random IDs, normal individuals only; the paper's disclaimer says the dataset is 'intended to be used for research and educational purposes only'; no ethics-approval statement. Used here only as an external test of the white cell model, not for training. Owner decision 5 Dec 2026: keep as an outside test of the white cell model for research use only.",
  "Acevedo A et al., A dataset of microscopic peripheral blood cell images for development of automatic recognition systems. Data in Brief 30, 105474 (2020). CC BY 4.0",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "elsafty_rbc",
  "Elsafty RBCs for Classification (240,507 cells, 9 shapes)",
  "https://doi.org/10.6084/m9.figshare.25599981",
  "CC BY 4.0",
  "YES",
  "YES",
  "model training, redistribution with attribution",
  "Use this record only; per-slide records not checked. 25 patients: split by patient. Licence line 'CC BY 4.0' confirmed on the Figshare record page (page text supplied by the user, 5 Dec 2026); the API licence field read empty on 3 Dec. All 25 patients have myelofibrosis.",
  "Elsafty A et al., 1 Million Segmented Red Blood Cells With 240 K Classified in 9 Shapes and 47 K Patches of 25 Manual Blood Smears. Sci Data (2024). CC BY 4.0",
  "",
  "2026-11-29",
  "YES",
  "YES (240,507 cells 80x80, 9 classes, 25 slides; file md5 verified; 7 classes used, overlapping classes 4-5 excluded; split by slide)"
 ],
 [
  "anerbc_v1",
  "AneRBC (version 1 only)",
  "https://data.mendeley.com/datasets/hms3sjzt7f/1 (doi 10.17632/hms3sjzt7f.1)",
  "CC BY 4.0",
  "YES",
  "YES (paper text supplied by the user, 5 Dec 2026): IRB approval from Shaukat Khanum Memorial Cancer Hospital (Lahore) and Hazara University Mansehra; written informed consent including agreement to open publication of the data",
  "model training, redistribution with attribution",
  "Use v1 only (v3 is metadata-only, v2 embargoed; the v1 Files list did not render when fetched on 5 Dec 2026, so confirm the files exist before planning). 1,000 participants (500 anaemic, 500 non-anaemic), one image per participant, so each image is its own patient. Labels are per image (healthy vs anaemic), with CBC and morphology reports; pathologist-supervised masks. Single microscope (Olympus DP27), Wright-Giemsa, Sysmex XN-9000 CBC, one hospital, ages 30-50 only. Mendeley page (6 Dec 2026): CC BY 4.0, version 1, published 27 Dec 2024; the Files list shows only a Download All button, so file names are still unconfirmed. Labels are healthy vs anaemic per image, NOT cell shapes, so it cannot give an accuracy test of the red cell shape model.",
  "AneRBC dataset authors, Mendeley Data v1. CC BY 4.0 - add the paper citation",
  "",
  "2026-12-05",
  "NO",
  "NO"
 ],
 [
  "bodzas_wbc",
  "High-resolution WBC dataset (Bodzas et al., 16,027 cells, 9 classes)",
  "https://doi.org/10.6084/m9.figshare.22680517",
  "CC0 1.0",
  "YES",
  "YES (paper)",
  "any, incl. model training",
  "46 GB zip - download on demand, do not commit. No patient ID: split is not by patient.",
  "Bodzas A, Kodytek P, Zidek J. Sci Data 10, 466 (2023). Dataset CC0; citing is good practice",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "park_multifocus_wbc",
  "Multi-focus WBC dataset (Park et al., 25,773 stacks, 18 classes)",
  "https://doi.org/10.6084/m9.figshare.26781052",
  "CC0 1.0",
  "YES",
  "YES (paper)",
  "any, incl. model training",
  "10 focal planes per cell; pick the sharpest plane. Split by slide_number.csv.",
  "Park S et al. Sci Data 11, 1106 (2024). Dataset CC0; citing is good practice",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "ku_optofil_pbc",
  "KU-Optofil PBC (31,489 images, 13 classes)",
  "https://doi.org/10.5281/zenodo.17333317",
  "CC BY 4.0",
  "YES",
  "YES (paper)",
  "model training, redistribution with attribution",
  "Zenodo v2. Use metadata_with_patient_level_splits.csv. Article text is CC BY-NC-ND; the data is CC BY 4.0.",
  "Yarikan AE et al., KU-Optofil PBC dataset, Zenodo 10.5281/zenodo.17333317; Sci Data 13, 417 (2026). CC BY 4.0",
  "",
  "2026-11-29",
  "YES",
  "YES (31,483 images, 276 patients; patient-level splits verified; manifest built 2026-12)"
 ],
 [
  "rbc_zenodo",
  "Red blood cell morphology dataset (Saadallah, Zenodo 2025)",
  "https://doi.org/10.5281/zenodo.14936017",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "Page (read 7 Dec 2026) says CC BY 4.0 but the archive mixes Chula-RBC-12 and ThalassemiaPBS images (whose own licences are unclear) with 13 smears from one Algerian centre; no ethics text, no counts. A new licence cannot be placed on material the maker did not license: do not use.",
  "",
  "",
  "2026-12-07",
  "NO",
  "NO"
 ],
 [
  "chula_rbc12",
  "Chula-RBC-12-Dataset (706 smear images, over 20,000 cells, 12 cell classes, point labels)",
  "https://doi.org/10.5281/zenodo.5656057",
  "Repository LICENSE = MIT (Chula PIC Lab, 2021); Zenodo says 'Other (Open)'; the paper (arXiv) is CC BY-NC-SA 4.0 (text only)",
  "PARTLY (GitHub LICENSE and README read 7 Dec 2026): MIT is a software licence and its text says 'Software'; README presents the repo as the dataset and asks for citation of arXiv:2012.01321",
  "NO (paper text supplied by the user contains no ethics-approval or consent statement)",
  "research experiment and outside test with citation, MIT notice kept, no image redistribution; no model released from it",
  "LEAD for an outside TEST only, pending the owner reading the GitHub LICENSE and the arXiv 2012.01321 data and ethics text. 640x480 images, Nikon DS-Fi2-L3 at 1000x (Chulalongkorn University, 2019). Stain and number of patients not on the page, so patient-level analysis is not possible until known. Classes: normal, macrocyte, microcyte, spherocyte, target cell, stomatocyte, ovalocyte, teardrop, burr cell, schistocyte, uncategorized, hypochromia. Would be the first source of target cells and spherocytes. 58 MB. 7 Dec 2026: labels are point labels (x, y, class 0-12; 13th class elliptocyte added Nov 2021), not boxes, so cells must be cropped around the point (paper used 72x72 on a black background, then 224). Paper reports 20,875 cells; 12 classes + elliptocyte. Next step: ask the authors (thanarat.c@chula.ac.th) to confirm images are covered by MIT and which ethics approval applies. UPDATE 13 Dec 2026 (owner supplied the GitHub page, Zenodo v1.1 page and the 2020 Chulalongkorn thesis text): the repository LICENSE is the standard MIT text, 'Copyright (c) 2021 Chula PIC Lab', in a repository that contains only this dataset, so it can fairly be read as covering the whole repository, although its wording says 'Software'; Zenodo v1.1 says 'Other (Open)'. The repository README says images were collected and labelled by specialists of the Faculty of Allied Health Sciences, Chulalongkorn University (2019); the thesis and arXiv v6 contain no ethics, consent or approval statement (searched). The paper warns that each RBC type was collected on its own slides with its own colour cast, so class can be confounded with slide colour (shortcut-learning risk). One GitHub issue is open and the authors are not replying. Status: licence probably permissive but ambiguous; ethics NOT stated; use only as an OWNER DECISION with citation, the MIT notice kept, no images redistributed and the ethics gap disclosed.",
  "Oxidation in Red Cell Disorders Research Unit & Chula PIC Lab; Naruenatthanaset et al., arXiv:2012.01321",
  "Claude (search)",
  "2026-12-07",
  "YES (owner's PC, 13 Dec 2026; not redistributed)",
  "YES: 706 images, 591 label files, 16,026 cuttable 80x80 crops (3,694 border points skipped). Used only in the red cell v0.2.0 experiment. RESULT 13 Dec 2026 (red cell v0.2.0 phase 1, plan fixed beforehand): trained on one source and tested on the other, spherocyte and target cell did NOT transfer in both directions (spherocyte 0 of 2,000 and 0 of 559 found; target cell 0.5% and 59.6%); the 88.9% same-source figure leaks and is not evidence. No model released. See ml-training/RBC_V020_PLAN.md."
 ],
 [
  "thalassemia_pbs",
  "ThalassemiaPBS",
  "https://data.mendeley.com/datasets/gd9ysj73jd/1",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "Paper (Data in Brief 41, 2022) is CC BY but the dataset page names no licence and the paper shows no ethics statement (read 7 Dec 2026). 7,108 single cells, 9 classes from 4 patients. NOT CLEARED.",
  "",
  "",
  "2026-12-07",
  "NO",
  "NO"
 ],
 [
  "lisc",
  "LISC leukocyte images",
  "https://vl4ai.erc.monash.edu.au/datasets/lisc/",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "CUT: Restricted licence",
  "",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "raabin_wbc",
  "Raabin-WBC",
  "https://raabindata.com/free-data/",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "Page (read 7 Dec 2026) names NO licence: says free for 'research or commercial goals' with citation of the dataset paper (and a second paper for ground truth). No ethics statement on the page; the Sci Rep paper could not be read. >40,000 images, 5 normal WBC types only; phone cameras on Olympus/Zeiss microscopes. Stays NOT CLEARED until a licence is named and the paper's ethics text is read.",
  "",
  "",
  "2026-12-07",
  "NO",
  "NO"
 ],
 [
  "txl_pbc",
  "TXL-PBC",
  "(GitHub)",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "CUT: Contains Raabin images",
  "",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "abbas_rbc",
  "Abbas 2015 RBC counting images",
  "https://doi.org/10.1016/j.dib.2015.08.006",
  "NOT CLEARED",
  "NO",
  "NO",
  "none",
  "CUT: No class labels; counting only; no ethics statement",
  "",
  "",
  "2026-11-29",
  "NO",
  "NO"
 ],
 [
  "redtell_rbc",
  "Red Blood Cell RedTell Dataset (Makhro et al.): sickle cell, thalassaemia, healthy RBC images",
  "https://doi.org/10.5281/zenodo.7801430",
  "CC BY 4.0",
  "YES (Zenodo record page, v3)",
  "YES (record lists approvals: UMC Utrecht 15/426M; IDIBAPS 2013/8436; Canton Zurich KEK-ZH 2015-0297)",
  "model training, redistribution with attribution",
  "USED as an outside test of the red cell model only (5 Dec 2026): dse_data = 182 grayscale brightfield images of healthy donors with per-cell masks (Discocyte 4,590 / Echinocyte 1,066 / Stomatocyte 369 files; 322 cells refer to images missing from the download); anemia_data = 79 images labelled only by group (control 37, sickle 24, thalassaemia 18), no per-cell shape labels, so it cannot train or test shape classes. No donor IDs. Result: model failed to transfer (see model card). Does NOT provide target cells or spherocytes.",
  "Makhro A, Hegemann I, Goede JS, van Wijk R, Mañú-Pereira M, Sadafi A, Marr C, Kaestner L, Bogdanova A. Red Blood Cell RedTell Dataset. Zenodo 10.5281/zenodo.7801430. CC BY 4.0",
  "Claude (search 5 Dec 2026)",
  "2026-12-05",
  "YES",
  "YES"
 ],
 [
  "erythrocytes_idb",
  "erythrocytesIDB (sickle cell disease smears, Cuba)",
  "https://doi.org/10.5281/zenodo.18299473",
  "CC BY-NC-ND 4.0",
  "NO",
  "NO",
  "none",
  "NOT CLEARED: non-commercial and no-derivatives terms conflict with publishing a trained model; classes are only circular/elongated/other; no ethics statement ('volunteer patients' only).",
  "",
  "Claude (search 5 Dec 2026)",
  "2026-12-05",
  "NO",
  "NO"
 ],
 [
  "bbbc041_malaria",
  "BBBC041 P. vivax infected blood smears (Broad)",
  "https://bbbc.broadinstitute.org/bbbc041",
  "CC BY-NC-SA 3.0",
  "NO",
  "NO",
  "none",
  "NOT CLEARED: non-commercial and share-alike terms conflict with releasing a model under the project's licences; no ethics statement on the page.",
  "",
  "Claude (search 5 Dec 2026)",
  "2026-12-05",
  "NO",
  "NO"
 ],
 [
  "nlm_malaria_thin",
  "NLM-Falciparum-Thin-Cell-Images",
  "https://lhncbc.nlm.nih.gov/LHC-research/LHC-projects/image-processing/malaria-datasheet.html",
  "NOT STATED",
  "NO",
  "NO",
  "none",
  "NOT CLEARED: the NLM pages read on 5 Dec 2026 state no licence or terms and no ethics statement. Do not use until the terms are found in writing.",
  "",
  "Claude (search 5 Dec 2026)",
  "2026-12-05",
  "NO",
  "NO"
 ],
 [
  "chula_rbc12",
  "Chula-RBC-12-Dataset (706 smear images, over 20,000 cells, 12 cell classes, point labels)",
  "https://doi.org/10.5281/zenodo.5656057",
  "Repository LICENSE = MIT (Chula PIC Lab, 2021); Zenodo says 'Other (Open)'; the paper (arXiv) is CC BY-NC-SA 4.0 (text only)",
  "PARTLY (GitHub LICENSE and README read 7 Dec 2026): MIT is a software licence and its text says 'Software'; README presents the repo as the dataset and asks for citation of arXiv:2012.01321",
  "NO (paper text supplied by the user contains no ethics-approval or consent statement)",
  "still NOT CLEARED. Likely fine for an outside TEST with citation once the authors confirm images + ethics; do not redistribute",
  "LEAD for an outside TEST only, pending the owner reading the GitHub LICENSE and the arXiv 2012.01321 data and ethics text. 640x480 images, Nikon DS-Fi2-L3 at 1000x (Chulalongkorn University, 2019). Stain and number of patients not on the page, so patient-level analysis is not possible until known. Classes: normal, macrocyte, microcyte, spherocyte, target cell, stomatocyte, ovalocyte, teardrop, burr cell, schistocyte, uncategorized, hypochromia. Would be the first source of target cells and spherocytes. 58 MB. 7 Dec 2026: labels are point labels (x, y, class 0-12; 13th class elliptocyte added Nov 2021), not boxes, so cells must be cropped around the point (paper used 72x72 on a black background, then 224). Paper reports 20,875 cells; 12 classes + elliptocyte. Next step: ask the authors (thanarat.c@chula.ac.th) to confirm images are covered by MIT and which ethics approval applies.",
  "Oxidation in Red Cell Disorders Research Unit & Chula PIC Lab; Naruenatthanaset et al., arXiv:2012.01321",
  "Claude (search)",
  "2026-12-07",
  "NO",
  "NO"
 ],
 [
  "tyas_rbcdataset",
  "RBCdataset: single red cells from thalassaemia smears (Tyas et al., Universitas Gadjah Mada; 7,108 cells, 9 classes incl. target cell 851 and spherocyte 562)",
  "https://doi.org/10.17632/rfdz6wfzn4.1",
  "CC BY 4.0",
  "YES (Mendeley record page, read 13 Dec 2026, version 1, 18 Jan 2022). The related ThalassemiaPBS record (gd9ysj73jd) names no licence and stays NOT CLEARED.",
  "NO (not stated on the Mendeley page or in the Data in Brief paper PMC8857444, read 13 Dec 2026)",
  "research experiment with attribution (CC BY 4.0); ethics gap disclosed; no model released from it",
  "Only 4 thalassaemia patients plus 1 healthy smear: patient-level splits are very small and a leave-one-patient-out test is the most that is possible; no clean outside test exists for target cells or spherocytes; Wright/Wright-Giemsa, Olympus CX21; Files list not shown on the page, file names unconfirmed. Also appears inside Saadallah Zenodo 14936017, whose merged licence label does not override the originals.",
  "Tyas DA, Ratnaningsih T, Harjoko A, Hartati S. RBCdataset. Mendeley Data V1, doi:10.17632/rfdz6wfzn4.1 (CC BY 4.0)",
  "owner request",
  "2026-12-13",
  "YES (owner's PC, 13 Dec 2026; not redistributed)",
  "YES: 7,108 cells in 9 zips, counts match the paper. Used only in the red cell v0.2.0 experiment. RESULT 13 Dec 2026 (red cell v0.2.0 phase 1, plan fixed beforehand): trained on one source and tested on the other, spherocyte and target cell did NOT transfer in both directions (spherocyte 0 of 2,000 and 0 of 559 found; target cell 0.5% and 59.6%); the 88.9% same-source figure leaks and is not evidence. No model released. See ml-training/RBC_V020_PLAN.md."
 ],
 [
  "hs_barcelona_mgg",
  "Hereditary spherocytosis MGG smears, Hospital Clinic Barcelona (186 images, 5 patients)",
  "https://doi.org/10.17632/c37wnbbd3c.1",
  "CC BY 4.0",
  "YES (Mendeley record page)",
  "NO (none on the record page)",
  "licence allows reuse with attribution; no labels",
  "NOT USABLE as a test now: the page describes no per-cell or per-image labels, no ethics text, and no file list. Would need expert annotation first. 2400x1800 JPG, Olympus BX43/DP73, 1000x, five patients.",
  "Hospital Clinic Barcelona core laboratory; Mendeley Data doi 10.17632/c37wnbbd3c.1",
  "Claude (search)",
  "2026-12-06",
  "NO",
  "NO"
 ],
 [
  "mll23_wbc",
  "MLL23 single-cell peripheral blood dataset (Boushehri et al., 41,621 cells, 18 classes)",
  "https://doi.org/10.5281/zenodo.14277609",
  "CC BY 4.0",
  "YES (Zenodo record page, read 7 Dec 2026: 'Creative Commons Attribution 4.0 International')",
  "YES (Sci Data 12:1773, 2025: 'Ethics approval was granted by the Ethics Committee of LMU Munich (reference number 25-0744)'; 'Informed consent was obtained indirectly at the time of routine collection for possible research')",
  "model training and testing, redistribution with attribution",
  "9.7 GB in 18 zips, download on demand, do not commit. Adult patients with many haematological diagnoses (disease-heavy: myeloblasts 8,606; hairy cells 3,265), so not a normal-cell set. 288x288 px TIFF, Pappenheim stain, Metafer scanner. No patient count on the paper page: assume no patient-level split until the paper's methods are read. Classes incl. promyelocyte, myelocyte, metamyelocyte, band, segmented, normoblast, myeloblast: covers every Acevedo group mismatch.",
  "Boushehri SS et al. A large expert-annotated single-cell peripheral blood dataset for hematological disease diagnostics. Sci Data 12, 1773 (2025); data doi 10.5281/zenodo.14277609. CC BY 4.0",
  "",
  "2026-12-07",
  "NO",
  "NO"
 ]
].map(r => Object.fromEntries(COLS.map((c, i) => [c, r[i]])));
  /* the page lists only the datasets this project used; the full record stays in this file and in ml-training/dataset_register.csv */
  const SEED_USED = new Set(["pbc", "elsafty_rbc", "bodzas_wbc", "park_multifocus_wbc", "ku_optofil_pbc", "mll23_wbc", "chula_rbc12", "tyas_rbcdataset", "redtell_rbc"]);
  const SEED = SEED_ALL.filter((r, i, all) => SEED_USED.has(r.dataset_id) && all.findIndex(x => x.dataset_id === r.dataset_id) === i);
  const noEthics = s => String(s || "").split(/(?<=[.;])\s+/).filter(x => !/ethic/i.test(x)).join(" ");
  const reg = () => { const r = BTI.store.get("datasetRegister", null); return r && r.length ? r : SEED.map(x => Object.assign({}, x)); };
  const q = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
  BTI.datasetRegisterCSV = rows => [COLS.join(",")].concat((rows || reg()).map(r => COLS.map(c => q(r[c])).join(","))).join("\n");

  /* ---------------- candidate annotations (from human corrections on the AI morphology page) ---------------- */
  BTI.candidateAnnotations = function () {
    const st = (BTI.getAIMorphRecord && BTI.getAIMorphRecord()) || {};
    return (st.dets || []).filter(d => d.source === "human" || d.status === "corrected" || d.status === "rejected" || d.status === "accepted").map(d => ({
      image: st.imageName || "", bbox_fraction: d.bbox, ai_original: d.orig ? d.orig.label : (d.source === "human" ? null : d.label), human_final: d.status === "rejected" ? "REJECTED (not a cell / artefact)" : d.label,
      human_status: d.status, added_by_human: d.source === "human", trained_model_label: d.trained ? d.trained.label : null,
      reviewer: d.reviewer || null, reviewed_at: d.reviewedAt || null, second_reviewer: d.second || null, annotation_status: d.second ? "second-reviewed" : "candidate (not verified)"
    }));
  };

  /* ---------------- page ---------------- */
  const S = { q: null, mode: "field", name: "", err: "" };
  function page(el) {
    const rows = reg(), cands = BTI.candidateAnnotations(), models = BTI.store.get("imageModels", []);
    el.innerHTML = `<div class="card"><h2 class="card-title">Research centre</h2><p class="mini">Tools that support building and governing a trained image or numeric model. Nothing on this page trains a model or makes a result clinically valid.</p></div>
    <div class="card"><div class="card-head"><h3 class="card-title">Image quality check</h3><span class="mini">before any model or AI sees an image</span></div>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="btn">Choose image<input type="file" id="rqFile" accept="image/*" hidden></label><label class="mini">Image type <select id="rqMode"><option value="field" ${S.mode === "field" ? "selected" : ""}>Whole field</option><option value="cell" ${S.mode === "cell" ? "selected" : ""}>Single-cell crop</option></select></label>${S.name ? `<span class="mini">${esc(S.name)}</span>` : ""}</div>
      ${S.err ? `<div class="alert warn"><b>Problem</b>${esc(S.err)}</div>` : ""}${S.q ? BTI.imageQualityHTML(S.q) : ""}</div>
    <div class="card"><div class="card-head"><h3 class="card-title">Dataset register</h3><span class="mini">provenance and licence record — same columns as <code>ml-training/dataset_register.csv</code></span></div>
      <p class="mini">Open each dataset page, read the licence, then set the check to YES. The training scripts skip any dataset whose licence is not verified.</p>
      <div class="table-wrap"><table><thead><tr><th>Dataset</th><th>Licence</th><th>Licence verified</th><th>Restrictions</th><th>Attribution text</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><b>${esc(r.name)}</b><div class="mini">${/^https?:/.test(r.source_url_or_doi) ? `<a href="${esc(r.source_url_or_doi)}" target="_blank" rel="noopener">${esc(r.source_url_or_doi)}</a>` : esc(r.source_url_or_doi)}</div></td><td>${esc(r.licence)}</td><td><select data-rg="${i}|licence_verified"><option ${r.licence_verified === "YES" ? "" : "selected"}>NO</option><option ${r.licence_verified === "YES" ? "selected" : ""}>YES</option></select></td><td class="mini">${esc(noEthics(r.restrictions))}</td><td><input data-rg="${i}|attribution_text" value="${esc(r.attribution_text)}" placeholder="citation to reproduce"></td></tr>`).join("")}</tbody></table></div>
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="rgCsv">Download register (CSV)</button><button class="btn ghost" id="rgReset">Reset to defaults</button></div></div>
    <div class="card"><div class="card-head"><h3 class="card-title">Candidate annotations</h3><span class="mini">${cands.length} from AI morphology review</span></div>
      <p class="mini">Corrections you make on the AI morphology page are <b>candidates</b>, never verified labels. For use as training data they need a second reviewer, a new versioned training run and a comparison against the current model.</p>
      ${cands.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>AI original</th><th>Human final</th><th>Status</th></tr></thead><tbody>${cands.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.ai_original == null ? "— (added by hand)" : c.ai_original)}</td><td>${esc(c.human_final)}</td><td class="mini">${esc(c.annotation_status)}</td></tr>`).join("")}</tbody></table></div><div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="caJson">Export candidates (JSON)</button></div>` : `<p class="mini">None yet — review detections on the AI morphology page.</p>`}</div>
    <div class="card"><div class="card-head"><h3 class="card-title">Trained image model history</h3><span class="mini">recorded each time a model server is connected</span></div>
      ${models.length ? `<div class="table-wrap"><table><thead><tr><th>Model</th><th>Version</th><th>Status stated by the model card</th><th>Connected</th></tr></thead><tbody>${models.slice().reverse().map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.version)}</td><td>${esc(m.status)}</td><td class="mini">${new Date(m.at).toLocaleString("en-GB")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="mini">No model server connected yet (AI morphology → Trained image model).</p>`}</div>
    <div class="card"><div class="card-head"><h3 class="card-title">Numeric model dataset template</h3></div><p class="mini">A CSV skeleton for the ML engine (Engines &amp; library → ML). The <code>Diagnosis</code> column must come from an independent reference standard (iron studies, HbA2/HPLC, DNA) — <b>not</b> from CBC formulas you are trying to validate. Add a <code>PatientID</code> column and choose it as the group column so no patient appears in both train and test.</p><button class="btn" id="tplCsv">Download template (CSV)</button></div>`;
    $("#rqMode", el).onchange = e => { S.mode = e.target.value; };
    $("#rqFile", el).onchange = e => { const f = e.target.files[0]; if (!f) return; const url = URL.createObjectURL(f), img = new Image(); img.onload = () => { try { S.q = BTI.imageQuality(img, S.mode); S.name = f.name; S.err = ""; BTI.audit("image.quality", f.name + ": " + S.q.overall); } catch (x) { S.err = x.message; } URL.revokeObjectURL(url); page(el); }; img.onerror = () => { S.err = "Could not read that image."; URL.revokeObjectURL(url); page(el); }; img.src = url; };
    el.querySelectorAll("[data-rg]").forEach(i => i.onchange = () => { const [n, k] = i.dataset.rg.split("|"), r = reg(); r[+n][k] = i.value; if (/verified|checked/.test(k)) r[+n].date_checked = new Date().toISOString().slice(0, 10); BTI.store.set("datasetRegister", r); BTI.audit("datasetRegister.edit", r[+n].dataset_id + " " + k + "=" + i.value); });
    $("#rgCsv", el).onclick = () => BTI.util.download("dataset_register.csv", BTI.datasetRegisterCSV(), "text/csv");
    $("#rgReset", el).onclick = () => { if (confirm("Reset the register to the default entries?")) { BTI.store.del("datasetRegister"); page(el); } };
    const cj = $("#caJson", el); if (cj) cj.onclick = () => BTI.util.download("candidate_annotations.json", JSON.stringify({ exported: new Date().toISOString(), software: BTI.VERSION, note: "Candidate annotations — not verified labels. Require second review before any training use.", items: BTI.candidateAnnotations() }, null, 2), "application/json");
    $("#tplCsv", el).onclick = () => BTI.util.download("numeric_model_template.csv", "PatientID,Age,Sex,Hb,RBC,Hct,MCV,MCH,MCHC,RDW,WBC,Plt,Ferritin,Iron,TIBC,HbA2,HbF,Diagnosis\nP001,34,F,9.2,5.6,0.30,65,19,29,17,7.5,280,12,,,,,reference_diagnosis_here\n", "text/csv");
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("research", "Research centre", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
