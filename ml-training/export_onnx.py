#!/usr/bin/env python3
"""Step 4: export the trained checkpoint to ONNX and write a model card the app and server both read.

  python export_onnx.py --run runs/wbc_v1 --metrics metrics_test.json --threshold 0.80 --name wbc_classifier --version 0.1.0

The model card records datasets + licences, split seed/manifest hash, test metrics and an explicit status.
status stays "research - not validated for clinical use" until YOU change it after external validation and sign-off.
"""
import argparse, json
from pathlib import Path

import torch
import torch.nn as nn
from torchvision import models

ap = argparse.ArgumentParser()
ap.add_argument("--run", required=True); ap.add_argument("--metrics", required=True)
ap.add_argument("--name", default="wbc_classifier"); ap.add_argument("--version", default="0.1.0")
ap.add_argument("--threshold", type=float, default=0.80); ap.add_argument("--register", default="dataset_register.csv")
ap.add_argument("--datasets", default="pbc", help="comma-separated dataset_ids used")
a = ap.parse_args()

run = Path(a.run); cfg = json.loads((run / "config.json").read_text()); classes = cfg["classes"]
m = models.efficientnet_b0(weights=None); m.classifier[1] = nn.Linear(m.classifier[1].in_features, len(classes))
m.load_state_dict(torch.load(run / "best.pt", map_location="cpu")); m.eval()
size = cfg["size"]
_kw = dict(input_names=["input"], output_names=["logits"], dynamic_axes={"input": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17)
try:   # newer PyTorch defaults to the dynamo exporter (needs onnxscript); the classic exporter is the well-trodden path
    torch.onnx.export(m, torch.randn(1, 3, size, size), run / "model.onnx", dynamo=False, **_kw)
except TypeError:   # older PyTorch has no dynamo argument
    torch.onnx.export(m, torch.randn(1, 3, size, size), run / "model.onnx", **_kw)
import csv
reg = {r["dataset_id"]: r for r in csv.DictReader(open(a.register, newline="", encoding="utf-8"))}
metrics = json.loads(Path(a.metrics).read_text())
card = dict(name=a.name, version=a.version, classes=classes, input_size=size, mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225],
            abstain_below=a.threshold, status="research - not validated for clinical use",
            intended_use="Classification of single, centred cell crops as decision support for a trained morphologist. Not for whole-field images, not for diagnosis.",
            datasets=[dict(id=d, name=reg[d]["name"], licence=reg[d]["licence"], source=reg[d]["source_url_or_doi"], attribution=reg[d]["attribution_text"]) for d in a.datasets.split(",") if d in reg],
            training=dict(seed=cfg["seed"], manifest_sha256=cfg["manifest_sha256"], n=cfg["n"], epochs_run=len(cfg["history"])),
            test_metrics=dict(n=metrics["n"], accuracy=metrics["accuracy"], accuracy_ci95=metrics["accuracy_ci95"], macro_f1=metrics["macro_f1"], macro_auc=metrics["macro_auc"], ece=metrics["ece"], per_class=metrics["per_class"]),
            known_limits=["Trained on images from the listed datasets only: other microscopes, stains and laboratories are untested.",
                          "Classes are those of the training data; anything else is forced into the nearest class unless abstained.",
                          "External validation on your own laboratory's images is required before any use beyond research."])
(run / "model_card.json").write_text(json.dumps(card, indent=2)); (run / "classes.json").write_text(json.dumps(classes))
print("wrote", run / "model.onnx", "and model_card.json")
