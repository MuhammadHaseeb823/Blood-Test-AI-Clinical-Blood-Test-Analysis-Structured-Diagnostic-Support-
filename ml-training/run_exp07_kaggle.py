#!/usr/bin/env python3
"""EXP-07 on Kaggle: self-supervised pre-training of the backbone on the training images, then fine-tuning. Plan: EXP07_PLAN.md (fixed before any run). GPU + Internet on; Acevedo and Park attached.
    python run_exp07_kaggle.py --stage ssl                  (self-supervised pre-training, about 1 to 2.5 hours; resumable: run it again after a stop)
    python run_exp07_kaggle.py --stage finetune --seeds 42 1 2     (about 1.5 hours per seed)
Fine-tuning is the v0.5.0 recipe with --init-backbone runs/ssl/ssl_backbone.pt. Models are scored on Acevedo with exp02_eval.py."""
import argparse, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import exp_common as C

OUT = C.X.OUT.parent / "exp07" if Path("/kaggle/working").exists() else Path("runs/exp07_out"); OUT.mkdir(parents=True, exist_ok=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--stage", choices=["ssl", "finetune"], required=True); ap.add_argument("--seeds", type=int, nargs="+", default=[42, 1, 2])
    ap.add_argument("--ssl-epochs", type=int, default=30)
    ap.add_argument("--backbone", default="runs/ssl/ssl_backbone.pt", help="fine-tune stage: backbone file to start from (the repo keeps the EXP-07 one at experiments/exp07/ssl_backbone.pt)")
    a = ap.parse_args()
    ac, _ = C.prepare(); bb = Path(a.backbone)
    if a.stage == "ssl":
        if bb.exists(): print("backbone already trained:", bb)
        else: C.X.run("self-supervised pre-training (GPU)", [C.py, "ssl_pretrain.py", "--manifest", "manifest_v050.csv", "--out", "runs/ssl", "--epochs", str(a.ssl_epochs), "--size", "96", "--batch", "256", "--resume"])
        import shutil; [shutil.copy(Path("runs/ssl") / f, OUT / f) for f in ("ssl_backbone.pt", "ssl_config.json") if (Path("runs/ssl") / f).exists()]
        print("\nSSL stage done. Press Save Version so the backbone is kept, then run the finetune stage."); return 0
    if not bb.exists(): sys.exit("STOP: backbone file not found (" + str(bb) + "). Run --stage ssl first in this session, or pass --backbone experiments/exp07/ssl_backbone.pt (kept in the repo).")
    for seed in a.seeds: C.train_export_score(OUT, ac, f"ssl_s{seed}", ["--init-backbone", str(bb)], seed)
    C.print_all(OUT)


if __name__ == "__main__":
    sys.exit(main())
