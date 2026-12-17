"""Shared steps for the Kaggle experiments EXP-06 and EXP-07: find the attached datasets, build the v0.5.0 training list (KU-Optofil + MLL23 + Park, identical to EXP-03),
score one model on Acevedo, print every score file at the end. (EXP-03 keeps its own copy of these steps so that its run stays exactly reproducible.)"""
import hashlib, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import run_exp01_kaggle as X
import run_exp02_kaggle as E
import run_v050_kaggle as V

py = sys.executable


def prepare():
    """Steps 1 to 5 of EXP-03 (resumable). Returns (acevedo_folder, park_path). The v0.5.0 manifest SHA-256 is printed and must start b98910b1."""
    ac = E.find_acevedo()
    if Path("/kaggle").exists() and ac is None: sys.exit("STOP (nothing has run): the Acevedo dataset is not attached. Click Add Input, add it, run again.")
    pk = V.get_park_zip(); print("Acevedo:", ac, "| Park:", pk, flush=True)
    if not Path("datasets/ku_optofil_pbc").exists() or not any(Path("datasets/ku_optofil_pbc").rglob("*.csv")): X.run("1 download KU-Optofil", [py, "fetch_datasets.py", "ku_optofil_pbc"])
    X.run("2 KU-Optofil manifest", [py, "prepare_ku_optofil.py"]); X.run("3 validation coverage", [py, "prepare_resplit.py"])
    mll = X.TMP / "mll23"; mll.mkdir(exist_ok=True)
    for n in X.MLL: X.download_resumable(f"https://zenodo.org/records/14277609/files/{n}.zip?download=1", mll / f"{n}.zip")
    X.run("4 KU-Optofil + MLL23 manifest", [py, "build_multisource_manifest.py", "--ku", "manifest_resplit.csv", "--mll23", str(mll), "--work", str(X.TMP / "mll23_img"), "--out", "manifest_v040.csv"])
    X.run("5 add Park cells (split by slide)", [py, "build_manifest_v050.py", "--base", "manifest_v040.csv", "--park", str(pk), "--work", str(X.TMP / "park_img"), "--out", "manifest_v050.csv"])
    sha = hashlib.sha256(Path("manifest_v050.csv").read_bytes()).hexdigest(); print("manifest_v050 sha256", sha, "(must start b98910b1)", flush=True)
    if not sha.startswith("b98910b1"): sys.exit("STOP: the training list differs from the v0.5.0 list; results would not be comparable. Send me the output.")
    return ac, pk


def score(out, ac, name, model, park=None):
    if (out / f"{name}_scores.json").exists(): return
    X.run(f"score {name} on Acevedo" + (" and Park" if park else ""), [py, "exp02_eval.py", "--name", name, "--model", str(model), "--acevedo", str(ac), "--out", str(out)] + (["--park", str(park)] if park else []))


def train_export_score(out, ac, name, extra, seed, manifest="manifest_v050.csv", datasets="ku_optofil_pbc,mll23_wbc,park_multifocus_wbc", park=None):
    """Train (v0.5.0 recipe + extra flags), internal metrics, ONNX export, Acevedo score, copy files to out. Skips what is finished."""
    import shutil
    run = Path("runs") / name
    if not (run / "model.onnx").exists():
        X.run(f"train {name} (GPU, about 1.5 hours)", [py, "train_classifier.py", "--manifest", manifest, "--out", str(run), "--epochs", "12", "--patience", "4", "--seed", str(seed), "--strong-aug"] + extra)
        X.run(f"internal metrics {name}", [py, "evaluate.py", str(run / "predictions_test.csv"), "--out", str(run / "metrics_test.json")])
        X.run(f"export {name}", [py, "export_onnx.py", "--run", str(run), "--metrics", str(run / "metrics_test.json"), "--name", "ku_wbc_classifier", "--version", f"exp-{name}", "--threshold", "0.70", "--datasets", datasets])
    score(out, ac, name, run / "model.onnx", park)
    for f in ("model.onnx", "metrics_test.json", "config.json"):
        if (run / f).exists(): shutil.copy(run / f, out / f"{name}_{f}")


def print_all(out):
    print("\nALL DONE. Files in", out, "\n\n===== ALL SCORES (copy everything below this line and send it back) =====")
    for f in sorted(out.glob("*_scores.json")): print(f.name); print(f.read_text())
    for f in sorted(out.glob("*_metrics_test.json")):
        m = json.load(open(f)); print(f.name, {k: (round(v, 4) if isinstance(v, float) else v) for k, v in m.items() if k in ("n", "accuracy", "macro_f1", "ece")})
    print("\nBefore closing the notebook press Save Version, so the model files are kept (they are in", out, ").")
