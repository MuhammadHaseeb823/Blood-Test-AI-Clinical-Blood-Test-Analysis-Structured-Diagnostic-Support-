#!/usr/bin/env python3
"""Step 3: evaluate predictions. Works on a predictions CSV so it can be re-run on ANY dataset (internal test split, external validation).

predictions.csv columns:  image,true,pred_<class1>,pred_<class2>,...   (probabilities that sum to ~1)

Outputs metrics JSON: accuracy (+95% bootstrap CI), macro-F1, per-class precision/sensitivity/specificity/F1/ROC-AUC,
confusion matrix, expected calibration error, Brier score, and the abstention behaviour at a chosen confidence threshold.
The threshold must be chosen on the VALIDATION split (see --suggest-threshold), never on the test split.
"""
import argparse, json, sys
import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support, roc_auc_score


def ece(conf, correct, bins=10):
    e, n = 0.0, len(conf)
    edges = np.linspace(0, 1, bins + 1)
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (conf > lo) & (conf <= hi) if lo > 0 else (conf >= lo) & (conf <= hi)
        if m.any():
            e += abs(correct[m].mean() - conf[m].mean()) * m.sum() / n
    return float(e)


def evaluate(df: pd.DataFrame, threshold: float | None = None, n_boot: int = 1000, seed: int = 0) -> dict:
    cols = [c for c in df.columns if c.startswith("pred_")]
    classes = [c[5:] for c in cols]
    P = df[cols].to_numpy(float)
    y = df["true"].astype(str).to_numpy()
    yi = np.array([classes.index(v) if v in classes else -1 for v in y])
    if (yi < 0).any():
        raise ValueError("Some true labels are not among the prediction classes: " + str(sorted(set(y[yi < 0]))))
    pred = P.argmax(1)
    correct = (pred == yi).astype(float)
    conf = P.max(1)
    rng = np.random.default_rng(seed)
    boots = [correct[rng.integers(0, len(correct), len(correct))].mean() for _ in range(n_boot)]
    pr, rc, f1, sup = precision_recall_fscore_support(yi, pred, labels=range(len(classes)), zero_division=0)
    cm = confusion_matrix(yi, pred, labels=range(len(classes)))
    per = []
    for k, c in enumerate(classes):
        tp = cm[k, k]; fn = cm[k].sum() - tp; fp = cm[:, k].sum() - tp; tn = cm.sum() - tp - fn - fp
        try:
            auc = float(roc_auc_score((yi == k).astype(int), P[:, k]))
        except ValueError:
            auc = None
        per.append(dict(label=c, support=int(sup[k]), precision=float(pr[k]), sensitivity=float(rc[k]), specificity=float(tn / (tn + fp)) if tn + fp else None, f1=float(f1[k]), roc_auc=auc))
    onehot = np.eye(len(classes))[yi]
    out = dict(n=int(len(y)), classes=classes, accuracy=float(correct.mean()), accuracy_ci95=[float(np.percentile(boots, 2.5)), float(np.percentile(boots, 97.5))],
               macro_f1=float(np.mean(f1)), macro_auc=float(np.mean([p["roc_auc"] for p in per if p["roc_auc"] is not None])) if any(p["roc_auc"] is not None for p in per) else None,
               ece=ece(conf, correct), brier=float(((P - onehot) ** 2).sum(1).mean()), per_class=per, confusion_matrix=cm.tolist())
    if threshold is not None:
        keep = conf >= threshold
        out["abstention"] = dict(threshold=threshold, coverage=float(keep.mean()), accuracy_on_accepted=float(correct[keep].mean()) if keep.any() else None, n_referred_to_human=int((~keep).sum()))
    return out


def suggest_threshold(df: pd.DataFrame, target_acc: float = 0.95) -> float | None:
    """Smallest confidence threshold at which accuracy on accepted cases reaches target_acc (use VALIDATION data)."""
    cols = [c for c in df.columns if c.startswith("pred_")]
    P = df[cols].to_numpy(float); classes = [c[5:] for c in cols]
    yi = np.array([classes.index(v) for v in df["true"].astype(str)]); conf = P.max(1); ok = (P.argmax(1) == yi)
    for t in np.unique(np.round(conf, 3)):
        keep = conf >= t
        if keep.sum() >= 20 and ok[keep].mean() >= target_acc:
            return float(t)
    return None


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("predictions"); ap.add_argument("--out", default="metrics.json")
    ap.add_argument("--threshold", type=float, default=None); ap.add_argument("--suggest-threshold", type=float, default=None, metavar="TARGET_ACC")
    a = ap.parse_args()
    d = pd.read_csv(a.predictions)
    if a.suggest_threshold:
        print("suggested threshold (validation data only):", suggest_threshold(d, a.suggest_threshold)); sys.exit(0)
    m = evaluate(d, a.threshold)
    json.dump(m, open(a.out, "w"), indent=2)
    print(f"n={m['n']} acc={m['accuracy']:.3f} (95% CI {m['accuracy_ci95'][0]:.3f}-{m['accuracy_ci95'][1]:.3f}) macroF1={m['macro_f1']:.3f} ECE={m['ece']:.3f}")
