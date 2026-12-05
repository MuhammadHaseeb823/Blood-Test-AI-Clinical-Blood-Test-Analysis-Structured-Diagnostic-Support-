#!/usr/bin/env python3
"""Step 5: inference API used by the app's "Trained image model" card (AI morphology page).

  MODEL_DIR=runs/wbc_v1 API_TOKEN=change-me ALLOW_ORIGIN=https://<you>.github.io uvicorn serve:app --port 8000

GET  /health    -> model card (name, version, classes, status, datasets, test metrics, abstain threshold)
POST /classify  -> multipart field "image" (a single cell crop). Returns top-k probabilities and a review flag.

Only the model's own outputs are returned; nothing is stored. Run behind HTTPS for any real use; set API_TOKEN.
"""
import io, json, os
from pathlib import Path

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

MODEL_DIR = Path(os.environ.get("MODEL_DIR", "runs/run1"))
TOKEN = os.environ.get("API_TOKEN", "")
card = json.loads((MODEL_DIR / "model_card.json").read_text())
sess = ort.InferenceSession(str(MODEL_DIR / "model.onnx"), providers=["CPUExecutionProvider"])
classes, size = card["classes"], card["input_size"]
mean, std = np.array(card["mean"], np.float32), np.array(card["std"], np.float32)

app = FastAPI(title="Blood Test Insight image model")
app.add_middleware(CORSMiddleware, allow_origins=[os.environ.get("ALLOW_ORIGIN", "*")], allow_methods=["GET", "POST"], allow_headers=["authorization", "content-type"])


def auth(h):
    if TOKEN and h != f"Bearer {TOKEN}":
        raise HTTPException(401, "unauthorised")


@app.get("/health")
def health(authorization: str = Header(default="")):
    auth(authorization)
    return card


@app.post("/classify")
async def classify(image: UploadFile = File(...), authorization: str = Header(default="")):
    auth(authorization)
    try:
        im = Image.open(io.BytesIO(await image.read())).convert("RGB")
    except Exception:
        raise HTTPException(400, "not a readable image")
    w, h = im.size
    x = (np.asarray(im.resize((size, size)), np.float32) / 255.0 - mean) / std
    logits = sess.run(None, {"input": x.transpose(2, 0, 1)[None]})[0][0]
    p = np.exp(logits - logits.max()); p /= p.sum()
    order = np.argsort(-p)
    top = float(p[order[0]])
    reasons = []
    if top < card["abstain_below"]: reasons.append("confidence below the validated threshold")
    if min(w, h) < 40: reasons.append("image very small")
    if max(w, h) / max(1, min(w, h)) > 1.6: reasons.append("not a single centred cell crop (aspect ratio)")
    return {"model": card["name"], "model_version": card["version"], "status": card["status"], "label": classes[int(order[0])],
            "confidence": top, "probabilities": {classes[i]: float(p[i]) for i in order}, "review_required": bool(reasons),
            "review_reasons": reasons, "result": "uncertain" if top < card["abstain_below"] else "classified"}
