#!/usr/bin/env python3
"""Download a few open datasets into datasets/<dataset_id>/ (run on YOUR machine; needs internet).
Only datasets with a direct public file link are automated. Read each licence first, then set licence_verified=YES in
dataset_register.csv - prepare_data.py skips anything not verified.

  python fetch_datasets.py chula_rbc12        # Zenodo 5656057, md5-checked
  python fetch_datasets.py nhanes_cbc         # CDC NHANES 2021-2023 CBC + demographics -> CSV
PBC (Mendeley) has no stable direct link: download "Download All" in the browser and unzip into datasets/pbc/.
"""
import hashlib, sys, urllib.request, zipfile
from pathlib import Path

SOURCES = {
    "chula_rbc12": dict(url="https://zenodo.org/records/5656057/files/Chula-PIC-Lab/Chula-RBC-12-Dataset-v1.1.zip?download=1",
                        md5="91f70961e465ca9fce449bd5aa4c18db", kind="zip"),
}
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
    if name in SOURCES:
        s = SOURCES[name]; z = get(s["url"], Path("downloads") / f"{name}.zip")
        if md5(z) != s["md5"]:
            print("CHECKSUM MISMATCH - do not use this file"); return 2
        out = Path("datasets") / name; out.mkdir(parents=True, exist_ok=True)
        zipfile.ZipFile(z).extractall(out)
        print("extracted to", out, "- now crop/arrange images as datasets/<id>/<class>/ and register the licence.")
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
