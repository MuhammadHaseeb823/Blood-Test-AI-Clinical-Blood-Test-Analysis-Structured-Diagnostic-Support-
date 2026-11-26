#!/usr/bin/env python3
"""Grad-CAM heat-maps for the EfficientNet-B0 classifier trained by train_classifier.py.

  python gradcam.py --run runs/wbc_v1 --predictions runs/wbc_v1/predictions_val.csv --only-wrong --limit 40 --out runs/wbc_v1/gradcam

Writes one PNG per image (original | heat-map overlay). Use it to REVIEW failures and shortcut learning (e.g. the model looking at the
slide background or a stain edge instead of the cell). A heat-map explains where the model looked; it is not proof that the model
recognises the medically relevant feature. NOT run by the author of this folder (no PyTorch in the authoring environment) — check it.
"""
import argparse, csv, json
from pathlib import Path
import numpy as np, torch, torch.nn.functional as F
import torchvision.models as models, torchvision.transforms as T
from PIL import Image

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True); ap.add_argument("--predictions", required=True)
    ap.add_argument("--out", default=None); ap.add_argument("--limit", type=int, default=40)
    ap.add_argument("--only-wrong", action="store_true"); ap.add_argument("--size", type=int, default=224)
    a = ap.parse_args()
    run = Path(a.run); out = Path(a.out or run / "gradcam"); out.mkdir(parents=True, exist_ok=True)
    rows = list(csv.DictReader(open(a.predictions, newline="", encoding="utf-8")))
    classes = [c[5:] for c in rows[0].keys() if c.startswith("pred_")]   # same order as train_classifier.py wrote them
    model = models.efficientnet_b0(weights=None)
    model.classifier[1] = torch.nn.Linear(model.classifier[1].in_features, len(classes))
    model.load_state_dict(torch.load(run / "best.pt", map_location="cpu")); model.eval()
    feats, grads = {}, {}
    layer = model.features[-1]
    layer.register_forward_hook(lambda m, i, o: feats.__setitem__("a", o))
    layer.register_full_backward_hook(lambda m, gi, go: grads.__setitem__("g", go[0]))
    tf = T.Compose([T.Resize((a.size, a.size)), T.ToTensor(), T.Normalize(MEAN, STD)])
    done = 0
    for r in rows:
        path, true = r["image"], r["true"]; pred = classes[int(np.argmax([float(r["pred_" + c]) for c in classes]))]
        if not path or (a.only_wrong and pred == true): continue
        img = Image.open(path).convert("RGB"); x = tf(img).unsqueeze(0)
        model.zero_grad(); logits = model(x); k = int(logits.argmax(1)); logits[0, k].backward()
        w = grads["g"].mean(dim=(2, 3), keepdim=True); cam = F.relu((w * feats["a"]).sum(1, keepdim=True))
        cam = F.interpolate(cam, size=img.size[::-1], mode="bilinear", align_corners=False)[0, 0].detach().numpy()
        cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
        heat = np.zeros((*cam.shape, 3), np.float32); heat[..., 0] = cam; heat[..., 2] = 1 - cam
        base = np.asarray(img, np.float32) / 255; over = np.clip(0.55 * base + 0.45 * heat, 0, 1)
        Image.fromarray((np.concatenate([base, over], 1) * 255).astype(np.uint8)).save(out / f"{done:03d}_true-{true}_pred-{classes[k]}.png")
        done += 1
        if done >= a.limit: break
    json.dump({"images": done, "note": "Grad-CAM explains model behaviour; it is not validation."}, open(out / "README.json", "w"))
    print(f"wrote {done} overlays to {out}")

if __name__ == "__main__":
    main()
