"""Robustness augmentations for EXP-01 (plan: EXP01_PLAN.md). No torch needed: each function takes and returns a PIL image,
so they can be tested anywhere and then wrapped in torchvision's transforms.Lambda / RandomApply.
Every range below is FIXED in the plan before training. They imitate differences between laboratories; they do not replace outside testing."""
import io, random
import numpy as np
from PIL import Image, ImageFilter

# fixed ranges (plan section "Augmentation")
OD_SCALE = 0.25      # per-channel optical-density scale, +/- 25%  (stain strength)
OD_SHIFT = 0.05      # per-channel optical-density shift, +/- 0.05 (stain tint / illumination)
DOWN_MIN = 0.40      # shrink to 40-100% of the size, then back up (resolution loss)
JPEG_Q = (35, 95)    # JPEG quality range (compression)
DEFOCUS_SIGMA = (0.5, 3.0)  # Gaussian blur sigma (focus)
P = {"stain": 0.6, "resolution": 0.35, "jpeg": 0.35, "defocus": 0.40}


def stain_jitter(img, rng=random):
    """Beer-Lambert style: scale and shift optical density per RGB channel. Keeps cell shape, changes colour like another stain batch or lamp."""
    a = np.asarray(img.convert("RGB"), dtype=np.float32)
    od = -np.log((a + 1.0) / 256.0)
    scale = np.array([1.0 + rng.uniform(-OD_SCALE, OD_SCALE) for _ in range(3)], np.float32)
    shift = np.array([rng.uniform(-OD_SHIFT, OD_SHIFT) for _ in range(3)], np.float32)
    out = 256.0 * np.exp(-np.clip(od * scale + shift, 0.0, 6.0)) - 1.0
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def lose_resolution(img, rng=random):
    w, h = img.size; s = rng.uniform(DOWN_MIN, 1.0)
    small = img.resize((max(8, int(w * s)), max(8, int(h * s))), Image.BILINEAR)
    return small.resize((w, h), Image.BICUBIC)


def jpeg(img, rng=random):
    b = io.BytesIO(); img.convert("RGB").save(b, "JPEG", quality=rng.randint(*JPEG_Q)); b.seek(0)
    return Image.open(b).convert("RGB")


def defocus(img, rng=random):
    return img.filter(ImageFilter.GaussianBlur(rng.uniform(*DEFOCUS_SIGMA)))


def robust(img, rng=random):
    """Apply each effect independently with its fixed probability, in a fixed order."""
    img = img.convert("RGB")
    for name, fn in (("stain", stain_jitter), ("resolution", lose_resolution), ("jpeg", jpeg), ("defocus", defocus)):
        if rng.random() < P[name]: img = fn(img, rng)
    return img
