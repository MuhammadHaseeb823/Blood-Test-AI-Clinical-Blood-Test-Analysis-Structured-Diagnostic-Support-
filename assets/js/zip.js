/* Minimal ZIP reader (stored + deflate via DecompressionStream) and writer (stored) — used for XLSX/DOCX import and export.
   No external libraries. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const te = new TextEncoder(), td = new TextDecoder("utf-8");

  let CRC = null;
  const crc32 = u8 => {
    if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  };
  async function inflateRaw(u8) {
    if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress ZIP-based files (DecompressionStream missing). Export the file as CSV instead.");
    const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(u8); w.close();
    const buf = await new Response(ds.readable).arrayBuffer(); return new Uint8Array(buf);
  }

  BTI.zip = {
    crc32,
    /* → { "path/in/zip": Uint8Array } */
    async read(buffer) {
      const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
      if (e < 0) throw new Error("Not a valid ZIP/Office file.");
      const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {};
      for (let i = 0; i < n; i++) {
        if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Corrupt ZIP directory.");
        const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
        const name = td.decode(u8.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
        const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true), start = off + 30 + lnl + lxl, data = u8.subarray(start, start + csize);
        if (name.endsWith("/")) continue;
        out[name] = method === 0 ? data.slice() : method === 8 ? await inflateRaw(data) : null;
      }
      return out;
    },
    text(u8) { return td.decode(u8); },
    /* files: [{name, data: string|Uint8Array}] → Uint8Array */
    write(files) {
      const parts = [], cds = []; let offset = 0;
      const u16 = v => new Uint8Array([v & 255, (v >> 8) & 255]), u32 = v => new Uint8Array([v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]);
      const cat = arr => { const l = arr.reduce((a, b) => a + b.length, 0), o = new Uint8Array(l); let q = 0; arr.forEach(b => { o.set(b, q); q += b.length; }); return o; };
      const DT = 0x5A21, DD = 0x2D21; /* fixed DOS time/date */
      files.forEach(f => {
        const name = te.encode(f.name), data = typeof f.data === "string" ? te.encode(f.data) : f.data, crc = crc32(data);
        const lh = cat([u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(DT), u16(DD), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name]);
        parts.push(lh, data);
        cds.push(cat([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(DT), u16(DD), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]));
        offset += lh.length + data.length;
      });
      const cd = cat(cds), end = cat([u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0)]);
      return cat(parts.concat([cd, end]));
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
