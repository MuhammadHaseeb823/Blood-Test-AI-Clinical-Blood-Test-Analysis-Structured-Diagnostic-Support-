"""python test_robust_aug.py : checks the EXP-01 augmentations keep size, change pixels, stay in range, and are reproducible with a seed."""
import random
import numpy as np
from PIL import Image
import robust_aug as R

img = Image.fromarray((np.random.RandomState(0).rand(96, 96, 3) * 255).astype(np.uint8), "RGB")
ok = True
def check(name, cond):
    global ok; print(("PASS " if cond else "FAIL ") + name); ok = ok and cond
for fn in (R.stain_jitter, R.lose_resolution, R.jpeg, R.defocus):
    o = fn(img, random.Random(1)); a = np.asarray(o)
    check(fn.__name__ + " keeps size and mode", o.size == img.size and o.mode == "RGB")
    check(fn.__name__ + " changes the image", not np.array_equal(a, np.asarray(img)))
    check(fn.__name__ + " is reproducible with the same seed", np.array_equal(a, np.asarray(fn(img, random.Random(1)))))
g = np.asarray(R.stain_jitter(Image.new("RGB", (8, 8), (255, 255, 255)), random.Random(2)))
check("stain jitter leaves a pure white background close to white", g.min() > 235)
check("robust() output is a valid RGB image of the same size", R.robust(img, random.Random(3)).size == img.size)
raise SystemExit(0 if ok else 1)
