#!/usr/bin/env python3
"""Read single files out of a huge remote zip WITHOUT downloading all of it (HTTP Range requests). Used for the 46 GB Bodzas WBC zip.

  from remote_zip import open_figshare_zip
  zf = open_figshare_zip(26,  article=22680517)   # or RemoteFile(url)
  names = zf.namelist(); data = zf.read(names[0])

Only the zip index (a few MB) and the members you read are transferred. Falls back with a clear error if the server does not support ranges."""
import io, json, time, urllib.request, urllib.error, zipfile


class RemoteFile(io.RawIOBase):
    def __init__(self, url, block=4 * 1024 * 1024, retries=5):
        self.url, self.block, self.retries, self.pos, self.cache = url, block, retries, 0, {}
        req = urllib.request.Request(url, headers={"Range": "bytes=0-0"})
        with urllib.request.urlopen(req, timeout=60) as r:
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
                req = urllib.request.Request(self.url, headers={"Range": f"bytes={start}-{end}"})
                with urllib.request.urlopen(req, timeout=120) as r: return r.read()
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
    m = json.load(urllib.request.urlopen(f"https://api.figshare.com/v2/articles/{article}", timeout=60))
    return m["files"][index]["download_url"]


def open_figshare_zip(article, index=0):
    return zipfile.ZipFile(RemoteFile(figshare_url(article, index)))
