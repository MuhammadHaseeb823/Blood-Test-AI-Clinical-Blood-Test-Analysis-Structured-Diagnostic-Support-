# EXP-07 plan: does self-supervised pre-training on the training cells help?

Fixed on 16 December 2026, before any pre-training was run. Research only; not clinically validated.

## Question
Instead of starting from generic ImageNet photographs, can the backbone first learn from the cell images themselves (without labels) and then be fine-tuned, giving better outside scores?

## What is run
- **Pre-training (`ssl_pretrain.py`):** SimCLR-style contrastive learning. The EfficientNet-B0 backbone starts from the ImageNet weights (domain-adaptive pre-training, not from scratch); two random views of each cell image are made (crop, flips, rotation, strong colour jitter, grey-scale, blur); the loss pulls the two views together and pushes other images apart (temperature 0.2, batch 256, AdamW lr 3e-4, 30 epochs, 96 x 96 pixels, mixed precision, seed 42). **Only the training-split images of the v0.5.0 list are used and no label is read.** Validation and test images are never read. One pre-training run.
- **Fine-tuning:** the v0.5.0 recipe (same list, `b98910b1...eb7713`, strong augmentation, class-weighted loss, up to 12 epochs, early stopping) starting from the pre-trained backbone (`train_classifier.py --init-backbone`), seeds **42, 1 and 2** (about 1.5 hours each).
- Scored on **Acevedo only** with `exp02_eval.py`, and compared with the v0.5.0 recipe seeds of EXP-03 (macro-sensitivity 0.8438, 0.7869, 0.8135; mean 0.8147; mean neutrophil 95.7%).

## Rule (fixed now)
Self-supervised pre-training is called **helpful** only if all hold:
1. mean macro-sensitivity over the three seeds is above 0.8147;
2. higher than the ImageNet-start recipe with the same seed in at least 2 of 3 seeds;
3. harm check: mean Acevedo neutrophil sensitivity not more than 5 points below 95.7%.
Otherwise: **not shown helpful**. The pre-training settings above are not tuned after seeing results.

## Reported with no pass bar
The pre-training loss curve, per-group sensitivity, raw accuracy, referral at 0.70, internal test metrics, seed spread.

## Limits
One pre-training run, so its own variability is not measured; the three seeds vary only the fine-tuning. Only about 50,000 training images (the same data the model sees anyway), so the gain, if any, is expected to be small. Acevedo is not a clean test and has been used for several comparisons (exploratory). Pre-training and fine-tuning must run in the same Kaggle session unless the backbone file is saved and re-attached.

## Log
- **Pre-training done (Kaggle, 17 Dec 2026):** 30 epochs, 50,820 training images, about 200 seconds per epoch (100 minutes), on a Tesla T4; settings exactly as above. Contrastive loss 3.67 (epoch 1) to 1.90 (epoch 30), still falling slowly at the end; the plan fixes 30 epochs and it was not extended. Manifest SHA-256 `b98910b1...eb7713` confirmed. Backbone kept at `experiments/exp07/ssl_backbone.pt` (SHA-256 `f6d59a60...cc2b5`); config and loss history in `external_results/exp07/ssl_config.json`. Fine-tuning (3 seeds) is the part that is scored; it has not been reported yet.
- **Fine-tuning, seed 42 (17 Dec 2026), partial result only:** Acevedo macro-sensitivity 0.771 against 0.844 for the ImageNet-start v0.5.0 recipe with the same seed (raw accuracy 81.2% against 86.3%); basophils 0.73, monocytes 0.55, lymphocytes 0.78 were the weak groups, erythroblasts (0.69) and immature granulocytes (0.75) were higher. Internal test 91.4%, macro-F1 0.813, ECE 0.024 (the lowest ECE of any run so far). Seeds 1 and 2 are still running; **no conclusion until all three are scored**, by the rule above. Files: `external_results/exp07/ssl_s42_*`, model in `experiments/exp07/`.
- **Fine-tuning, seed 1 (17 Dec 2026), partial result:** Acevedo macro-sensitivity 0.821 against 0.787 for the ImageNet-start recipe with seed 1 (raw accuracy 80.8% against 79.5%); lymphocytes 0.962, basophils 0.984, erythroblasts 0.660 and monocytes 0.799 were higher, neutrophils lower (0.892) and immature granulocytes weak (0.454). Internal test 92.1%, macro-F1 0.813, ECE 0.025. With seed 42 (0.771, lower) the self-supervised start has won 1 of 2 seeds; seed 2 is still running. For the rule to be met seed 2 would need macro-sensitivity above 0.852 and neutrophils at or above 0.922. **No conclusion until seed 2 is scored.**
- **Fine-tuning, seed 2 (17 Dec 2026), final:** Acevedo macro-sensitivity 0.780 against 0.814 for the ImageNet-start recipe with seed 2 (raw accuracy 82.2% against 82.7%); neutrophils 0.961. Internal test 91.3%, macro-F1 0.801, ECE 0.023. **All three seeds scored: the rule was not met** (mean 0.791 against 0.8147; higher than v0.5.0 in 1 of 3 seeds). See `EXP07_RESULT.md`.
