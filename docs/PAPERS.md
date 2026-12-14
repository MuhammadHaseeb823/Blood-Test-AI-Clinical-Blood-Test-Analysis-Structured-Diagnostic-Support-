# Paper outlines and honest readiness

The number of realistic papers (4-6 now, 7-8 over time) is an estimate from a review, not a measured fact. Each paper needs its own question, method and contribution.

| # | Working title | Question | In the repo now | Missing | Guideline | Readiness |
|---|---|---|---|---|---|---|
| 1 | Blood Test Insight: a modular multi-engine haematology research platform | Can separate engines be integrated reproducibly without hiding disagreement? | Architecture, 240 checks, fusion, audit | Independent review; user evaluation | none specific (software paper) | Closest |
| 2 | WBC classification with patient-level splits: does higher accuracy mean better rare-class results? | Accuracy vs macro-F1 vs rare classes | Two models, cards, v0.3.0 comparison, Acevedo test of v0.2.0 | External test of v0.3.0; per-image predictions for paired analysis; expert labels | TRIPOD+AI / CLAIM 2024 | Needs external test |
| 3 | RBC shape classification and why internal accuracy is not enough | Does a slide-split model transfer? | 97.9% internal; RedTell failure | A stained outside set; multi-expert labels | CLAIM 2024 | Needs external test (negative result is publishable) |
| 4 | Explainable multi-engine interpretation | Does evidence-line fusion improve traceability? | Fusion engine | Blinded expert evaluation set | STARD-AI / DECIDE-AI | Needs new data |
| 5 | Multimodal CBC plus film | Does combining help? | None | Paired CBC and images | TRIPOD+AI | Needs new data |
| 6 | Laboratory QC and verification framework | Better traceability? | QC, verification modules | Real laboratory evaluation | none specific | Needs lab |
| 7 | Longitudinal CBC | Do trends add value? | Trend tools | Longitudinal dataset with outcomes | TRIPOD+AI | Needs new data |
| 8 | Human-AI collaboration | Does AI help readers? | Reader-study tool | A reader study | DECIDE-AI | Needs study |

Start with 1, 2 and 3. A clinical co-investigator and a statistician are strongly advised for 2 and 3.

## Current set of drafts (updated 13 Dec 2026: consolidated for quality)
Drafted as documents (in the author's Claude Docs account, not yet in the repository). Papers 2 to 5 of the 12 Dec set were consolidated: the formula/rule/reference audit and the evidence-fusion design are now sections 7 and 8 of the platform paper. The two older split drafts are kept unchanged and are not for submission.
1. **White cell paper (flagship):** Pre-registered outside testing of open-data white cell classifiers: what held up and what did not. Two figures at 300 dpi in `docs/figures/` (`tools/make-wbc-figures.py`). Now includes the clean Bodzas test (13 Dec 2026), where v0.5.0 was not shown better than v0.4.0.
2. **Platform:** Blood Test Insight and ClinQC Pro: open, transparent software for haematology teaching and quality control. Now also covers the audited formula, rule and reference engines and the evidence-fusion and answer-checking layer.
3. **Red cell shape classifiers:** Red cell shape classifiers did not transfer between open datasets: two pre-registered tests (the shape model on RedTell, and the spherocyte and target-cell experiment on Tyas and Chula). Figures at 300 dpi are in `docs/figures/` (`tools/make-rbc-figures.py`).
4. **Morphology (on hold):** Morphology in Blood Test Insight: protocols, human-reviewed image suggestions and a blood film pipeline. The spherocyte and target-cell experiment (13 Dec 2026) did not meet its pre-registered rule, so there is no model to report; at most a short negative-result report. Platelets: no cleared dataset.
Kept, not for submission: Auditable formula, rule and reference-interval engines (merged into paper 2); Combining rules, statistical models and AI explanations (merged into paper 2).

ClinQC Pro's biochemistry simulation study is already published (Tariq et al., Br J Biomed Sci 2026;83:17568, doi 10.3389/bjbs.2026.17568); papers 2 to 5 cite it and describe only what was added afterwards.
