#!/usr/bin/env python3
"""Step 2: fine-tune EfficientNet-B0 (ImageNet weights) on the manifest produced by prepare_data.py.

  python train_classifier.py --manifest manifest.csv --out runs/wbc_v1 --epochs 15

* Uses ONLY rows with split == train for fitting and split == val for early stopping/threshold selection.
  The test split is touched once, by predict_split() at the end, and written to predictions_test.csv for evaluate.py.
* Colour jitter / blur augmentation imitates stain and focus variation between laboratories (it does NOT replace external validation).
* Saves classes.json, config.json (incl. manifest sha256) and predictions_{val,test}.csv.
This script was written to the standard PyTorch/torchvision API; run it on your own machine/GPU and review it before relying on results.
"""
import argparse, csv, hashlib, json, sys, time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms as T

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
# EXP-06 lineage groups (fixed in EXP06_PLAN.md before any run; grouping by cell lineage, not clinically validated)
HIER_GROUPS = {"mature_granulocyte": ["band_neutrophil", "segmented_neutrophil", "eosinophil", "basophil"], "immature_granulocyte": ["metamyelocyte", "myelocyte"],
               "lymphoid": ["lymphocyte", "reactive_lymphocyte"], "monocyte": ["monocyte"], "blast": ["blast"], "erythroid": ["erythroblast"], "platelet": ["giant_platelet", "platelet_cluster"]}


def hier_matrix(classes, device):
    """13 x G 0/1 matrix: column g is 1 for the classes of lineage group g. Every class must be in exactly one group."""
    names = list(HIER_GROUPS); M = torch.zeros(len(classes), len(names))
    for gi, g in enumerate(names):
        for c in HIER_GROUPS[g]:
            if c in classes: M[classes.index(c), gi] = 1.0
    assert (M.sum(1) == 1).all(), f"classes not in exactly one lineage group: {[c for c, s in zip(classes, M.sum(1)) if s != 1]}"
    return M.to(device)


class Manifest(Dataset):
    def __init__(self, rows, classes, tf):
        self.rows, self.classes, self.tf = rows, classes, tf
    def __len__(self): return len(self.rows)
    def __getitem__(self, i):
        r = self.rows[i]
        img = Image.open(r["path"]).convert("RGB")
        return self.tf(img), self.classes.index(r["label"]), r["path"]


def predict_split(model, rows, classes, size, device, out_csv):
    tf = T.Compose([T.Resize((size, size)), T.ToTensor(), T.Normalize(MEAN, STD)])
    dl = DataLoader(Manifest(rows, classes, tf), batch_size=64, shuffle=False, num_workers=2)
    model.eval(); lines = []
    with torch.no_grad():
        for x, y, paths in dl:
            p = torch.softmax(model(x.to(device)), 1).cpu().numpy()
            for pi, yi, path in zip(p, y.tolist(), paths):
                lines.append([path, classes[yi]] + [f"{v:.6f}" for v in pi])
    with open(out_csv, "w", newline="") as f:
        w = csv.writer(f); w.writerow(["image", "true"] + [f"pred_{c}" for c in classes]); w.writerows(lines)
    return lines


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default="manifest.csv"); ap.add_argument("--out", default="runs/run1")
    ap.add_argument("--epochs", type=int, default=15); ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--lr", type=float, default=1e-4); ap.add_argument("--size", type=int, default=224)
    ap.add_argument("--patience", type=int, default=4); ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--exclude-blurred", action="store_true")
    ap.add_argument("--resume", action="store_true", help="continue from <out>/last.pt (saved after every epoch)")
    ap.add_argument("--stop-after", type=int, default=0, help="run at most N epochs in this session, save last.pt and pause (0 = no limit)")
    ap.add_argument("--strong-aug", action="store_true",
                    help="stronger stain/colour/scale/focus variation to reduce dependence on one scanner (does not replace external validation)")
    ap.add_argument("--robust-aug", action="store_true",
                    help="EXP-01: add stain, resolution, JPEG and defocus variation (robust_aug.py, ranges fixed in EXP01_PLAN.md) in front of --strong-aug")
    ap.add_argument("--hier-lambda", type=float, default=0.0,
                    help="EXP-06: weight of a lineage-level loss (the model's probabilities summed within each lineage group, HIER_GROUPS below). 0 = off (all earlier runs)")
    ap.add_argument("--init-backbone", default=None,
                    help="EXP-07: load these backbone (model.features) weights, saved by ssl_pretrain.py, instead of the plain ImageNet weights. Absent = off (all earlier runs)")
    a = ap.parse_args()
    torch.manual_seed(a.seed); np.random.seed(a.seed)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(open(a.manifest, newline="", encoding="utf-8")))
    if a.exclude_blurred: rows = [r for r in rows if r["blurred"] == "0"]
    classes = sorted({r["label"] for r in rows})
    split = {s: [r for r in rows if r["split"] == s] for s in ("train", "val", "test")}
    assert split["train"] and split["val"] and split["test"], "empty split - check prepare_data.py output"
    device = "cuda" if torch.cuda.is_available() else "cpu"

    if a.strong_aug:
        # scale: imitates different magnification/crop; colour+hue: different stains and cameras; grayscale+blur: colour-independence and focus
        train_tf = T.Compose([T.RandomResizedCrop((a.size, a.size), scale=(0.55, 1.0), ratio=(0.85, 1.18)),
                              T.RandomHorizontalFlip(), T.RandomVerticalFlip(), T.RandomRotation(180),
                              T.ColorJitter(0.45, 0.45, 0.55, 0.12), T.RandomGrayscale(p=0.1),
                              T.RandomApply([T.GaussianBlur(7, (0.1, 2.5))], p=0.35),
                              T.ToTensor(), T.Normalize(MEAN, STD), T.RandomErasing(p=0.15, scale=(0.02, 0.08))])
    else:
        train_tf = T.Compose([T.Resize((a.size, a.size)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(), T.RandomRotation(180),
                              T.ColorJitter(0.25, 0.25, 0.25, 0.05), T.RandomApply([T.GaussianBlur(5, (0.1, 1.5))], p=0.2),
                              T.ToTensor(), T.Normalize(MEAN, STD)])
    if a.robust_aug:
        import robust_aug; train_tf = T.Compose([T.Lambda(robust_aug.robust)] + train_tf.transforms)   # PIL-level effects first, then the usual pipeline
    eval_tf = T.Compose([T.Resize((a.size, a.size)), T.ToTensor(), T.Normalize(MEAN, STD)])
    tl = DataLoader(Manifest(split["train"], classes, train_tf), batch_size=a.batch, shuffle=True, num_workers=2)
    vl = DataLoader(Manifest(split["val"], classes, eval_tf), batch_size=64, shuffle=False, num_workers=2)

    model = models.efficientnet_b0(weights="DEFAULT")
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(classes))
    if a.init_backbone: model.features.load_state_dict(torch.load(a.init_backbone, map_location="cpu")); print("backbone weights loaded from", a.init_backbone)
    model.to(device)
    counts = np.array([sum(r["label"] == c for r in split["train"]) for c in classes], float)
    weights = torch.tensor(counts.sum() / (len(classes) * counts), dtype=torch.float32, device=device)
    crit = nn.CrossEntropyLoss(weight=weights)
    HM = hier_matrix(classes, device) if a.hier_lambda > 0 else None
    to_group = torch.tensor(HM.argmax(1).tolist(), device=device) if HM is not None else None   # class index -> lineage group index
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)

    best, bad, hist, start_ep = 1e9, 0, [], 0
    if a.resume and (out / "last.pt").exists():
        ck = torch.load(out / "last.pt", map_location=device)
        model.load_state_dict(ck["model"]); opt.load_state_dict(ck["opt"])
        start_ep, best, bad, hist = ck["epoch"] + 1, ck["best"], ck["bad"], ck["hist"]
        if ck.get("finished"):
            sys.exit(f"this run already finished after epoch {ck['epoch'] + 1} (early stop or last epoch). Not resuming: it would train past the stopping point. Use the existing best.pt.")
        torch.manual_seed(a.seed + start_ep); np.random.seed(a.seed + start_ep)   # new shuffle/augmentation sequence, not a replay of epoch 1
        print(f"resumed from epoch {ck['epoch'] + 1}; best val_loss so far {best:.4f}")
    ran = 0
    for ep in range(start_ep, a.epochs):
        model.train(); t0 = time.time(); tl_sum = 0
        for x, y, _ in tl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad(); out_ = model(x); loss = crit(out_, y)
            if HM is not None: loss = loss + a.hier_lambda * nn.functional.nll_loss(torch.log(torch.softmax(out_, 1) @ HM + 1e-8), to_group[y])
            loss.backward(); opt.step(); tl_sum += loss.item() * len(y)
        model.eval(); vloss, vok, n = 0, 0, 0
        with torch.no_grad():
            for x, y, _ in vl:
                x, y = x.to(device), y.to(device); o = model(x)
                vloss += crit(o, y).item() * len(y); vok += (o.argmax(1) == y).sum().item(); n += len(y)
        vloss /= n; hist.append(dict(epoch=ep + 1, train_loss=tl_sum / len(split["train"]), val_loss=vloss, val_acc=vok / n))
        print(hist[-1], f"{time.time() - t0:.0f}s")
        stop = False
        if vloss < best: best, bad = vloss, 0; torch.save(model.state_dict(), out / "best.pt")
        else:
            bad += 1
            if bad >= a.patience: print("early stop"); stop = True
        torch.save(dict(model=model.state_dict(), opt=opt.state_dict(), epoch=ep, best=best, bad=bad, hist=hist,
                        finished=bool(stop or ep + 1 >= a.epochs)), out / "last.pt")
        ran += 1
        if stop: break
        if a.stop_after and ran >= a.stop_after and ep + 1 < a.epochs:
            print(f"PAUSED after epoch {ep + 1}. Download the checkpoint, then run again with --resume. (No test predictions yet.)"); return 0
    model.load_state_dict(torch.load(out / "best.pt", map_location=device))
    predict_split(model, split["val"], classes, a.size, device, out / "predictions_val.csv")
    predict_split(model, split["test"], classes, a.size, device, out / "predictions_test.csv")   # test split used once, here
    (out / "classes.json").write_text(json.dumps(classes))
    (out / "config.json").write_text(json.dumps(dict(vars(a), classes=classes, device=device, history=hist,
        manifest_sha256=hashlib.sha256(open(a.manifest, "rb").read()).hexdigest(), n={k: len(v) for k, v in split.items()}), indent=2))
    print("done. Next: python evaluate.py", out / "predictions_test.csv")


if __name__ == "__main__":
    sys.exit(main())
