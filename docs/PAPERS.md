# Paper outlines and honest readiness

The number of realistic papers (4-6 now, 7-8 over time) is an estimate from a review, not a measured fact. Each paper needs its own question, method and contribution.

| # | Working title | Question | In the repo now | Missing | Guideline | Readiness |
|---|---|---|---|---|---|---|
| 1 | Blood Test Insight: a modular multi-engine haematology research platform | Can separate engines be integrated reproducibly without hiding disagreement? | Architecture, 210 checks, fusion, audit | Independent review; user evaluation | none specific (software paper) | Closest |
| 2 | WBC classification with patient-level splits: does higher accuracy mean better rare-class results? | Accuracy vs macro-F1 vs rare classes | Two models, cards, v0.3.0 comparison, Acevedo test of v0.2.0 | External test of v0.3.0; per-image predictions for paired analysis; expert labels | TRIPOD+AI / CLAIM 2024 | Needs external test |
| 3 | RBC shape classification and why internal accuracy is not enough | Does a slide-split model transfer? | 97.9% internal; RedTell failure | A stained outside set; multi-expert labels | CLAIM 2024 | Needs external test (negative result is publishable) |
| 4 | Explainable multi-engine interpretation | Does evidence-line fusion improve traceability? | Fusion engine | Blinded expert evaluation set | STARD-AI / DECIDE-AI | Needs new data |
| 5 | Multimodal CBC plus film | Does combining help? | None | Paired CBC and images | TRIPOD+AI | Needs new data |
| 6 | Laboratory QC and verification framework | Better traceability? | QC, verification modules | Real laboratory evaluation | none specific | Needs lab |
| 7 | Longitudinal CBC | Do trends add value? | Trend tools | Longitudinal dataset with outcomes | TRIPOD+AI | Needs new data |
| 8 | Human-AI collaboration | Does AI help readers? | Reader-study tool | A reader study | DECIDE-AI | Needs study |

Start with 1, 2 and 3. A clinical co-investigator and a statistician are strongly advised for 2 and 3.

## Current set of drafts (12 Dec 2026)
Drafted as documents (in the author's Claude Docs account, not yet in the repository): 
1. Pre-registered outside testing of open-data white cell classifiers (covers rows 2 and 3 above in one paper: outside tests, negative results included).
2. Blood Test Insight and ClinQC Pro: open, transparent software for haematology teaching and quality control (overview, bridge, verification, audit).
3. Auditable formula, rule and reference-interval engines for haematology teaching software (arithmetic audit, evidence register, AneRBC flag check).
4. Morphology in Blood Test Insight: protocols, human-reviewed image suggestions and a blood film pipeline.
5. Combining rules, statistical models and AI explanations without hiding disagreement (design and verification; the blinded expert evaluation in row 4 above is still to be done).

ClinQC Pro's biochemistry simulation study is already published (Tariq et al., Br J Biomed Sci 2026;83:17568, doi 10.3389/bjbs.2026.17568); papers 2 to 5 cite it and describe only what was added afterwards. Antimicrobial-resistance features added after that publication are not in the repository version used for the drafts and still need to be described.
