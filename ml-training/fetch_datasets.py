"""Download cleared datasets into datasets/<dataset_id>/ (run on YOUR machine; needs internet).
Only the sets marked licence_verified=YES in dataset_register.csv are offered. prepare_data.py skips anything not verified.

  python fetch_datasets.py elsafty_rbc          # Figshare 25599981, md5 from the Figshare API
  python fetch_datasets.py bodzas_wbc           # Figshare 22680517, ~46 GB - needs disk space
  python fetch_datasets.py park_multifocus_wbc  # Figshare 26781052, ~2.3 GB
  python fetch_datasets.py ku_optofil_pbc       # Zenodo 17333317, ~0.57 GB, md5 from the Zenodo API
  python fetch_datasets.py nhanes_cbc           # reference intervals ONLY (NCHS agreement: statistical analysis)
Acevedo (pbc) and AneRBC v1 have no stable direct link: download from Mendeley in the browser into datasets/<id>/.
Chula-RBC-12, Raabin, TXL-PBC, LISC, ThalassemiaPBS and the Zenodo RBC compilation are NOT cleared and not offered.
"""
import hashlib, json, sys, urllib.request, zipfile
from pathlib import Path

FIGSHARE = {"elsafty_rbc": 25599981, "bodzas_wbc": 22680517, "park_multifocus_wbc": 26781052}
ZENODO = {"ku_optofil_pbc": 17333317}
NHANES = {  # file names from the CDC cycle pages; verify the URLs on wwwn.cdc.gov if a download fails
    "CBC_L": "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/CBC_L.xpt",
    "DEMO_L": "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DEMO_L.xpt",
}


def get(url, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    print("downloading", url)
    urllib.request.urlretrieve(url, dest)
    return dest


def md5(p: Path):
    h = hashlib.md5()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


def main():
    if len(sys.argv) < 2:
        print(__doc__); return 1
    name = sys.argv[1]
    if name in FIGSHARE or name in ZENODO:
        if name in FIGSHARE:
            meta = json.load(urllib.request.urlopen(f"https://api.figshare.com/v2/articles/{FIGSHARE[name]}"))
            if meta.get("license", {}).get("name") not in ("CC BY 4.0", "CC0"):
                print("LICENCE CHANGED:", meta.get("license"), "- stop and re-check"); return 3
            files = [(f["name"], f["download_url"], f.get("computed_md5")) for f in meta["files"]]
        else:
            meta = json.load(urllib.request.urlopen(f"https://zenodo.org/api/records/{ZENODO[name]}"))
            if "cc-by-4.0" not in json.dumps(meta.get("metadata", {}).get("license", {})):
                print("LICENCE CHANGED - stop and re-check"); return 3
            files = [(f["key"], f["links"]["self"], f["checksum"].split(":")[-1]) for f in meta["files"]]
        out = Path("datasets") / name; out.mkdir(parents=True, exist_ok=True)
        for fn, url, sum_ in files:
            dest = get(url, Path("downloads") / name / fn)
            if sum_ and md5(dest) != sum_:
                print("CHECKSUM MISMATCH - do not use", fn); return 2
            if fn.endswith(".zip"):
                zipfile.ZipFile(dest).extractall(out)
            else:
                (out / fn).write_bytes(dest.read_bytes())
        print("done:", out, "- see dataset_register.csv for the credit line and split advice.")
        return 0
    if name == "nhanes_cbc":
        import pandas as pd
        d = {k: pd.read_sas(get(u, Path("downloads") / f"{k}.xpt"), format="xport") for k, u in NHANES.items()}
        df = d["CBC_L"].merge(d["DEMO_L"][["SEQN", "RIAGENDR", "RIDAGEYR"]], on="SEQN", how="left")
        ren = {"LBXWBCSI": "wbc", "LBXRBCSI": "rbc", "LBXHGB": "hb", "LBXHCT": "hct", "LBXMCVSI": "mcv", "LBXMCHSI": "mch",
               "LBXMC": "mchc", "LBXRDW": "rdw", "LBXPLTSI": "plt", "RIDAGEYR": "age"}
        df = df.rename(columns=ren); df["sex"] = df["RIAGENDR"].map({1: "M", 2: "F"})
        Path("datasets").mkdir(exist_ok=True); df.to_csv("datasets/nhanes_cbc_2021_2023.csv", index=False)
        print("wrote datasets/nhanes_cbc_2021_2023.csv", len(df), "rows. Units: hb g/dL, mch pg, mchc g/dL - check against the app's units.")
        return 0
    print("unknown dataset", name); return 1


if __name__ == "__main__":
    sys.exit(main())
