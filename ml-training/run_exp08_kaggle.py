#!/usr/bin/env python3
"""EXP-08 on Kaggle: do red cell shapes shared by Tyas, Chula and Elsafty transfer between laboratories? Plan: EXP08_PLAN.md (rule fixed before any run).
GPU + Internet on; attach the 'rbc_pack' dataset (Tyas + Chula crops) and the Elsafty dataset (Elsafty_RBCs_for_Classification).
    python run_exp08_kaggle.py --stage build                         (CPU, ~10 minutes: same preprocessing for all three sources, colour and grey-scale copies)
    python run_exp08_kaggle.py --stage train --arm colour --seeds 42 (GPU; 3 runs per seed and arm; about 10 minutes each)
    python run_exp08_kaggle.py --stage train --arm grey --seeds 42
    python run_exp08_kaggle.py --stage report                        (CPU, instant: applies the rule to whatever is finished and prints everything)
Full study = arms colour and grey x seeds 42 1 2 = 18 short trainings. Re-running skips finished runs. Research only."""
import argparse, csv, hashlib, io, json, math, random, re, shutil, subprocess, sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).parent
KAGGLE = Path("/kaggle/working").exists()
OUT = Path("/kaggle/working/exp08") if KAGGLE else Path("runs/exp08_out")
WORK = (Path("/kaggle/working") if KAGGLE else Path("runs")) / "exp08_cells"
CLASSES = ["normal", "ovalocyte", "teardrop", "burr_cell", "schistocyte_fragment", "stomatocyte"]      # fixed in the plan
ELS = {1: "normal", 2: "ovalocyte", 3: "schistocyte_fragment", 6: "burr_cell", 7: "teardrop"}          # Elsafty class numbers used (others not used)
SOURCES = ["tyas_rbc", "chula_rbc12", "elsafty_rbc"]
SIZE, CAP, MIN_N = 96, 2000, 30
FIELDS = ["path", "path_grey", "dataset", "label", "group", "sha256", "split"]


def wilson(k, n, z=1.96):
    if n == 0: return (None, None)
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return round(max(0.0, (c - h) / d), 4), round(min(1.0, (c + h) / d), 4)


def letterbox(im):
    """Pad to a square with the crop's own border colour (keeps the cell shape; no squashing), then resize. Same code for every source."""
    import numpy as np
    from PIL import Image
    im = im.convert("RGB"); w, h = im.size; a = np.asarray(im)
    ring = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]); bg = tuple(int(v) for v in np.median(ring, axis=0))
    s = max(w, h); canvas = Image.new("RGB", (s, s), bg); canvas.paste(im, ((s - w) // 2, (s - h) // 2))
    return canvas.resize((SIZE, SIZE), Image.LANCZOS)


def find_pack():
    for r in (Path("/kaggle/input"), Path("rbc_pack"), Path(".")):
        if r.exists():
            hit = next(iter(r.rglob("manifest_rbc_all.csv")), None)
            if hit: return hit.parent.parent
    sys.exit("STOP: rbc_pack not found. Attach the rbc_pack dataset (Add Input) and run again.")


def find_elsafty():
    for r in (Path("/kaggle/input"), Path("elsafty")):
        if r.exists():
            for p in r.rglob("*"):
                if p.is_dir() and p.name.lower() == "cropped images" and any(q.name.startswith("CROPPED") for q in p.iterdir()): return p
    sys.exit("STOP: the Elsafty 'Cropped images' folder was not found. Attach the Elsafty dataset (Add Input) and run again.")


def split_groups(rows, frac_train, rng):
    groups = sorted({r["group"] for r in rows}); rng.shuffle(groups); pos = {g: i / max(1, len(groups)) for i, g in enumerate(groups)}
    for r in rows: r["split"] = "train" if pos[r["group"]] < frac_train else "val"


def build():
    from PIL import Image
    man = OUT / "manifest_exp08_all.csv"
    if man.exists(): print("build already done:", man, "sha256", hashlib.sha256(man.read_bytes()).hexdigest()); return
    pack = find_pack(); els = find_elsafty(); print("pack:", pack, "\nElsafty:", els, flush=True); rows = []
    def put(src_im, dataset, label, group, key, idx):
        im = letterbox(src_im); name = f"{dataset}_{label}_{idx:05d}.png"; p = WORK / "colour" / dataset / label / name; g = WORK / "grey" / dataset / label / name
        p.parent.mkdir(parents=True, exist_ok=True); g.parent.mkdir(parents=True, exist_ok=True); im.save(p); im.convert("L").convert("RGB").save(g)
        rows.append(dict(path=str(p), path_grey=str(g), dataset=dataset, label=label, group=group, sha256=hashlib.sha256(im.tobytes()).hexdigest(), split=""))
    # Tyas and Chula: crops already made by build_rbc_manifest.py (capped at 2000 per class per source, de-duplicated)
    n = Counter()
    for r in csv.DictReader(open(next(iter(pack.rglob("manifest_rbc_all.csv"))), newline="", encoding="utf-8")):
        if r["dataset"] in ("tyas_rbc", "chula_rbc12") and r["label"] in CLASSES:
            p = Path(r["path"]); p = p if p.is_absolute() else pack / p
            put(Image.open(p), r["dataset"], r["label"], r["group"], r["sha256"], n[(r["dataset"], r["label"])]); n[(r["dataset"], r["label"])] += 1
    # Elsafty: tight crops, one folder per class, file name carries the slide ("Slide 10 (x,y,x,y).png"); group = slide; cap 2000 per class, seed 0
    rng = random.Random(0)
    for cd in sorted(els.iterdir()):
        m = re.search(r"Class (\d+)", cd.name)
        if not m or int(m.group(1)) not in ELS: continue
        lab = ELS[int(m.group(1))]; files = sorted(f.name for f in cd.rglob("*.png")); keep = files if len(files) <= CAP else sorted(rng.sample(files, CAP))
        print(f"Elsafty {cd.name}: {len(files)} files, using {len(keep)} as {lab}", flush=True)
        by_name = {f.name: f for f in cd.rglob("*.png")}
        for i, nm in enumerate(keep):
            s = re.match(r"Slide (\d+)", nm)
            if not s: sys.exit(f"STOP: Elsafty file name without a slide number: {nm}")
            put(Image.open(by_name[nm]), "elsafty_rbc", lab, "els:slide" + s.group(1), "", i)
    seen, uniq = set(), []
    for r in rows:
        k = r["sha256"]
        if k not in seen: seen.add(k); uniq.append(r)
    print("duplicates removed:", len(rows) - len(uniq)); rows = uniq
    OUT.mkdir(parents=True, exist_ok=True)
    def write(path, rs):
        with open(path, "w", newline="", encoding="utf-8") as f: w = csv.DictWriter(f, fieldnames=FIELDS); w.writeheader(); w.writerows(rs)
    write(man, rows)
    # colour-only check manifest: within each source, split by group 80/10/10-ish (train/val; test = val for this simple check)
    chk = []
    for s in SOURCES:
        rs = [dict(r) for r in rows if r["dataset"] == s]; split_groups(rs, 0.8, random.Random(2))
        for r in rs: r["split"] = "train" if r["split"] == "train" else "test"
        chk += rs
    write(OUT / "manifest_exp08_colourcheck.csv", chk)
    table = {s: dict(Counter(r["label"] for r in rows if r["dataset"] == s)) for s in SOURCES}
    slides = len({r["group"] for r in rows if r["dataset"] == "elsafty_rbc"})
    print(json.dumps(table, indent=2), "\nElsafty slides used:", slides, "\nmanifest sha256", hashlib.sha256(man.read_bytes()).hexdigest())
    (OUT / "build_report.json").write_text(json.dumps(dict(per_source_class=table, elsafty_slides=slides), indent=2))
    run("colour-only check (does colour alone predict the class within a source?)", None, colour_checks=True)


def run(title, cmd, colour_checks=False):
    print(f"\n===== {title} =====", flush=True)
    if colour_checks:
        for s in SOURCES:
            c = [sys.executable, HERE / "rbc_transfer_report.py", "--manifest", OUT / "manifest_exp08_colourcheck.csv", "--colour-source", s, "--scale", "--out", OUT / f"colour_only_{s}.json"]
            if subprocess.run(list(map(str, c))).returncode: print("colour check failed for", s)
        return
    print(" ".join(map(str, cmd)), flush=True)
    if subprocess.run(list(map(str, cmd))).returncode: sys.exit(f"\nSTEP FAILED: {title}. Copy the last 30 lines above and send them back.")


def train(arm, seeds):
    rows = list(csv.DictReader(open(OUT / "manifest_exp08_all.csv", newline="", encoding="utf-8"))); (OUT / "preds").mkdir(parents=True, exist_ok=True)
    for held in SOURCES:
        for seed in seeds:
            name = f"{arm}_hold_{held}_s{seed}"; dest = OUT / "preds" / f"{name}.csv"
            if dest.exists(): print("skip (finished):", name); continue
            rs = [dict(r) for r in rows if r["dataset"] != held]; split_groups(rs, 0.9, random.Random(1))
            rs += [dict(r, split="test") for r in rows if r["dataset"] == held]
            tr = {r["label"] for r in rs if r["split"] == "train"}; assert tr >= {r["label"] for r in rs}, "a class has no training rows in this direction"
            mp = OUT / f"manifest_{name}.csv"
            with open(mp, "w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=FIELDS + ["blurred"]); w.writeheader()
                for r in rs: w.writerow({**r, "path": r["path_grey"] if arm == "grey" else r["path"], "blurred": 0})
            rd = Path("runs") / f"exp08_{name}"
            run(f"train {name} (GPU)", [sys.executable, HERE / "train_classifier.py", "--manifest", mp, "--out", rd, "--epochs", 15, "--size", SIZE, "--patience", 4, "--seed", seed])
            shutil.copy(rd / "predictions_test.csv", dest); shutil.rmtree(rd, ignore_errors=True)


def report():
    """The rule from EXP08_PLAN.md, applied in code.
    direction passes for a class: sensitivity >= 0.60 and Wilson lower bound > 0.50, in at least 2 of the 3 seeds (class needs >= 30 test cells in the held-out source);
    a class 'transfers' in an arm if it is testable in >= 2 held-out directions and passes in every testable direction;
    final: 'transfers' only if it does so in BOTH arms (colour and grey-scale); colour only = 'possibly colour-driven'; else 'does not transfer'."""
    res = defaultdict(dict); seeds_seen = defaultdict(set)
    for f in sorted((OUT / "preds").glob("*.csv")) if (OUT / "preds").exists() else []:
        m = re.match(r"(colour|grey)_hold_(.+)_s(\d+)\.csv", f.name)
        if not m: continue
        arm, held, seed = m.group(1), m.group(2), int(m.group(3)); rows = list(csv.DictReader(open(f, newline=""))); cols = [c for c in rows[0] if c.startswith("pred_")]
        hit, tot = Counter(), Counter()
        for r in rows:
            p = max(cols, key=lambda c: float(r[c]))[5:]; tot[r["true"]] += 1; hit[r["true"]] += p == r["true"]
        res[(arm, held)][seed] = {c: dict(n=tot[c], k=hit[c], sens=round(hit[c] / tot[c], 4), wilson=wilson(hit[c], tot[c])) for c in tot}; seeds_seen[(arm, held)].add(seed)
    need = {(a, h): {42, 1, 2} for a in ("colour", "grey") for h in SOURCES}; complete = all(seeds_seen.get(k, set()) >= v for k, v in need.items())
    out = dict(complete=complete, missing=sorted(f"{a}/{h}: seeds {sorted(v - seeds_seen.get((a, h), set()))}" for (a, h), v in need.items() if v - seeds_seen.get((a, h), set())), per_direction={}, verdict={})
    for (arm, held), by_seed in sorted(res.items()):
        for c in CLASSES:
            vals = [(s, d[c]) for s, d in sorted(by_seed.items()) if c in d and d[c]["n"] >= MIN_N]
            if vals: out["per_direction"][f"{arm} | held-out {held} | {c}"] = dict(n=vals[0][1]["n"], seeds={s: (v["sens"], v["wilson"][0]) for s, v in vals},
                                                                                    passes=sum(v["sens"] >= 0.60 and (v["wilson"][0] or 0) > 0.50 for _, v in vals), of=len(vals))
    for c in CLASSES:
        arms = {}
        for arm in ("colour", "grey"):
            dirs = {h: out["per_direction"].get(f"{arm} | held-out {h} | {c}") for h in SOURCES}; dirs = {h: d for h, d in dirs.items() if d}
            ok = len(dirs) >= 2 and all(d["passes"] >= 2 for d in dirs.values()); arms[arm] = dict(testable_directions=sorted(dirs), transfers=ok)
        v = "transfers (colour and grey-scale)" if arms["colour"]["transfers"] and arms["grey"]["transfers"] else ("possibly colour-driven (passes in colour only)" if arms["colour"]["transfers"] else "does not transfer")
        out["verdict"][c] = dict(arms, final=v)
    (OUT / "exp08_summary.json").write_text(json.dumps(out, indent=2)); print(json.dumps(out, indent=2))
    for f in sorted(OUT.glob("colour_only_*.json")): print(f.name, json.dumps(json.load(open(f)).get("colour_only_baseline")))
    if not complete: print("\nINCOMPLETE: the rule needs every arm x held-out source x seed (42, 1, 2). Missing:", out["missing"])
    print("\nBefore closing the notebook press Save Version, so the files are kept (they are in", OUT, ").")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--stage", choices=["build", "colour", "train", "report"], required=True); ap.add_argument("--arm", choices=["colour", "grey"], default="colour")
    ap.add_argument("--seeds", type=int, nargs="+", default=[42, 1, 2]); a = ap.parse_args(); OUT.mkdir(parents=True, exist_ok=True)
    if a.stage == "build": build()
    elif a.stage == "colour": run("colour-only check (scaled features)", None, colour_checks=True)
    elif a.stage == "train": train(a.arm, a.seeds)
    else: report()


if __name__ == "__main__":
    sys.exit(main())
