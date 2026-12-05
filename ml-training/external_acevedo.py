#!/usr/bin/env python3
"""External check of the KU-Optofil model on the Acevedo PBC dataset (different scanner and hospital). NOT used for training.

  python external_acevedo.py --run runs/ku_v1 --data datasets_ext/acevedo --ku-test runs/ku_v1/predictions_test.csv

The two datasets name classes differently, so classes are compared in GROUPS (see GROUPS below). A group's predicted probability
is the sum of its member classes' probabilities. Acevedo 'platelet' is skipped (KU has giant platelet / platelet cluster only).
Acevedo class = lower-cased name of the image's parent folder; a folder that is not in the map is listed and skipped.
Writes acevedo_external.json and acevedo_predictions.csv. The KU test numbers for the same groups are printed beside it for comparison.
"""
import argparse, csv, json, sys
from pathlib import Path
import numpy as np

# group -> KU classes whose probabilities are summed
GROUPS = {
    "basophil": ["basophil"], "eosinophil": ["eosinophil"], "erythroblast": ["erythroblast"], "monocyte": ["monocyte"],
    "lymphocyte": ["lymphocyte", "reactive_lymphocyte"],
    "neutrophil": ["segmented_neutrophil", "band_neutrophil"],
    "ig": ["myelocyte", "metamyelocyte"],   # Acevedo 'ig' = immature granulocytes (metamyelocytes, myelocytes, promyelocytes); KU has no promyelocyte
}
ACEVEDO_MAP = {"basophil": "basophil", "eosinophil": "eosinophil", "erythroblast": "erythroblast", "lymphocyte": "lymphocyte",
               "monocyte": "monocyte", "neutrophil": "neutrophil", "ig": "ig"}
KU_TRUE = {"basophil": "basophil", "eosinophil": "eosinophil", "erythroblast": "erythroblast", "monocyte": "monocyte", "lymphocyte": "lymphocyte",
           "reactive_lymphocyte": "lymphocyte", "segmented_neutrophil": "neutrophil", "band_neutrophil": "neutrophil",
           "myelocyte": "ig", "metamyelocyte": "ig"}


def group_probs(P, classes):
    """P: (n, n_classes) -> (n, n_groups) summed probabilities; returns (matrix, group names)."""
    names = list(GROUPS)
    cols = [[classes.index(c) for c in GROUPS[g] if c in classes] for g in names]
    return np.stack([P[:, c].sum(1) for c in cols], 1), names


def score(true_groups, G, names):
    pred = [names[i] for i in G.argmax(1)]
    out = {}
    for g in names:
        idx = [i for i, t in enumerate(true_groups) if t == g]
        if idx:
            out[g] = dict(n=len(idx), sensitivity=round(sum(pred[i] == g for i in idx) / len(idx), 3),
                          predicted_as=dict(sorted({p: pred_i for p, pred_i in ((p, sum(pred[i] == p for i in idx)) for p in set(pred[i] for i in idx))}.items(), key=lambda kv: -kv[1])))
    keep = [i for i, t in enumerate(true_groups) if t in names]
    out["_overall_accuracy_on_these_groups"] = round(sum(pred[i] == true_groups[i] for i in keep) / max(len(keep), 1), 4)
    out["_n"] = len(keep)
    return out


def ku_reference(path):
    import pandas as pd
    df = pd.read_csv(path); classes = [c[5:] for c in df.columns if c.startswith("pred_")]
    P = df[[f"pred_{c}" for c in classes]].to_numpy(float); G, names = group_probs(P, classes)
    keep = df["true"].isin(KU_TRUE).to_numpy(); tg = [KU_TRUE[t] for t in df["true"][keep]]
    return score(tg, G[keep], names)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True); ap.add_argument("--data", required=True); ap.add_argument("--ku-test", default=None)
    ap.add_argument("--size", type=int, default=224); ap.add_argument("--batch", type=int, default=64)
    a = ap.parse_args()
    import torch, torch.nn as nn
    from PIL import Image
    from torchvision import models, transforms as T
    classes = json.loads((Path(a.run) / "classes.json").read_text())
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    m = models.efficientnet_b0(weights=None); m.classifier[1] = nn.Linear(m.classifier[1].in_features, len(classes))
    m.load_state_dict(torch.load(Path(a.run) / "best.pt", map_location=dev)); m.to(dev).eval()
    tf = T.Compose([T.Resize((a.size, a.size)), T.ToTensor(), T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
    files, skipped = [], {}
    for p in sorted(Path(a.data).rglob("*")):
        if p.name.startswith(".") or "__MACOSX" in p.parts:
            continue   # hidden Mac junk files inside the zip
        if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff"}:
            c = p.parent.name.lower()
            if c in ACEVEDO_MAP: files.append((p, ACEVEDO_MAP[c]))
            else: skipped[c] = skipped.get(c, 0) + 1
    print(f"{len(files)} images used; skipped folders: {skipped}")
    if not files: sys.exit("no images matched - send me the output of: find <data> -maxdepth 3 | head -30")
    probs = []
    with torch.no_grad():
        for i in range(0, len(files), a.batch):
            x = torch.stack([tf(Image.open(p).convert("RGB")) for p, _ in files[i:i + a.batch]]).to(dev)
            probs.append(torch.softmax(m(x), 1).cpu().numpy())
    P = np.concatenate(probs); G, names = group_probs(P, classes)
    res = score([g for _, g in files], G, names)
    with open("acevedo_predictions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["image", "true_group"] + [f"grp_{n}" for n in names])
        for (p, g), row in zip(files, G): w.writerow([str(p), g] + [round(float(v), 4) for v in row])
    ref = ku_reference(a.ku_test) if a.ku_test else None
    Path("acevedo_external.json").write_text(json.dumps(dict(acevedo=res, ku_test_same_groups=ref, skipped_folders=skipped), indent=2))
    print(f"\n{'group':14s}{'n':>7s}  sens(Acevedo)  sens(KU test)")
    for g in names:
        if g in res: print(f"{g:14s}{res[g]['n']:7d}  {res[g]['sensitivity']:13.3f}  {(ref[g]['sensitivity'] if ref and g in ref else float('nan')):13.3f}")
    print("overall accuracy on these groups: Acevedo", res["_overall_accuracy_on_these_groups"], "| KU test", ref["_overall_accuracy_on_these_groups"] if ref else "n/a")


if __name__ == "__main__":
    sys.exit(main())
