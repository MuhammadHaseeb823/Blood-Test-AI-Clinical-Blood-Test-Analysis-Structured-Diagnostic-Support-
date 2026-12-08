"""Run (or dry-run) a training configuration and write a run record next to the output.
Usage:  python run_config.py configs/ku_wbc_classifier_v0.3.0.json --out runs/v030 [--dry-run] [--epochs N --batch N --lr X]
The record (run_record.json) stores the config, the exact command, the git commit, the SHA-256 of the manifest, Python/torch versions
and a UTC time stamp, so a model can be traced to what produced it. It does not make a run reproducible by itself:
GPU kernels, library versions and unrecorded settings can still change results. Research use only."""
import argparse, hashlib, json, os, platform, subprocess, sys, datetime

def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""): h.update(ch)
    return h.hexdigest()

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("config"); ap.add_argument("--out", required=True)
    ap.add_argument("--manifest"); ap.add_argument("--epochs", type=int); ap.add_argument("--batch", type=int); ap.add_argument("--lr", type=float)
    ap.add_argument("--dry-run", action="store_true"); a = ap.parse_args()
    cfg = json.load(open(a.config)); here = os.path.dirname(os.path.abspath(__file__))
    for k in ("epochs", "batch", "lr"):
        v = getattr(a, k)
        if v is not None: cfg[k] = v
    missing = [k for k in ("epochs", "batch", "lr") if cfg.get(k) is None]
    manifest = a.manifest or cfg["manifest"]
    cmd = [sys.executable, os.path.join(here, "train_classifier.py"), "--manifest", manifest, "--out", a.out,
           "--size", str(cfg["size"]), "--seed", str(cfg["seed"]), "--patience", str(cfg["patience"])]
    for k, flag in (("epochs", "--epochs"), ("batch", "--batch"), ("lr", "--lr")):
        if cfg.get(k) is not None: cmd += [flag, str(cfg[k])]   # otherwise train_classifier.py defaults apply
    if cfg.get("strong_aug"): cmd.append("--strong-aug")
    try: commit = subprocess.check_output(["git", "-C", here, "rev-parse", "HEAD"], text=True).strip()
    except Exception: commit = "unknown"
    rec = {"config_file": os.path.basename(a.config), "config": cfg, "command": cmd, "git_commit": commit,
           "manifest": manifest, "manifest_sha256": sha256(manifest) if os.path.exists(manifest) else "manifest not found",
           "python": platform.python_version(), "utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
           "unset_settings_using_script_defaults": missing, "dry_run": a.dry_run}
    try:
        import torch; rec["torch"] = torch.__version__
    except Exception: rec["torch"] = "not installed"
    exp = cfg.get("expected", {}).get("manifest_sha256")
    if exp and rec["manifest_sha256"] != exp: rec["warning"] = "manifest differs from the one the published model was trained on"
    os.makedirs(a.out, exist_ok=True); json.dump(rec, open(os.path.join(a.out, "run_record.json"), "w"), indent=2)
    print(json.dumps(rec, indent=2))
    if not a.dry_run: sys.exit(subprocess.call(cmd))

if __name__ == "__main__": main()
