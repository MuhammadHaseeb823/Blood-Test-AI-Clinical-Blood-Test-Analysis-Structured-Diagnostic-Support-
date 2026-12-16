#!/usr/bin/env python3
"""EXP-06 on Kaggle: hierarchical (lineage-level) loss. Plan: EXP06_PLAN.md (fixed before any run). GPU + Internet on; Acevedo and Park attached.
    python run_exp06_kaggle.py --seeds 42 1 2        (about 1.5 hours per seed; or one seed per session: --seeds 42, then --seeds 1, then --seeds 2)
Trains the v0.5.0 recipe plus --hier-lambda 0.5 for each seed, exports ONNX and scores on Acevedo with exp02_eval.py. Re-running skips finished models."""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import exp_common as C

OUT = C.X.OUT.parent / "exp06" if Path("/kaggle/working").exists() else Path("runs/exp06_out"); OUT.mkdir(parents=True, exist_ok=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--seeds", type=int, nargs="+", default=[42, 1, 2]); a = ap.parse_args()
    ac, _ = C.prepare()
    for seed in a.seeds: C.train_export_score(OUT, ac, f"hier_s{seed}", ["--hier-lambda", "0.5"], seed)
    C.print_all(OUT)


if __name__ == "__main__":
    sys.exit(main())
