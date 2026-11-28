/* Seeded fuzz test: 1,500 random/garbage records through the analysis engine, random bytes through every import parser,
   hostile profile bundles, and random inputs through the method-verification maths. Same seed = same cases.
   Run: node tests/fuzz.js [seed]   (exit code 1 on any crash or false pass) */
const path = require("path"), fs = require("fs"), J = path.join(__dirname, "..", "assets", "js") + path.sep;
["core", "rules-supplied", "units", "refs", "formulas", "insight", "interp", "morph-data", "api", "ai", "db", "zip", "importer", "lab-ops", "lab", "verify"].forEach(f => { try { require(J + f + ".js"); } catch (e) { } });
const B = globalThis.BTI; if (B.refs && B.refs.ready === false && B.refs.init) B.refs.init();
let seed = +process.argv[2] || 20261128; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
const fails = []; const note = (k, m) => { if (fails.length < 20) fails.push(k + ": " + m); };
(async () => {
  /* 1. engine */
  const keys = ["hb", "rbc", "hct", "mcv", "mch", "mchc", "rdw", "wbc", "plt", "neut", "lymph", "mono", "eos", "baso", "retic", "crp", "ferritin", "age"], odd = [0, -1, 1e9, 1e-9, NaN, Infinity, "abc", "", null, undefined, "1,5", "  7 ", "1e3", 0.0001, 999999];
  let n = 0;
  for (let i = 0; i < 1500; i++) { const d = {}; keys.forEach(k => { const t = rnd(); if (t < .35) return; d[k] = t < .55 ? pick(odd) : +(rnd() * (k === "plt" ? 900 : k === "wbc" ? 60 : k === "age" ? 100 : k === "hb" ? 20 : 300)).toFixed(2); }); if (rnd() < .3) d.sex = pick(["M", "F", "x", null, "", undefined]); try { JSON.stringify(B.runFull(d)); n++; } catch (e) { note("engine", e.message + " " + JSON.stringify(d).slice(0, 120)); } }
  console.log("engine:", n, "of 1500 cases ran");
  /* 2. import parsers (text, spreadsheet, Office and ZIP formats; PDF and image OCR need a browser and are covered by tests/browser): random bytes under every supported name, plus damaged real-looking text */
  const exts = ["csv", "tsv", "txt", "json", "xml", "hl7", "astm", "xlsx", "xls", "docx", "zip"], seeds = ["Patient ID,Age,Sex,Hb\nP1,30,F,12\n", "MSH|^~\\&|A|B|C|D|202001010000||ORU^R01|1|P|2.5\nOBX|1|NM|718-7^Hb||13.1|g/dL|||||F\n", "H|\\^&||||||||||P|1\nP|1\nR|1|^^^HGB|13.1|g/dL\nL|1|N", '{"resourceType":"Bundle","entry":[]}', "<a><b>1</b></a>"];
  let pn = 0;
  for (let i = 0; i < 400; i++) {
    let content = rnd() < .5 ? Buffer.from(Array.from({ length: Math.floor(rnd() * 400) }, () => Math.floor(rnd() * 256))) : Buffer.from(pick(seeds));
    if (content.length && rnd() < .5) { for (let k = 0; k < 3; k++) content[Math.floor(rnd() * content.length)] = Math.floor(rnd() * 256); if (rnd() < .3) content = content.subarray(0, Math.floor(content.length / 2)); }
    const name = "f" + i + "." + pick(exts), file = { name, type: "", size: content.length, arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.length), text: async () => content.toString("utf8") };
    try { const r = await Promise.race([B.importer.parseFile(file), new Promise((_, no) => setTimeout(() => no(new Error("timeout (hang)")), 8000))]); JSON.stringify(r); pn++; } catch (e) { if (/hang|TypeError|ReferenceError|RangeError|undefined|null/.test(e.message + e.name)) note("importer " + name, e.name + ": " + e.message.slice(0, 100)); else pn++; }
  }
  console.log("importer: 400 hostile files handled (clean error or result, no crash or hang):", pn);
  /* 3. profile import / apply */
  const bad = [null, 5, "x", [], {}, { kind: "labprofile-bundle" }, { kind: "labprofile-bundle", stores: [] }, { kind: "labprofile-bundle", stores: { evil: 1 } }, { kind: "labprofile-bundle", stores: { formulas: "text" } }, { kind: "labprofile-bundle", stores: {}, settings: { ai: { key: "x" } } }, { kind: "labprofile-bundle", stores: {}, settings: { refs: null } }];
  let pb = 0; bad.forEach((b, i) => { const v = B.labProfiles.validate(b); if (!v.errors.length) note("profile", "hostile bundle #" + i + " accepted"); else pb++; });
  const good = B.labProfiles.validate({ kind: "labprofile-bundle", software: B.VERSION, stores: { formulas: null }, settings: {} }); if (good.errors.length) note("profile", "valid bundle rejected: " + good.errors[0]); else pb++;
  console.log("profile validation:", pb, "of", bad.length + 1, "as expected");
  /* 4. verification maths: never pass without finite numbers and a finite limit */
  const V = B.verify, wild = () => pick([0, 0, 1, -1, 2, 5, 1e-12, 1e12, NaN, Infinity, rnd() * 100]), arr = k => Array.from({ length: k }, wild), prs = k => Array.from({ length: k }, () => [wild(), wild()]);
  let vv = 0; const finite = o => Object.values(o).every(x => x === null || typeof x === "boolean" || typeof x === "string" || (Array.isArray(x) ? x.every(y => y === null || isFinite(y)) : typeof x === "number" ? isFinite(x) : true));
  for (let i = 0; i < 3000; i++) {
    const lim = pick([NaN, 0, 5, 10, undefined]); let r, which = pick(["p", "c", "l", "o", "r"]);
    try { r = which === "p" ? V.precision(arr(2 + Math.floor(rnd() * 6)), lim) : which === "c" ? V.comparison(prs(3 + Math.floor(rnd() * 4)), lim) : which === "l" ? V.linearity(prs(3 + Math.floor(rnd() * 4)), lim) : which === "o" ? V.carryover(arr(3), arr(3), lim) : V.refcheck(arr(20 + Math.floor(rnd() * 5)), wild(), wild(), lim); } catch (e) { note("verify", e.message); continue; }
    if (r.error) { vv++; continue; }
    if (!finite(r)) note("verify " + which, "non-finite number in a successful result: " + JSON.stringify(r).slice(0, 120));
    else if (r.pass === true && which !== "r" && (lim == null || !isFinite(lim))) note("verify " + which, "PASS without a usable limit: " + JSON.stringify(r).slice(0, 120));
    else vv++;
  }
  console.log("verification maths: 3000 random cases, no false pass and no non-finite result:", vv === 3000);
  /* the reviewer's exact case */
  const z = V.linearity([[0, 0], [0, 1], [0, 2]], 5); if (!z.error || z.pass === true) note("verify", "all-zero expected values must be an error, got " + JSON.stringify(z));
  if (fails.length) { console.log("\nFAILURES\n" + fails.join("\n")); process.exit(1); } console.log("\nfuzz: all clean (seed " + (+process.argv[2] || 20261128) + ")");
})();
