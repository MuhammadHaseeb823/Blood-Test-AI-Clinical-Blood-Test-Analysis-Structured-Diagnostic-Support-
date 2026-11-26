#!/usr/bin/env python3
"""Whole-field cell DETECTION with YOLO (Ultralytics) — separate from the single-cell classifier.

Needs a dataset you are licensed to use that has BOUNDING-BOX annotations (e.g. Chula-RBC-12 — verify its licence first, see
dataset_register.csv). Single-cell classification sets such as PBC have no boxes and cannot train this.

  pip install ultralytics
  python train_detector.py --data cells.yaml --epochs 80 --out runs/detector_v1

cells.yaml (YOLO format; split at slide/patient level yourself — images from one slide must not appear in both train and val):
  path: datasets/chula_rbc12_yolo
  train: images/train
  val: images/val
  test: images/test
  names: {0: rbc, 1: wbc, 2: platelet}

Afterwards: evaluate on the held-out test split (mAP50, mAP50-95, per-class precision/recall) and on images from ANOTHER laboratory/microscope.
Export with:  yolo export model=runs/detector_v1/weights/best.pt format=onnx
NOT run by the author of this folder (no GPU/ultralytics in the authoring environment) — treat as a starting point and review it.
"""
import argparse, json
from pathlib import Path

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True); ap.add_argument("--model", default="yolov8n.pt")
    ap.add_argument("--epochs", type=int, default=80); ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--batch", type=int, default=16); ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default="runs/detector_v1")
    a = ap.parse_args()
    from ultralytics import YOLO
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    model = YOLO(a.model)
    model.train(data=a.data, epochs=a.epochs, imgsz=a.imgsz, batch=a.batch, seed=a.seed, project=str(out.parent), name=out.name, exist_ok=True,
                hsv_h=0.02, hsv_s=0.5, hsv_v=0.3, flipud=0.5, fliplr=0.5, degrees=180)   # stain/colour and orientation variation
    test = model.val(data=a.data, split="test")
    metrics = {"map50": float(test.box.map50), "map50_95": float(test.box.map), "precision": float(test.box.mp), "recall": float(test.box.mr),
               "note": "internal test split only — external validation on another laboratory's images is still required"}
    (out / "metrics_test.json").write_text(json.dumps(metrics, indent=2)); print(metrics)

if __name__ == "__main__":
    main()
