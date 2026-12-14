"""Draws Figures 1 and 2 of the white cell paper (300 dpi PNG + vector PDF) from the recorded results.
Run from the repo root: python3 tools/make-wbc-figures.py"""
import json, os, numpy as np, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import rcParams
rcParams.update({"font.family": "DejaVu Sans", "font.size": 11, "axes.spines.top": False, "axes.spines.right": False, "pdf.fonttype": 42})
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(R, "docs", "figures") + os.sep
B = json.load(open(R + "/ml-training/external_results/bodzas_results.json"))
# Figure 1: internal against outside accuracy (fixed records, same numbers as docs/MODEL_EVALUATION.md and the Model benchmark page)
models = ["v0.2.0", "v0.3.0", "v0.4.0", "v0.5.0"]
sets = [("Internal\n(own source)", [92.06, 94.17, 92.62, 91.58], "#6b7280", None),
        ("Acevedo", [77.3, 73.0, 82.1, 86.34], "#1f5fa8", 3),
        ("MLL23", [37.2, 41.3, None, None], "#d9822b", None),
        ("Park", [None, 40.6, 68.5, None], "#2e8b57", None),
        ("Bodzas\n(clean)", [None, None, B["v0.4.0"]["raw_accuracy"] * 100, B["v0.5.0"]["raw_accuracy"] * 100], "#8e44ad", None)]
fig, ax = plt.subplots(figsize=(10.5, 5.2), dpi=300); x = np.arange(len(models)); w = 0.16
for j, (name, vals, col, hatch_i) in enumerate(sets):
    for i, v in enumerate(vals):
        if v is None: continue
        ax.bar(x[i] + (j - 2) * w, v, w * 0.92, color=col, hatch="//" if (hatch_i is not None and i == hatch_i) else "", edgecolor="white", label=name.replace("\n", " ") if i == min(k for k, vv in enumerate(vals) if vv is not None) else None)
        ax.text(x[i] + (j - 2) * w, v + 1.2, f"{v:.0f}", ha="center", fontsize=8.5)
ax.set_xticks(x); ax.set_xticklabels(models); ax.set_ylim(0, 105); ax.set_ylabel("Accuracy (%)"); ax.set_yticks(range(0, 101, 20))
ax.legend(frameon=False, ncol=5, loc="upper center", bbox_to_anchor=(0.5, 1.12), fontsize=9.5)
fig.text(0.01, 0.005, "Hatched bar: Acevedo is not a clean test for v0.5.0 (it informed that model's design). Blank = not run, or the set was training data. Sets use different class groupings (see Table 2).", fontsize=8, color="#444")
fig.tight_layout(rect=(0, 0.03, 1, 1)); fig.savefig(OUT + "wbc_fig1_internal_vs_outside.png", dpi=300); fig.savefig(OUT + "wbc_fig1_internal_vs_outside.pdf"); plt.close(fig)
# Figure 2: Bodzas per group
g = list(B["v0.4.0"]["per_group"].keys()); fig, ax = plt.subplots(figsize=(10.5, 4.8), dpi=300); y = np.arange(len(g)); h = 0.38
for k, (m, col) in enumerate((("v0.4.0", "#1f5fa8"), ("v0.5.0", "#d9822b"))):
    v = np.array([B[m]["per_group"][q]["sensitivity"] for q in g]) * 100; lo = np.array([B[m]["per_group"][q]["ci95"][0] for q in g]) * 100; hi = np.array([B[m]["per_group"][q]["ci95"][1] for q in g]) * 100
    ax.barh(y + (k - 0.5) * h, v, h * 0.92, color=col, label=m); ax.errorbar(v, y + (k - 0.5) * h, xerr=[v - lo, hi - v], fmt="none", ecolor="black", capsize=2.5, lw=1)
    for yy, vv, hh in zip(y + (k - 0.5) * h, v, hi): ax.text(min(hh + 1.0, 101), yy, f"{vv:.1f}", va="center", fontsize=8.5)
ax.set_yticks(y); ax.set_yticklabels([f"{q} (n={B['v0.4.0']['per_group'][q]['n']:,})" for q in g]); ax.invert_yaxis(); ax.set_xlim(0, 108); ax.set_xlabel("Sensitivity (%), 95% intervals at image level"); ax.legend(frameon=False, ncol=2, loc="upper center", bbox_to_anchor=(0.5, 1.10))
fig.tight_layout(); fig.savefig(OUT + "wbc_fig2_bodzas_per_group.png", dpi=300); fig.savefig(OUT + "wbc_fig2_bodzas_per_group.pdf"); plt.close(fig)
print("ok")
