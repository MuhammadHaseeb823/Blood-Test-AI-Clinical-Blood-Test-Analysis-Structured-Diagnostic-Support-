#!/usr/bin/env python3
"""EXPLORATORY analysis (not pre-registered) of the saved Bodzas probabilities: can confidence tell right answers from wrong ones, and what does
split-conformal prediction give when the calibration half comes from the SAME laboratory? Needs only numpy; runs in seconds.
  python selective_analysis.py            -> writes external_results/bodzas_selective_analysis.json
Limits: image-level (no patient IDs); both halves are Bodzas, so this does NOT show that a threshold fitted on one laboratory works on another
(that needs the models' internal probabilities, which are not stored). Research only."""
import json
from pathlib import Path
import numpy as np
import test_bodzas as TB

HERE = Path(__file__).parent / "external_results"


def auroc(score, pos):
    """P(score of a random positive > score of a random negative); ties count half. Rank-based, no sklearn."""
    s = np.asarray(score, float); y = np.asarray(pos, bool); n1, n0 = int(y.sum()), int((~y).sum())
    if n1 == 0 or n0 == 0: return None
    order = s.argsort(kind="mergesort"); r = np.empty(len(s)); sorted_s = s[order]; i = 0; ranks = np.empty(len(s))
    while i < len(s):
        j = i
        while j + 1 < len(s) and sorted_s[j + 1] == sorted_s[i]: j += 1
        ranks[i:j + 1] = (i + j) / 2 + 1; i = j + 1
    r[order] = ranks
    return float((r[y].sum() - n1 * (n1 + 1) / 2) / (n1 * n0))


def group_probs(P, names):
    return np.stack([P[:, [TB.CLASSES.index(c) for c in TB.GROUPS[g]]].sum(1) for g in names], 1)


def analyse(P, grp, seed=0, alpha=0.10):
    names = list(TB.GROUPS); top = P.argmax(1); ok = np.array([TB.CLASSES[t] in TB.GROUPS[g] for t, g in zip(top, grp)])
    conf = P.max(1); ent = -(P * np.log(np.clip(P, 1e-12, 1))).sum(1); srt = np.sort(P, 1); margin = srt[:, -1] - srt[:, -2]
    out = {"n": int(len(ok)), "accuracy": round(float(ok.mean()), 4),
           "auroc_right_vs_wrong": {"max_probability": round(auroc(conf, ok), 4), "negative_entropy": round(auroc(-ent, ok), 4), "top2_margin": round(auroc(margin, ok), 4)}}
    order = np.argsort(-conf); rc = {}
    for cov in (1.0, 0.9, 0.8, 0.7, 0.5):
        k = int(round(cov * len(ok))); rc[str(cov)] = round(float(ok[order[:k]].mean()), 4)
    out["accuracy_when_keeping_most_confident_share"] = rc
    G = group_probs(P, names); gi = {g: i for i, g in enumerate(names)}; t = np.array([gi[g] for g in grp])
    rng = np.random.default_rng(seed); idx = rng.permutation(len(ok)); cal, tst = idx[: len(idx) // 2], idx[len(idx) // 2:]
    score = 1 - G[np.arange(len(ok)), t]
    n = len(cal); q = np.quantile(score[cal], min(1.0, np.ceil((n + 1) * (1 - alpha)) / n), method="higher")
    sets = G[tst] >= 1 - q; cover = sets[np.arange(len(tst)), t[tst]]
    out["conformal_same_lab"] = {"alpha": alpha, "calibration_images": int(n), "test_images": int(len(tst)), "coverage_on_test_half": round(float(cover.mean()), 4),
                                 "mean_set_size": round(float(sets.sum(1).mean()), 3), "share_with_single_group": round(float((sets.sum(1) == 1).mean()), 4),
                                 "share_empty_set": round(float((sets.sum(1) == 0).mean()), 4)}
    return out


def main():
    z = np.load(HERE / "bodzas_probabilities.npz", allow_pickle=True); grp = [TB.folder_group(str(f))[0] for f in z["folders"]]
    res = {"note": "Exploratory, not pre-registered. Both conformal halves are Bodzas (same laboratory). No clinical claim.", "source": "external_results/bodzas_probabilities.npz"}
    for key, label in (("v0_4_0", "v0.4.0"), ("v0_5_0", "v0.5.0")): res[label] = analyse(z[key], grp)
    (HERE / "bodzas_selective_analysis.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
