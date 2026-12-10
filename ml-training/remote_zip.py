#!/usr/bin/env python3
"""Read single files out of a huge remote zip WITHOUT downloading all of it (HTTP Range requests). Used for the 46 GB Bodzas WBC zip.

  from remote_zip import open_figshare_zip
  zf = open_figshare_zip(26,  article=22680517)   # or RemoteFile(url)
  names = zf.namelist(); data = zf.read(names[0])

Only the zip index (a few MB) and the members you read are transferred. Falls back with a clear error if the server does not support ranges."""
import io, json, os, time, urllib.request, urllib.error, zipfile

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Accept": "*/*"}


def _open(url, headers=None, timeout=120, tries=6):
    """urlopen with a normal browser identity and patient retries (figshare answers 403/429/5xx when it is busy or dislikes the default Python client)."""
    last = None
    for k in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={**UA, **(headers or {})}), timeout=timeout)
        except urllib.error.HTTPError as e:
            last = e
            if e.code not in (403, 429, 500, 502, 503, 504): raise
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            last = e
        time.sleep(15 * (k + 1))
    raise RuntimeError(f"could not open {url} after {tries} tries: {last}")


def figshare_files(article):
    return json.load(_open(f"https://api.figshare.com/v2/articles/{article}"))["files"]


def _md5(path):
    import hashlib
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(8 << 20), b""): h.update(b)
    return h.hexdigest()


def download_figshare(article, dest, index=0):
    """Download figshare article file #index to dest. Resumes a partial file, tries every known download address,
    refuses 'challenge' pages (HTTP 202 / HTML instead of the file), prints what the server really answers, falls back to curl,
    and checks size + MD5 against figshare's own record before accepting."""
    import shutil, subprocess
    f = figshare_files(article)[index]; size = int(f["size"]); part = dest + ".part"; md5 = (f.get("computed_md5") or f.get("supplied_md5") or "").lower()
    print(f"figshare file: {f.get('name')} size {size} md5 {md5 or '?'}", flush=True)
    if os.path.exists(dest) and os.path.getsize(dest) == size: return dest
    urls = [f["download_url"], f"https://ndownloader.figshare.com/files/{f['id']}", f"https://figshare.com/ndownloader/files/{f['id']}"]
    def done(): return os.path.exists(part) and os.path.getsize(part) == size
    for rnd in range(4):
        for url in urls:
            if done(): break
            have = os.path.getsize(part) if os.path.exists(part) else 0
            try:
                with _open(url, {"Range": f"bytes={have}-"} if have else None, timeout=300, tries=2) as r:
                    ct = r.headers.get("Content-Type", ""); cl = r.headers.get("Content-Length", "?")
                    print(f"  {url.split('/')[2]} -> HTTP {r.status}, type {ct}, length {cl}", flush=True)
                    if r.status not in (200, 206) or ct.startswith("text/") or (cl.isdigit() and int(cl) < 1_000_000):
                        print("  not the file (a challenge/error page); first bytes:", r.read(200)[:200], flush=True); time.sleep(20); continue
                    if have and r.status != 206: have = 0
                    got = have; nxt = got + (256 << 20)
                    with open(part, "ab" if have else "wb") as o:
                        while True:
                            b = r.read(8 << 20)
                            if not b: break
                            o.write(b); got += len(b)
                            if got >= nxt: nxt = got + (256 << 20); print(f"    {got / 1e9:.2f} of {size / 1e9:.2f} GB", flush=True)
            except Exception as e:
                print("  interrupted:", repr(e)[:200], flush=True); time.sleep(20)
        if done(): break
        if shutil.which("curl"):
            print("  trying curl ...", flush=True)
            for url in urls:
                subprocess.run(["curl", "-L", "-sS", "--retry", "5", "-C", "-", "-A", UA["User-Agent"], "-H", "Accept: */*", "-o", part, url])
                if done(): break
        if done(): break
        time.sleep(30)
    if not done(): raise RuntimeError(f"download incomplete for article {article}: have {os.path.getsize(part) if os.path.exists(part) else 0} of {size} bytes")
    if md5 and _md5(part) != md5: raise RuntimeError("downloaded file does not match figshare's MD5 - not using it")
    os.replace(part, dest); print("download complete and verified", flush=True); return dest


class RemoteFile(io.RawIOBase):
    def __init__(self, url, block=4 * 1024 * 1024, retries=5):
        self.url, self.block, self.retries, self.pos, self.cache = url, block, retries, 0, {}
        with _open(url, {"Range": "bytes=0-0"}, timeout=60) as r:
            if r.status != 206: raise RuntimeError(f"server does not support Range requests (HTTP {r.status})")
            self.size = int(r.headers["Content-Range"].split("/")[-1])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else (self.pos + off if whence == 1 else self.size + off); return self.pos
    def _fetch(self, start, end):
        for k in range(self.retries):
            try:
                with _open(self.url, {"Range": f"bytes={start}-{end}"}, tries=2) as r: return r.read()
            except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
                if k == self.retries - 1: raise
                time.sleep(2 * (k + 1))
    def read(self, n=-1):
        if n is None or n < 0: n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0: return b""
        out = bytearray(); p, end = self.pos, self.pos + n
        while p < end:
            b = p // self.block
            if b not in self.cache:
                if len(self.cache) > 8: self.cache.pop(next(iter(self.cache)))
                self.cache[b] = self._fetch(b * self.block, min((b + 1) * self.block, self.size) - 1)
            blk = self.cache[b]; off = p - b * self.block; take = min(len(blk) - off, end - p); out += blk[off:off + take]; p += take
        self.pos = end; return bytes(out)
    def readinto(self, buf):
        d = self.read(len(buf)); buf[:len(d)] = d; return len(d)


def figshare_url(article, index=0):
    return figshare_files(article)[index]["download_url"]


def open_figshare_zip(article, index=0):
    return zipfile.ZipFile(RemoteFile(figshare_url(article, index)))
