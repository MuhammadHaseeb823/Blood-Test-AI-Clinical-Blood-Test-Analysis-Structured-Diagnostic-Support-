/* Hostile ZIP files must be rejected before they are expanded in memory. Run: node tests/zip-adversarial.js */
const path = require("path"), zlib = require("zlib"); globalThis.window = undefined;
require(path.join(__dirname, "..", "assets", "js", "core.js")); require(path.join(__dirname, "..", "assets", "js", "zip.js"));
const Z = globalThis.BTI.zip; let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const rejects = async (buf, re, m, lim) => { const t0 = Date.now(); try { await Z.read(buf, lim); ok(false, m + " (was accepted)"); } catch (e) { ok(re.test(e.message), m + " -> " + e.message.slice(0, 70)); } return Date.now() - t0; };
/* build a zip by hand so headers can lie */
function build(entries) {
  const parts = [], cd = []; let off = 0; const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16LE(v); return b; }, u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
  entries.forEach(e => { const name = Buffer.from(e.name), data = e.raw, lh = Buffer.concat([u32(0x04034b50), u16(20), u16(0), u16(e.method), u16(0), u16(0), u32(e.crc), u32(data.length), u32(e.usize), u16(name.length), u16(0), name, data]); parts.push(lh);
    cd.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0), u16(e.method), u16(0), u16(0), u32(e.crc), u32(data.length), u32(e.usize), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off), name])); off += lh.length; });
  const cdb = Buffer.concat(cd); return new Uint8Array(Buffer.concat(parts.concat([cdb, u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cdb.length), u32(off), u16(0)])));
}
(async () => {
  const crc = b => Z.crc32(new Uint8Array(b));
  // 1 honest zip works
  const good = Z.write([{ name: "a.txt", data: "hello" }]); const r = await Z.read(good); ok(Buffer.from(r["a.txt"]).toString() === "hello", "a normal ZIP still reads");
  // 2 bomb: 120 MB of zeros declared honestly -> rejected by the declared total before inflating
  const zeros = Buffer.alloc(120e6), def = zlib.deflateRawSync(zeros); const t1 = await rejects(build([{ name: "bomb.bin", method: 8, raw: def, crc: crc(zeros), usize: zeros.length }]), /larger than|more than/, "120 MB bomb with an honest header");
  ok(t1 < 3000, "rejected quickly (" + t1 + " ms), before decompression");
  // 3 liar: header says 10 bytes, data expands to 5 MB -> stopped while inflating
  const five = Buffer.alloc(5e6, 65), def5 = zlib.deflateRawSync(five); await rejects(build([{ name: "liar.bin", method: 8, raw: def5, crc: crc(five), usize: 10 }]), /expands beyond|does not match/, "header understates the real size");
  // 4 CRC mismatch
  const small = Buffer.from("integrity test data"), ds = zlib.deflateRawSync(small); await rejects(build([{ name: "x.txt", method: 8, raw: ds, crc: 12345, usize: small.length }]), /integrity/, "wrong CRC");
  // 5 too many files
  const many = []; for (let i = 0; i < 205; i++) many.push({ name: "f" + i + ".txt", method: 0, raw: Buffer.from("a"), crc: crc(Buffer.from("a")), usize: 1 }); await rejects(build(many), /more than 200/, "205 entries");
  // 6 path traversal
  await rejects(build([{ name: "../evil.txt", method: 0, raw: Buffer.from("a"), crc: crc(Buffer.from("a")), usize: 1 }]), /Unsafe path/, "path traversal name");
  // 7 truncated / garbage
  await rejects(new Uint8Array([1, 2, 3, 4, 5]), /Not a valid ZIP/, "garbage bytes");
  const tr = build([{ name: "x.txt", method: 0, raw: Buffer.from("abcdef"), crc: crc(Buffer.from("abcdef")), usize: 6 }]); await rejects(tr.slice(0, tr.length - 30), /Not a valid ZIP|Corrupt/, "truncated archive");
  console.log(`\n${pass}/${pass + fail} ZIP checks passed`); process.exit(fail ? 1 : 0);
})();
