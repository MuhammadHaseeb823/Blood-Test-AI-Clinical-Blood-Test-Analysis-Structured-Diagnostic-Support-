#!/usr/bin/env python3
"""EXP-09 on Kaggle: lineage-aware loss repeated on the v0.4.0 training list (no Park cells in training), scored on Acevedo AND Park. Plan: EXP09_PLAN.md (fixed before any run).
GPU + Internet on; Acevedo and Park attached.
    python run_exp09_kaggle.py --seeds 42 1 2        (about 1.2 hours per seed; or one seed per session: --seeds 42, then --seeds 1, then --seeds 2)
Trains the v0.4.0 recipe plus --hier-lambda 0.5, exports ONNX, scores on Acevedo and Park with exp02_eval.py. Re-running skips finished models.
The comparison baselines are the EXP-02 v0.4.0-recipe models (already scored on both sets); nothing is retrained for them."""
import argparse, hashlib, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import exp_common as C
X, E, V = C.X, C.E, C.V

OUT = X.OUT.parent / "exp09" if Path("/kaggle/working").exists() else Path("runs/exp09_out"); OUT.mkdir(parents=True, exist_ok=True)


def prepare_v040():
    """Steps 1 to 4 of EXP-03 (no Park cells in the training list). Returns (acevedo, park). Manifest SHA-256 must start 89f6eb78."""
    py = C.py
    ac = E.find_acevedo()
    if Path("/kaggle").exists() and ac is None: sys.exit("STOP (nothing has run): the Acevedo dataset is not attached. Click Add Input, add it, run again.")
    pk = V.get_park_zip(); print("Acevedo:", ac, "| Park:", pk, flush=True)
    if not Path("datasets/ku_optofil_pbc").exists() or not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")): X.run("1 download KU-Optofil", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    X.run("2 KU-Optofil manifest", [py, "prepare_ku_optofil.py"]); X.run("3 validation coverage", [py, "prepare_resplit.py"])
    mll = X.TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in X.MLL: X.download_resumable(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", mll / f"{n}.zip")
    X.run("4 KU-Optofil + MLL23 manifest", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(X.TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    sha = hashlib.sha256(Path("manifest_v040.csv").read_bytes()).hexdigest(); print("manifest_v040 sha256", sha, "(must start 89f6eb78)", flush=True)
    if not sha.startswith("89f6eb78"): sys.exit("STOP: the training list differs from the v0.4.0 list; results would not be comparable. Send me the output.")
    return ac, pk


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--seeds", type=int, nargs="+", default=[42, 1, 2]); a = ap.parse_args()
    ac, pk = prepare_v040()
    for seed in a.seeds: C.train_export_score(OUT, ac, f"hier040_s{seed}", ["--hier-lambda", "0.5"], seed, manifest="manifest_v040.csv", datasets="ku_optofil_pbc,mll23_wbc", park=pk)
    C.print_all(OUT)


if __name__ == "__main__":
    sys.exit(main())
