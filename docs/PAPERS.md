# Paper outlines and honest readiness

The number of realistic papers (4-6 now, 7-8 over time) is an estimate from a review, not a measured fact. Each paper needs its own question, method and contribution.

| # | Working title | Question | In the repo now | Missing | Guideline | Readiness |
|---|---|---|---|---|---|---|
| 1 | Blood Test Insight: a modular multi-engine haematology research platform | Can separate engines be integrated reproducibly without hiding disagreement? | Architecture, 194 checks, fusion, audit | Independent review; user evaluation | none specific (software paper) | Closest |
| 2 | WBC classification with patient-level splits: does higher accuracy mean better rare-class results? | Accuracy vs macro-F1 vs rare classes | Two models, cards, v0.3.0 comparison, Acevedo test of v0.2.0 | External test of v0.3.0; per-image predictions for paired analysis; expert labels | TRIPOD+AI / CLAIM 2024 | Needs external test |
| 3 | RBC shape classification and why internal accuracy is not enough | Does a slide-split model transfer? | 97.9% internal; RedTell failure | A stained outside set; multi-expert labels | CLAIM 2024 | Needs external test (negative result is publishable) |
| 4 | Explainable multi-engine interpretation | Does evidence-line fusion improve traceability? | Fusion engine | Blinded expert evaluation set | STARD-AI / DECIDE-AI | Needs new data |
| 5 | Multimodal CBC plus film | Does combining help? | None | Paired CBC and images | TRIPOD+AI | Needs new data |
| 6 | Laboratory QC and verification framework | Better traceability? | QC, verification modules | Real laboratory evaluation | none specific | Needs lab |
| 7 | Longitudinal CBC | Do trends add value? | Trend tools | Longitudinal dataset with outcomes | TRIPOD+AI | Needs new data |
| 8 | Human-AI collaboration | Does AI help readers? | Reader-study tool | A reader study | DECIDE-AI | Needs study |

Start with 1, 2 and 3. A clinical co-investigator and a statistician are strongly advised for 2 and 3.
