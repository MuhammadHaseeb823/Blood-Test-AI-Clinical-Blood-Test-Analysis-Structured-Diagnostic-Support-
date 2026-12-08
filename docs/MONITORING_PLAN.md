# Monitoring plan for deployed models (proposal)

Applies only if a model is used beyond research. All numbers are **proposals** to be agreed with a clinical lead and statistician.

| What | How | Proposed trigger |
|---|---|---|
| Referral rate | Share of cells below the model's threshold, weekly | Change of more than 10 points from the validation rate |
| Confidence drift | Population stability index (PSI) of top-probability distribution against a reference set (Experiments page) | PSI above 0.2 investigate; above 0.25 pause |
| Class mix | Share of each predicted class per month | A class vanishes or doubles |
| Input quality | Share of images failing the quality check | Rise of 10 points |
| Reviewer disagreement | Share of model labels changed by a human reviewer | Above agreed limit |

**Review:** monthly by a named reviewer; log in the experiment log.
**Withdraw a model** if a trigger persists, a safety event occurs, an outside test fails (as the red cell model did on RedTell), or the source data licence changes.
**Not covered:** these checks detect change; they do not show correctness. Labels from reviewers are needed for accuracy.
