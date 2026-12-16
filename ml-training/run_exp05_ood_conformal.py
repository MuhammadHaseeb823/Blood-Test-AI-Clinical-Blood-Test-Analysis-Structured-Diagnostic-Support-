#!/usr/bin/env python3
"""EXP-05: OOD flag and conformal confidence under laboratory shift, v0.4.0 only, no training, CPU. Plan: EXP05_PLAN.md (fixed before any number was computed).
  python run_exp05_ood_conformal.py --acevedo <Acevedo folder> --park <Park folder or zip> --rbc-pack <rbc_pack folder> --out /kaggle/working/exp05
Any of --park / --rbc-pack may be left out (its part is then skipped and said so). Bodzas comes from external_results/bodzas_probabilities.npz."""
import argparse, csv, json, random, sys, zipfile
from collections import defaultdict
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import external_acevedo_onnx as EA
import external_mll23_onnx as EM
import external_park_onnx as EP
import test_bodzas as TB
from selective_analysis import auroc

CLASSES = list(EA.CLASSES); MODEL = Path(__file__).parent.parent / "models/ku_wbc_classifier_v0.4.0/model.onnx"
HERE = Path(__file__).parent


def logits_of(sess, arrays, batch=64):
    name = sess.get_inputs()[0].name
    return np.concatenate([sess.run(None, {name: np.stack(arrays[i:i + batch])})[0] for i in range(0, len(arrays), batch)])


def softmax(lg): e = np.exp(lg - lg.max(1, keepdims=True)); return e / e.sum(1, keepdims=True)


def acc_matrix(accepted_lists):
    """n x 13 0/1 matrix: 1 where the class is accepted as correct for that image."""
    A = np.zeros((len(accepted_lists), len(CLASSES)), np.float32)
    for i, acc in enumerate(accepted_lists):
        for c in acc: A[i, CLASSES.index(c)] = 1.0
    return A


def ood_scores(lg):
    P = softmax(lg); ent = -(P * np.log(np.clip(P, 1e-12, 1))).sum(1); m = lg.max(1)
    return {"max_probability": P.max(1), "negative_entropy": -ent, "energy": m + np.log(np.exp(lg - m[:, None]).sum(1))}


def conformal(P_cal, A_cal, alpha=0.10):
    s = 1 - (P_cal * A_cal).sum(1); n = len(s)
    return float(np.quantile(s, min(1.0, np.ceil((n + 1) * (1 - alpha)) / n), method="higher"))


def coverage(P, A, q):
    s = 1 - (P * A).sum(1); return dict(n=int(len(s)), coverage=round(float((s <= q).mean()), 4), mean_classes_above_cutoff=round(float((P >= 1 - q).sum(1).mean()), 3),
                                        top1_accuracy=round(float((A[np.arange(len(P)), P.argmax(1)] > 0).mean()), 4))


def load_park(sess, src, cap=1000):
    """Park cells, plane z = 4, up to `cap` per scored class (seed 0), same selection as exp02_eval.py. Returns probabilities and accepted-class lists."""
    src = Path(src)
    if src.is_dir(): rd = lambda n: (src / n).read_bytes()
    else: zf = zipfile.ZipFile(src); rd = lambda n: zf.read("multi-focus-wbc-dataset/" + n)
    by = defaultdict(list)
    for r in csv.DictReader(rd("labels.csv").decode("utf-8-sig").splitlines()):
        t = EP.target(r["label"])
        if t in EP.ACCEPT: by[t].append(r["img_num"])
    items = []
    for t in EP.ACCEPT:
        ids = sorted(by[t], key=int); pick = ids if len(ids) <= cap else random.Random(0).sample(ids, cap); items += [(t, i) for i in sorted(pick, key=int)]
    lg = logits_of(sess, [EM.load(rd(f"{c}_4.jpg")) for _, c in items]); return softmax(lg), acc_matrix([EP.ACCEPT[t] for t, _ in items])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--acevedo", required=True); ap.add_argument("--park", default=None); ap.add_argument("--rbc-pack", default=None)
    ap.add_argument("--out", default="."); ap.add_argument("--n-ood", type=int, default=3000); a = ap.parse_args()
    import onnxruntime as ort
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"]); res = {"model": "v0.4.0", "plan": "EXP05_PLAN.md"}
    files = [(p, EA.FOLDER[p.parent.name.lower()]) for p in sorted(Path(a.acevedo).rglob("*")) if not p.name.startswith(".") and p.suffix.lower() in {".jpg", ".jpeg", ".png"}
             and "__MACOSX" not in p.parts and p.parent.name.lower() in EA.FOLDER]
    if not files: sys.exit("no Acevedo images found under --acevedo")
    print(len(files), "Acevedo images", flush=True)
    lg_a = logits_of(sess, [EA.load(p) for p, _ in files]); P_a = softmax(lg_a); A_a = acc_matrix([EA.GROUPS[g] for _, g in files])
    # 1. OOD
    if a.rbc_pack:
        pack = Path(a.rbc_pack); man = next(iter(pack.rglob("manifest_rbc_all.csv")), None)
        if man is None: sys.exit("manifest_rbc_all.csv not found under --rbc-pack")
        root = man.parent.parent; rows = list(csv.DictReader(open(man, newline="", encoding="utf-8"))); rng = random.Random(0); rows = rng.sample(rows, min(a.n_ood, len(rows)))
        lg_o = logits_of(sess, [EA.load(r["path"] if Path(r["path"]).is_absolute() else root / r["path"]) for r in rows]); P_o = softmax(lg_o)
        sa, so = ood_scores(lg_a), ood_scores(lg_o); pos = np.r_[np.ones(len(lg_a), bool), np.zeros(len(lg_o), bool)]
        res["ood"] = {"in_distribution": "Acevedo (n=%d)" % len(lg_a), "out_of_distribution": "red cell crops (n=%d)" % len(lg_o),
                      "auroc_in_vs_out": {k: round(auroc(np.r_[sa[k], so[k]], pos), 4) for k in sa},
                      "share_referred_at_0_70": {"acevedo": round(float((P_a.max(1) < 0.70).mean()), 4), "red_cell_crops": round(float((P_o.max(1) < 0.70).mean()), 4)}}
        res["ood"]["rule_1_msp_auroc_at_least_0_90"] = bool(res["ood"]["auroc_in_vs_out"]["max_probability"] >= 0.90)
    else: res["ood"] = "skipped (no --rbc-pack)"
    # 2. conformal under laboratory shift
    rng = np.random.default_rng(0); idx = rng.permutation(len(P_a)); cal, tst = idx[: len(idx) // 2], idx[len(idx) // 2:]
    q = conformal(P_a[cal], A_a[cal]); cv = {"alpha": 0.10, "cutoff_q": round(q, 4), "calibration_images": int(len(cal)), "acevedo_test_half": coverage(P_a[tst], A_a[tst], q)}
    z = np.load(HERE / "external_results/bodzas_probabilities.npz", allow_pickle=True)
    assert list(z["classes"]) == CLASSES, "Bodzas class order differs"
    A_b = acc_matrix([TB.GROUPS[TB.folder_group(str(f))[0]] for f in z["folders"]]); cv["bodzas"] = coverage(z["v0_4_0"].astype(np.float64), A_b, q)
    if a.park:
        P_p, A_p = load_park(sess, a.park); cv["park"] = coverage(P_p, A_p, q)
    else: cv["park"] = "skipped (no --park)"
    res["conformal"] = cv
    cv["rule_2_sanity_acevedo_coverage_0_88_to_0_92"] = bool(0.88 <= cv["acevedo_test_half"]["coverage"] <= 0.92)
    if a.park: cv["rule_3_coverage_at_least_0_85_on_park_and_bodzas"] = bool(cv["park"]["coverage"] >= 0.85 and cv["bodzas"]["coverage"] >= 0.85)
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True); (out / "exp05_results.json").write_text(json.dumps(res, indent=2)); print(json.dumps(res, indent=2))


if __name__ == "__main__":
    sys.exit(main())
