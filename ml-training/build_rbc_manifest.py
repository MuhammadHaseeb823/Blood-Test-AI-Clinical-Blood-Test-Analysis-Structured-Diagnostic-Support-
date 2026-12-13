#!/usr/bin/env python3
"""Build the red cell v0.2.0 manifests (all sources, plus three leave-one-source-out manifests). Plan: RBC_V020_PLAN.md (fixed 13 Dec 2026).

  python build_rbc_manifest.py --discover --tyas DIR --chula DIR      (Elsafty manifest optional for --discover)
  python build_rbc_manifest.py --elsafty-manifest manifest_resplit.csv --tyas DIR --chula DIR --work cells_out --out-dir rbc_manifests

--elsafty-manifest : the slide-level manifest made earlier for the red cell model v0.1.0 (columns path,label,group,split,...)
--tyas  : folder of the unzipped Tyas RBCdataset (one sub-folder per class, any depth)
--chula : folder of the unzipped Chula-RBC-12 dataset (a 'Dataset' folder of images and a 'Label' folder of .txt files: x y class per line)
Writes everything the Kaggle run needs into one folder ('rbc_pack': crops plus manifests, paths relative to it). --elsafty-manifest is optional: without it the two-source experiment (Tyas and Chula) is built.
Stops and prints the folder names if one matches no rule (no guessing). The Chula point labels are cropped 80 x 80 around the point."""
import argparse, csv, hashlib, io, random, re, sys
from collections import Counter, defaultdict
from pathlib import Path

IMG = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}
CAP, CROP = 2000, 80
ELS = [("borderline", None), ("angled", None), ("overlap", None), ("two", None), ("three", None), ("round", "normal"), ("oval", "ovalocyte"),
       ("burr", "burr_cell"), ("fragment", "schistocyte_fragment"), ("tear", "teardrop")]
TYAS = [("elliptocyte", "ovalocyte"), ("pencil", "pencil_cell"), ("tear", "teardrop"), ("acanth", "acanthocyte"), ("acanto", "acanthocyte"), ("stomato", "stomatocyte"),
        ("target", "target_cell"), ("spher", "spherocyte"), ("spero", "spherocyte"), ("hypochrom", "hypochromic"), ("normal", "normal")]
CHULA = {0: "normal", 3: "spherocyte", 4: "target_cell", 5: "stomatocyte", 6: "ovalocyte", 7: "teardrop", 8: "burr_cell", 9: "schistocyte_fragment",
         11: "hypochromic", 12: "ovalocyte"}   # 1 macrocyte, 2 microcyte (size depends on scale), 10 uncategorised: not used
FIELDS = ["path", "dataset", "label", "group", "sha256", "width", "height", "sharpness", "blurred", "licence", "split"]


def safe(name):
    """Kaggle refuses file names with # and other special characters: keep letters, digits, underscore, dot and hyphen only."""
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", str(name)).strip("_")


def rule(name, table):
    n = name.lower()
    for key, lab in table:
        if key in n: return lab, True
    return None, False


def split_by_group(rows, rng):
    groups = sorted({r["group"] for r in rows}); rng.shuffle(groups)
    pos = {g: i / max(1, len(groups)) for i, g in enumerate(groups)}
    for r in rows: r["split"] = "train" if pos[r["group"]] < 0.8 else ("val" if pos[r["group"]] < 0.9 else "test")


def cap(rows, rng):
    by = defaultdict(list)
    for r in rows: by[r["label"]].append(r)
    out = []
    for lab in sorted(by):
        v = sorted(by[lab], key=lambda r: r["path"])
        out += v if len(v) <= CAP else rng.sample(v, CAP)
    return out


def load_elsafty(path, discover):
    rows = list(csv.DictReader(open(path, newline="", encoding="utf-8"))); unknown = Counter(); out = []
    for r in rows:
        lab, known = rule(r["label"], ELS)
        if not known: unknown[r["label"]] += 1; continue
        if lab is None: continue
        out.append(dict(path=r["path"], dataset="elsafty_rbc", label=lab, group="els:" + r.get("group", ""), sha256=r.get("sha256", ""),
                        width=r.get("width", ""), height=r.get("height", ""), sharpness="", blurred=0, licence="CC BY 4.0", split=r["split"]))
    if discover: print("Elsafty labels in manifest:", dict(Counter(r["label"] for r in rows)))
    if unknown: sys.exit(f"Elsafty labels with no rule: {dict(unknown)}. Amend the table in the plan first.")
    return out


def load_tyas(root, work, discover):
    """Tyas RBCdataset: nine zips, one per class (e.g. '6 TARGETSEL 851.zip'), or already-unzipped class folders. Zips are read in place."""
    import zipfile
    from PIL import Image
    unknown = Counter(); out = []; found = Counter()
    sources = [(p.stem, p, None) for p in sorted(Path(root).rglob("*.zip"))]
    for p in sorted(q for q in Path(root).rglob("*") if q.suffix.lower() in IMG): sources.append((p.parent.name, None, p))
    for name, zp, single in sources:
        lab, known = rule(name, TYAS)
        if not known: unknown[name] += 1; continue
        if zp is not None:
            zf = zipfile.ZipFile(zp)
            for n in sorted(x for x in zf.namelist() if Path(x).suffix.lower() in IMG and "__MACOSX" not in x):
                data = zf.read(n); im = Image.open(io.BytesIO(data)).convert("RGB"); dest = Path(work) / "tyas" / lab / (safe(Path(zp).stem) + f"_{found[name]:05d}.png")
                found[name] += 1
                if not discover: dest.parent.mkdir(parents=True, exist_ok=True); im.save(dest)
                out.append(dict(path=str(dest), dataset="tyas_rbc", label=lab, group="tyas:" + Path(zp).stem + ":" + Path(n).stem, sha256=hashlib.sha256(data).hexdigest(),
                                width=im.size[0], height=im.size[1], sharpness="", blurred=0, licence="CC BY 4.0", split=""))
        else:
            data = single.read_bytes(); im = Image.open(io.BytesIO(data)).convert("RGB"); found[name] += 1
            out.append(dict(path=str(single), dataset="tyas_rbc", label=lab, group="tyas:" + single.stem, sha256=hashlib.sha256(data).hexdigest(), width=im.size[0],
                            height=im.size[1], sharpness="", blurred=0, licence="CC BY 4.0", split=""))
    if discover: print("Tyas classes found (images per zip or folder):", dict(found)); print("Tyas mapped labels:", dict(Counter(r["label"] for r in out)))
    if unknown: sys.exit(f"Tyas zips or folders with no rule: {dict(unknown)}. Amend the table in the plan first.")
    if not out: sys.exit("Tyas: no images found. Check the folder.")
    return out


def load_chula(root, work, discover):
    from PIL import Image
    imgs = {p.stem: p for p in Path(root).rglob("*") if p.suffix.lower() in IMG and "label" not in [q.name.lower() for q in p.parents][:1]}
    labs = [p for p in Path(root).rglob("*.txt") if p.stem in imgs]
    if discover: print("Chula images:", len(imgs), "label files matched:", len(labs))
    if not labs: sys.exit("Chula: no label .txt file matches an image name. Check the folder (Dataset and Label folders).")
    out, bad, skipped = [], Counter(), 0; half = CROP // 2
    for lp in sorted(labs):
        im = Image.open(imgs[lp.stem]).convert("RGB")
        for i, line in enumerate(lp.read_text().splitlines()):
            f = re.split(r"[,\s]+", line.strip())
            if len(f) < 3: continue
            x, y, c = int(float(f[0])), int(float(f[1])), int(float(f[2]))
            if c not in CHULA:
                if c not in (1, 2, 10): bad[c] += 1
                continue
            if x - half < 0 or y - half < 0 or x + half > im.size[0] or y + half > im.size[1]: skipped += 1; continue
            crop = im.crop((x - half, y - half, x + half, y + half)); dest = Path(work) / "chula" / CHULA[c] / f"{safe(lp.stem)}_{i}.png"
            if not discover: dest.parent.mkdir(parents=True, exist_ok=True); crop.save(dest)
            out.append(dict(path=str(dest), dataset="chula_rbc12", label=CHULA[c], group="chula:" + lp.stem, sha256=hashlib.sha256(crop.tobytes()).hexdigest(),
                            width=CROP, height=CROP, sharpness="", blurred=0, licence="MIT text in repository (Chula PIC Lab 2021); ethics not stated", split=""))
    if bad: sys.exit(f"Chula class numbers with no rule: {dict(bad)}")
    print("Chula crops skipped near the border:", skipped)
    return out


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS); w.writeheader(); w.writerows(rows)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--elsafty-manifest", default=""); ap.add_argument("--tyas", required=True); ap.add_argument("--chula", required=True)
    ap.add_argument("--work", default="rbc_pack/cells"); ap.add_argument("--out-dir", default="rbc_pack/manifests"); ap.add_argument("--discover", action="store_true")
    a = ap.parse_args(); rng = random.Random(0)
    els = load_elsafty(a.elsafty_manifest, a.discover) if a.elsafty_manifest else []
    tyas, chula = load_tyas(a.tyas, a.work, a.discover), load_chula(a.chula, a.work, a.discover)
    if a.discover: print("counts: elsafty", len(els), "tyas", len(tyas), "chula", len(chula)); return
    for rows in (tyas, chula): split_by_group(rows, rng)
    src = {"tyas_rbc": cap(tyas, rng), "chula_rbc12": cap(chula, rng)}
    if els: src = {"elsafty_rbc": cap(els, rng), **src}
    pack = Path(a.out_dir).resolve().parent
    for v in src.values():
        for r in v:
            try: r["path"] = Path(r["path"]).resolve().relative_to(pack).as_posix()
            except ValueError: pass   # Elsafty paths stay as they are (they live outside the pack)
    out = Path(a.out_dir); out.mkdir(parents=True, exist_ok=True); rep = {}
    def dedup(rows):
        seen, u = set(), []
        for r in rows:
            k = r["sha256"] or r["path"]
            if k not in seen: seen.add(k); u.append(r)
        return u
    allrows = dedup(sum(src.values(), [])); write(out / "manifest_rbc_all.csv", allrows)
    rep["all"] = {k: dict(Counter(r["label"] for r in v)) for k, v in src.items()}
    for held in src:
        rows = [dict(r) for k, v in src.items() for r in v]; rows = dedup(rows)
        rest = [r for r in rows if r["dataset"] != held]; split_by_group(rest, random.Random(1))
        for r in rest:
            if r["split"] == "test": r["split"] = "val"   # the only test rows in a hold-out manifest are the held-out source
        for r in rows:
            if r["dataset"] == held: r["split"] = "test"
        write(out / f"manifest_rbc_hold_{held}.csv", rows)
        tr = Counter(r["label"] for r in rows if r["split"] == "train"); te = Counter(r["label"] for r in rows if r["split"] == "test")
        rep[f"hold_{held}"] = dict(train=dict(tr), test=dict(te), untestable_classes=sorted(set(tr) - set(te)), unlearnable_classes=sorted(set(te) - set(tr)))
    import json; (out / "manifest_report.json").write_text(json.dumps(rep, indent=2)); print(json.dumps(rep, indent=2))


if __name__ == "__main__": main()
