#!/usr/bin/env python3
"""EXP-07: self-supervised (SimCLR-style) continued pre-training of the EfficientNet-B0 backbone on the TRAINING images of a manifest, labels never used.
The backbone starts from the ImageNet weights (domain-adaptive pre-training) and learns, from two random views of each cell image, to give the two views similar features and different cells different features.
Saves <out>/ssl_backbone.pt (model.features weights) for  train_classifier.py --init-backbone.  Plan: EXP07_PLAN.md (settings fixed before any run).
  python ssl_pretrain.py --manifest manifest_v050.csv --out runs/ssl --epochs 30 --size 96 --batch 256
Only rows with split == train are used (val and test rows are never read). Mixed precision on GPU. Saves a checkpoint after every epoch and resumes with --resume."""
import argparse, csv, hashlib, json, sys, time
from pathlib import Path
import torch, torch.nn as nn, torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms as T

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


class TwoViews(Dataset):
    def __init__(self, paths, tf): self.paths, self.tf = paths, tf
    def __len__(self): return len(self.paths)
    def __getitem__(self, i):
        img = Image.open(self.paths[i]).convert("RGB"); return self.tf(img), self.tf(img)


def nt_xent(z1, z2, temp):
    """SimCLR loss: each image's other view is the positive, all other images in the batch are negatives."""
    z = F.normalize(torch.cat([z1, z2]), dim=1); n = z1.shape[0]
    sim = z @ z.t() / temp; sim.fill_diagonal_(float("-inf"))
    target = torch.cat([torch.arange(n, 2 * n), torch.arange(0, n)]).to(z.device)
    return F.cross_entropy(sim, target)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True); ap.add_argument("--out", default="runs/ssl"); ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--size", type=int, default=96); ap.add_argument("--batch", type=int, default=256); ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--temp", type=float, default=0.2); ap.add_argument("--seed", type=int, default=42); ap.add_argument("--resume", action="store_true")
    ap.add_argument("--limit", type=int, default=0, help="test only: use at most N images")
    a = ap.parse_args(); torch.manual_seed(a.seed)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    rows = [r for r in csv.DictReader(open(a.manifest, newline="", encoding="utf-8")) if r["split"] == "train"]
    paths = [r["path"] for r in rows][: a.limit or None]; print(len(paths), "training images (labels not used)", flush=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    tf = T.Compose([T.RandomResizedCrop((a.size, a.size), scale=(0.35, 1.0), ratio=(0.8, 1.25)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(), T.RandomRotation(180),
                    T.RandomApply([T.ColorJitter(0.5, 0.5, 0.6, 0.15)], p=0.9), T.RandomGrayscale(p=0.15), T.RandomApply([T.GaussianBlur(5, (0.1, 2.0))], p=0.4),
                    T.ToTensor(), T.Normalize(MEAN, STD)])
    dl = DataLoader(TwoViews(paths, tf), batch_size=a.batch, shuffle=True, num_workers=2, drop_last=True)
    net = models.efficientnet_b0(weights="DEFAULT"); feat = net.features; pool = nn.AdaptiveAvgPool2d(1)
    head = nn.Sequential(nn.Linear(1280, 512), nn.ReLU(inplace=True), nn.Linear(512, 128))
    feat.to(device); head.to(device)
    opt = torch.optim.AdamW(list(feat.parameters()) + list(head.parameters()), lr=a.lr, weight_decay=1e-4)
    scaler = torch.amp.GradScaler("cuda", enabled=device == "cuda"); hist, start = [], 0
    if a.resume and (out / "last.pt").exists():
        ck = torch.load(out / "last.pt", map_location=device); feat.load_state_dict(ck["feat"]); head.load_state_dict(ck["head"]); opt.load_state_dict(ck["opt"]); hist, start = ck["hist"], ck["epoch"] + 1
        print("resumed from epoch", start, flush=True)
    for ep in range(start, a.epochs):
        feat.train(); head.train(); t0 = time.time(); tot, n = 0.0, 0
        for v1, v2 in dl:
            v1, v2 = v1.to(device), v2.to(device)
            with torch.autocast(device_type="cuda", dtype=torch.float16, enabled=device == "cuda"):
                z1 = head(pool(feat(v1)).flatten(1)); z2 = head(pool(feat(v2)).flatten(1))
            loss = nt_xent(z1.float(), z2.float(), a.temp)
            opt.zero_grad(set_to_none=True); scaler.scale(loss).backward(); scaler.step(opt); scaler.update(); tot += loss.item() * len(v1); n += len(v1)
        hist.append(dict(epoch=ep + 1, loss=tot / max(1, n))); print(hist[-1], f"{time.time() - t0:.0f}s", flush=True)
        torch.save(dict(feat=feat.state_dict(), head=head.state_dict(), opt=opt.state_dict(), hist=hist, epoch=ep), out / "last.pt")
    torch.save(feat.state_dict(), out / "ssl_backbone.pt")
    (out / "ssl_config.json").write_text(json.dumps(dict(vars(a), history=hist, n_images=len(paths), device=device, manifest_sha256=hashlib.sha256(open(a.manifest, "rb").read()).hexdigest()), indent=2))
    print("done. Backbone saved:", out / "ssl_backbone.pt")


if __name__ == "__main__":
    sys.exit(main())
