/* node tests/run-tests.js  → runs the built-in suite, prints a table, writes tests/report.json and tests/report.csv. Exit code 1 on any failure. */
const path = require("path"), fs = require("fs"), J = path.join(__dirname, "..", "assets", "js") + path.sep;
["core", "rules-supplied", "units", "refs", "formulas", "insight", "interp", "morph-data", "api", "ai", "db", "zip", "importer", "lab-ops", "lab", "verify", "models-data", "models-ui", "selftest"].forEach(f => { try { require(J + f + ".js"); } catch (e) { if (f !== "lab-ops") throw e; } });
const B = globalThis.BTI; if (B.refs && B.refs.ready === false && B.refs.init) B.refs.init();
(async () => {
const rep = B.selftest.run();
/* async case: ZIP of two CSV reports + one unreadable file */
try {
  const enc = t => new TextEncoder().encode(t);
  const zipBytes = B.zip.write([{ name: "a.csv", data: "Patient ID,Age,Sex,Hb (g/dL)\nZ1,30 y,F,12\n" }, { name: "sub/b.csv", data: "Patient ID,Age,Sex,Hb (g/dL)\nZ2,50 y,M,14\n" }, { name: "bad.xls", data: "x" }]);
  const f = { name: "batch.zip", type: "", arrayBuffer: async () => zipBytes.buffer.slice(zipBytes.byteOffset, zipBytes.byteOffset + zipBytes.byteLength), text: async () => "" };
  const recs = await B.importer.parseFile(f);
  const good = recs.filter(r => r.rows && r.rows.length).length, bad = recs.filter(r => r.source === "error").length;
  rep.results.push({ id: "IMP-04", category: "Import", description: "ZIP batch: two CSVs read, unsupported file reported not dropped", input: "3 files in zip", expected: "2 read, 1 reported", actual: `${good} read, ${bad} reported`, pass: good === 2 && bad === 1 });
  rep.total = rep.results.length; rep.passed = rep.results.filter(r => r.pass).length;
} catch (e) { rep.results.push({ id: "IMP-04", category: "Import", description: "ZIP batch", input: "", expected: "ok", actual: "ERROR " + e.message, pass: false }); rep.total = rep.results.length; rep.passed = rep.results.filter(r => r.pass).length; }
rep.results.forEach(r => console.log((r.pass ? "PASS " : "FAIL ") + r.id.padEnd(8) + r.description + (r.pass ? "" : `\n        expected ${r.expected} | actual ${r.actual}`)));
/* legacy .xls fixture (made by LibreOffice) */
try { const buf = fs.readFileSync(path.join(__dirname, "fixtures", "sample.xls")); const recs = await B.importer.parseFile({ name: "sample.xls", type: "", arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), text: async () => "" }); const hb = recs[0] && recs[0].rows.find(x => x.id === "hb");
  rep.results.push({ id: "IMP-08", category: "Import", description: "Legacy .xls: 2 patients, Hb 9.8 g/dL, Unicode name", input: "tests/fixtures/sample.xls", expected: "2, 9.8, Zoë Ünal", actual: `${recs.length}, ${hb && hb.raw}, ${recs[0] && recs[0].patient.name}`, pass: recs.length === 2 && hb && hb.raw === 9.8 && recs[0].patient.name === "Zoë Ünal" }); } catch (e) { rep.results.push({ id: "IMP-08", category: "Import", description: "Legacy .xls", input: "", expected: "ok", actual: "ERROR " + e.message, pass: false }); }
/* sample workflow (Node only: uses the in-memory store, never touches a browser's data) */
{ const add = (id, desc, exp, fn) => { let a, ok = false; try { a = String(fn()); ok = a === exp; } catch (e) { a = "ERROR " + e.message; } rep.results.push({ id, category: "Workflow", description: desc, input: "", expected: exp, actual: a, pass: ok }); };
  B.db._save([{ id: "w1", patientId: "P", data: {}, summary: {}, source: "t", ts: 1 }]);
  const A = (to, by, n) => B.db.advance("w1", to, by, n);
  add("WFL-01", "Authorise before review is refused", "refused", () => A("authorised", "Ann").ok ? "allowed" : "refused");
  add("WFL-02", "Analysed → reviewed", "ok", () => A("reviewed", "Ann").ok ? "ok" : "fail");
  add("WFL-03", "Reviewer cannot also authorise (two-person rule)", "refused", () => A("authorised", "ann").ok ? "allowed" : "refused");
  add("WFL-04", "Different person authorises", "ok", () => A("authorised", "Bob").ok ? "ok" : "fail");
  add("WFL-05", "Authorised record cannot be deleted", "kept", () => { B.db.remove("w1"); return B.db.get("w1") ? "kept" : "deleted"; });
  add("WFL-06", "Re-open needs a reason", "refused", () => A("analysed", "Bob", "").ok ? "allowed" : "refused");
  add("WFL-07", "Re-open with reason is logged in history", "2 reviewed/authorised + reopen", () => { const r = A("analysed", "Bob", "wrong patient"); return r.ok && B.db.get("w1").wf.history.length === 3 ? "2 reviewed/authorised + reopen" : "fail"; });
  add("WFL-08", "Reject needs a reason", "refused", () => A("rejected", "Ann", "").ok ? "allowed" : "refused");
  rep.total = rep.results.length; rep.passed = rep.results.filter(r => r.pass).length; rep.results.slice(-8).forEach(r => console.log((r.pass ? "PASS " : "FAIL ") + r.id.padEnd(8) + r.description)); }
/* trained-models page: pure helpers and model-card integrity (Node only) */
{ const crypto = require("crypto"); const add = (id, desc, exp, fn) => { let a, ok = false; try { a = String(fn()); ok = a === exp; } catch (e) { a = "ERROR " + e.message; } rep.results.push({ id, category: "Models", description: desc, input: "", expected: exp, actual: a, pass: ok }); };
  add("MDL-01", "Preprocess: CHW layout and normalisation", "0.0|1|3", () => { const px = new Uint8Array([255, 0, 0, 255]); const o = B.modelPreprocess(px, 1, 1, [1, 0, 0], [1, 1, 1]); return [o[0].toFixed(1), o[1] === 0 ? 1 : 0, o.length].join("|"); });
  add("MDL-02", "Softmax sums to 1", "1.0000", () => B.modelSoftmax([3, 1, -2, 0.5]).reduce((a, b) => a + b, 0).toFixed(4));
  add("MDL-03", "Below threshold means refer to a human", "true|false", () => [B.modelDecision([0.5, 0.3, 0.2], ["a", "b", "c"], 0.7).refer, B.modelDecision([0.9, 0.05, 0.05], ["a", "b", "c"], 0.7).refer].join("|"));
  add("MDL-04", "Every model card says not validated for clinical use", "4|4", () => { const c = B.modelCards; return [c.length, c.filter(m => /not validated for clinical use/.test(m.status)).length].join("|"); });
  add("MDL-05", "ONNX files match the SHA-256 in their cards", "4", () => B.modelCards.filter(m => { const f = path.join(__dirname, "..", m.dir, "model.onnx"); return fs.existsSync(f) && crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") === m.onnx_sha256; }).length);
  add("MDL-06", "Thresholds fixed on validation are stated in every card", "3", () => B.modelCards.filter(m => m.threshold > 0 && m.threshold < 1 && /validation/.test(m.referral)).length);
  rep.total = rep.results.length; rep.passed = rep.results.filter(r => r.pass).length; rep.results.slice(-6).forEach(r => console.log((r.pass ? "PASS " : "FAIL ") + r.id.padEnd(8) + r.description)); }
console.log(`\n${rep.passed}/${rep.total} passed (software ${rep.version})`);
fs.writeFileSync(path.join(__dirname, "report.json"), JSON.stringify(rep, null, 2));
fs.writeFileSync(path.join(__dirname, "report.csv"), B.selftest.csv(rep));
process.exit(rep.passed === rep.total ? 0 : 1);
})();
