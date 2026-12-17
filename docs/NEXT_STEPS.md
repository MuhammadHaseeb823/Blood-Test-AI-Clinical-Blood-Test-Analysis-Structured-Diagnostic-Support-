# Next steps and what is deliberately not claimed

Status date: 14 December 2026, app version 3.11.0. This is a plan, not a record of work done. Nothing below is implemented unless [FEATURE_STATUS.md](FEATURE_STATUS.md) says so.

Two outside reviews of the project (one on the machine-learning plan, one on the whole app) were read while writing this. Their scores and any numbers they quote are not used anywhere in the papers or the app; every number here comes from this repository's own results. Their suggestions are listed as ideas to test, each with the test that would show whether it helps.

## Machine learning: the main problem is transfer between sources
The records show models that do well on their own source and drop on others (white cell v0.4.0 and v0.5.0 swap places between the Acevedo and Bodzas outside sets; the red cell shape model failed RedTell; the two red cell experiment models did not transfer between Tyas and Chula). So the next work is about robustness, not about adding more models.

Ideas, in the order they would be tried. Each would be pre-registered (plan fixed before running) and judged on untouched outside sets:

| ID | Question | Comparison |
|---|---|---|
| EXP-01 | Does stain, focus and resolution augmentation help on other sources? | current EfficientNet-B0 against the same model with stronger, biologically plausible augmentation. **Plan fixed and script written (EXP01_PLAN.md); not yet run.** |
| EXP-02 | Does self-supervised pre-training on unlabelled images help? | supervised only against pre-trained then fine-tuned (needs permission to use the unlabelled images) |
| EXP-03 | Does a hierarchy (cell family, then type, then maturity) help? | flat 13 classes against hierarchical |
| EXP-04 | Does a calibrated ensemble that can abstain help? | single models against an ensemble, judged on outside data |
| EXP-05 | Do expert-reviewed uncertain cells help more than random ones? | random selection against uncertainty-ranked selection |

For each: macro-F1, per-class recall and precision, confusion matrix, calibration, share of cells the model abstains on, accuracy by image source, and the false blast rate. Failures are reported, as before.

Rules that stay in force: never treat model output as ground truth; synthetic images stay out of every test set; a dataset is used only after its licence, ethics statement and permission for model release are checked (the dataset register keeps that record).

## Software
- **Dashboard.** The abnormal rate now counts only analyses that were assessed against a reference profile and shows how many were not. Configurable dashboard cards are not built.
- **Integrated view.** An evidence map (finding, support, competing explanations, missing information, human review) now exists as a tab; it restates the table and adds no new claim.
- **Reports.** A basic report template now exists (laboratory name, logo, header and footer, signature line, accent colour, saved-version log, applied to the preview, print and Word). Per-laboratory template sets, QR verification, digital signatures and comparison with a previous report are not built.
- **Morphology.** A larger annotation workspace (zoom, select, compare person with model) is not built.
- **Literature retrieval.** The AI checks its answers against local knowledge cards, not a live literature or guideline search. Adding one needs a maintained source and review.
- **Security.** Patient records are stored in this browser. Real use with patient data would need a server-side database, encryption, multi-factor sign-in, backups and a UK GDPR assessment. None of that exists. Do not use real patient data.
- **Tests.** 242 automated checks pass and show the software behaves as written. They do not show clinical accuracy. Browser tests exist but are run separately.

## Clinical validation
Not started. All clinical rule-register entries are unreviewed, reference intervals are illustrative, and the models are research only. The app is a research and education tool.

## Where the machine-learning work stands (17 Dec 2026)
The table above is the original idea list; the experiments actually run are numbered differently and are recorded in `ml-training/` (plan, rule and result files, `EXP01` to `EXP08`). Summary, all exploratory unless stated:
- **Robust augmentation (EXP-01, EXP-02):** a first gain did not repeat over three seeds; rule not met.
- **v0.5.0 recipe over three seeds (EXP-03):** modest Acevedo advantage; the clean Bodzas result (v0.4.0 better) is unchanged.
- **Ensemble (EXP-04):** rule met on Acevedo. **Lineage-aware loss (EXP-06):** rule met on Acevedo, one seed drives much of it; a lead only.
- **Confidence flag and conformal sets (EXP-05):** rule not met (non-white-cell images still got confident answers; coverage fell short on Park).
- **Self-supervised start (EXP-07):** rule not met.
- **Red cell shapes across Tyas, Chula and Elsafty (EXP-08):** no class transferred.
- Not run, by owner decision: repeating the lineage loss on the v0.4.0 list (EXP-09).
No further training or testing is planned. The released models and the default (v0.4.0) are unchanged. What is still not built is not a training task: a live literature search, a server-side backend with proper security, and a clinical validation.

## To do when the papers are next updated (noted 17 Dec 2026) - DONE 17 Dec 2026, papers updated in Claude Docs (not stored in this repository)
- Name the compute platforms in the Methods and Acknowledgements: training and scoring ran on Kaggle notebooks (GPU), and on Google Colab if it is used for any run. Cite or acknowledge each according to its own terms of use; the platform's name and the GPU type reported in the run log go in the paper's reproducibility paragraph.
- List every look at Acevedo (EXP-01 to EXP-07 and the earlier tests) as exploratory, with the pass rule written before each run and the result, whether met or not.
- Add the lineage-loss (EXP-06), ensemble (EXP-04) and confidence (EXP-05) results, and the self-supervised result (EXP-07, rule not met), in the same honest form: Acevedo only, not a clean test.
