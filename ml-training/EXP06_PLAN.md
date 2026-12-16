# EXP-06 plan: does a lineage-aware (hierarchical) loss help?

Fixed on 16 December 2026, before any hierarchical model was trained. Research only; not clinically validated.

## Question
Cells belong to lineages (a metamyelocyte is nearer a myelocyte than a lymphocyte). The usual loss treats every wrong class as equally wrong. If the model is also taught to get the lineage right, do its outside scores improve?

## What is run
- **Recipe:** exactly the v0.5.0 recipe (same training list, manifest SHA-256 `b98910b1...eb7713`; EfficientNet-B0, strong augmentation, class-weighted loss, up to 12 epochs, early stopping on the usual validation loss) plus one extra term: `loss = class loss + 0.5 x lineage loss`. The lineage loss is the negative log of the probability the model gives to the true cell's lineage group (the 13 class probabilities summed within each group). No change to the model, its outputs or the ONNX file (`train_classifier.py --hier-lambda 0.5`; 0 reproduces every earlier run).
- **Lineage groups (fixed now, by cell lineage; to be reviewed by the haematologists among the authors, not changed after results):** mature granulocytes (band neutrophil, segmented neutrophil, eosinophil, basophil); immature granulocytes (metamyelocyte, myelocyte); lymphoid (lymphocyte, reactive lymphocyte); monocyte; blast; erythroid (erythroblast); platelet (giant platelet, platelet cluster).
- **Seeds:** 42, 1, 2 (three new models, about 1.5 hours each on a Kaggle GPU). Compared with the v0.5.0 recipe seeds of EXP-03 (Acevedo macro-sensitivity 0.8438, 0.7869, 0.8135; mean 0.8147; mean neutrophil 95.7%).
- Scored on **Acevedo only** with `exp02_eval.py` (Park is training data).

## Rule (fixed now)
The lineage loss is called **helpful** only if all hold:
1. mean macro-sensitivity over the three seeds is above 0.8147;
2. higher than the v0.5.0 recipe with the same seed in at least 2 of 3 seeds;
3. harm check: mean Acevedo neutrophil sensitivity not more than 5 points below 95.7%.
Otherwise: **not shown helpful**. The weight 0.5 and the groups are not tuned.

## Reported with no pass bar
Per-group sensitivity, raw accuracy, referral at 0.70, internal test metrics, seed spread.

## Limits
Acevedo is not a clean test and has been used for several comparisons (exploratory). The grouping is one choice among several. A band neutrophil and a metamyelocyte fall in different groups, so the loss pushes those apart, which may or may not match what a haematologist wants. The clean Bodzas result is unaffected.
