# EXP-08 result: do red cell shapes transfer between laboratories? (Tyas, Chula, Elsafty)

Run on Kaggle 17 Dec 2026 following the rule in `EXP08_PLAN.md` (fixed before any model was trained). All 18 runs finished: two arms (colour, grey-scale) x three held-out sources x seeds 42, 1, 2. Data: `external_results/exp08/` (predictions, summary, build report, colour-only checks, crop manifest SHA-256 `deaf78d9...c3653`). Same preprocessing for every source (padded to a square, 96 pixels). Research only; nothing goes into the app.

## Outcome: THE RULE WAS NOT MET FOR ANY OF THE SIX CLASSES. None transfers between laboratories.

Final labels from the fixed rule: normal, ovalocyte, teardrop, burr cell, fragmented/schistocyte and stomatocyte are each **"does not transfer"**.

## Sensitivity on the held-out source (mean of three seeds, range in brackets; passes = seeds out of 3 meeting sensitivity >= 0.60 and Wilson lower bound > 0.50)
| Class | Held-out source (n) | Colour | Grey-scale |
|---|---|---|---|
| normal | Chula (2,000) | 0.75 (0.71-0.79) 3/3 | 0.74 (0.69-0.82) 3/3 |
| normal | Elsafty (2,000) | 0.67 (0.60-0.81) 2/3 | 0.31 (0.29-0.33) 0/3 |
| normal | Tyas (1,426) | 0.27 (0.04-0.65) 1/3 | 0.02 (0.00-0.06) 0/3 |
| ovalocyte | Chula (1,749) | 0.81 (0.79-0.83) 3/3 | 0.77 (0.74-0.82) 3/3 |
| ovalocyte | Elsafty (2,000) | 0.36 (0.35-0.37) 0/3 | 0.31 (0.18-0.45) 0/3 |
| ovalocyte | Tyas (1,211) | 0.31 (0.14-0.42) 0/3 | 0.32 (0.01-0.58) 0/3 |
| teardrop | Chula (261) | 0.57 (0.55-0.61) 1/3 | 0.67 (0.65-0.68) 3/3 |
| teardrop | Elsafty (2,000) | 0.22 (0.13-0.28) 0/3 | 0.68 (0.35-0.88) 2/3 |
| teardrop | Tyas (2,000) | 0.55 (0.31-0.69) 2/3 | 0.49 (0.36-0.59) 0/3 |
| burr cell | Chula (642) | 0.74 (0.68-0.82) 3/3 | 0.75 (0.67-0.81) 3/3 |
| burr cell | Elsafty (2,000) | 0.17 (0.07-0.29) 0/3 | 0.29 (0.24-0.36) 0/3 |
| fragmented | Chula (766) | 0.40 (0.32-0.46) 0/3 | 0.37 (0.31-0.40) 0/3 |
| fragmented | Elsafty (2,000) | 0.87 (0.66-1.00) 3/3 | 0.65 (0.43-0.89) 2/3 |
| stomatocyte | Chula (1,628) | 0.00 (0.00-0.00) 0/3 | 0.03 (0.00-0.09) 0/3 |
| stomatocyte | Tyas (382) | 0.45 (0.13-0.65) 1/3 | 0.02 (0.00-0.04) 0/3 |

Colour-only check on each source (scaled features): Tyas 0.79 against 0.39 majority (**possibly colour-driven**), Chula 0.51 against 0.42 (not strongly), Elsafty 0.29 against 0.29 (colour carries nothing).

## How to read it
- **One direction partly works:** when Chula is the held-out source, normal (0.75), ovalocyte (0.81) and burr cell (0.74) pass in both arms. Those three classes pass there, but fail when Elsafty or Tyas is held out, so they do not transfer under the rule.
- **Most directions fail, and by a lot.** Holding out Tyas or Elsafty gives near-zero or unstable sensitivity for most classes (for example normal on Tyas 0.04 to 0.65 across seeds). Models trained on two laboratories do not recognise the same shapes in a third.
- **Seeds disagree widely** (fragmented on Elsafty in colour: 0.66, 0.94, 1.00), as found for the white cell models.
- **Not a colour effect alone:** the grey-scale arm is not systematically worse; results fail in both arms. Tyas is the one source where colour alone separates the classes, so its results carry that flag.
- **Stomatocyte on Chula is about zero** in all runs: the three sources' stomatocyte labels do not look alike to the model. This may reflect differing label definitions between the datasets' authors; not tested here.
- **Fragmented cells** were recognised on Elsafty (a single class with distinct features) but only about 40% on Chula (766 cells): the pass in one direction did not repeat in the other.

## Limits
Three seeds; one setting, no tuning; crop framing differs between sources (Elsafty tight boxes, Chula windows around points); image-level intervals are narrower than the true uncertainty (Tyas has no patient IDs; Chula is grouped by smear image); disease context differs (myelofibrosis in Elsafty, thalassaemia in Tyas); labels are the authors' and may follow different definitions. Spherocyte and target cell are untested. The result supports a plain statement: with these open data, red cell shape recognition did not transfer between laboratories, which matches the red cell paper's earlier negative findings.
