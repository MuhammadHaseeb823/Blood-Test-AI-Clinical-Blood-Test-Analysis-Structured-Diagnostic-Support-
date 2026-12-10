#!/usr/bin/env python3
"""One-minute check: can this machine reach figshare at all? Prints what the server answers for the Park (26781052) and Bodzas (22680517) datasets.
Changes nothing and downloads nothing big."""
import json, sys, urllib.request, urllib.error
sys.path.insert(0, __file__.rsplit("/", 1)[0] or ".")
from remote_zip import UA
for art in (26781052, 22680517):
    print("== article", art)
    try:
        req = urllib.request.Request(f"https://api.figshare.com/v2/articles/{art}", headers=UA)
        with urllib.request.urlopen(req, timeout=60) as r:
            files = json.load(r)["files"]; print("  API ok:", [(f["name"], f["size"], f["id"]) for f in files])
        f = files[0]
        for url in (f["download_url"], f"https://figshare.com/ndownloader/files/{f['id']}"):
            req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-99"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r: print("  ", url.split("/")[2], "-> HTTP", r.status, r.headers.get("Content-Type"), r.headers.get("Content-Range"), r.read(4))
            except urllib.error.HTTPError as e: print("  ", url.split("/")[2], "-> HTTP", e.code, e.reason)
    except urllib.error.HTTPError as e: print("  API -> HTTP", e.code, e.reason, "| server says:", e.read(150))
    except Exception as e: print("  failed:", repr(e)[:200])
