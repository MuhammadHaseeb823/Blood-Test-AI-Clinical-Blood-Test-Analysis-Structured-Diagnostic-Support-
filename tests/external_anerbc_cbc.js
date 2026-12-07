#!/usr/bin/env node
/* Outside test of the app's CBC flagging logic on the AneRBC CBC reports (CC BY 4.0, Shahzad et al. 2024, Database baae120).
   usage: node tests/external_anerbc_cbc.js <folder-with-CBC_reports-txt-files> [out.json]
   Label = the folder of the report (Anemic_individuals / Healthy_individuals), i.e. the individual's group in the dataset.

   PLAN, FIXED BEFORE RUNNING (7 Dec 2026). One run, no tuning, whatever comes out is reported.
   Every report carries its own reference range (these look paediatric: age and sex are NOT given), so the primary analysis gives the engine
   each report's own range; the engine is NOT told age or sex. A second run with the app's default ranges is reported as the 'default ranges' row.
   Software check (S): per analyte, does the engine's low/normal/high flag equal the report's own flag (value outside its printed range)?
   Group agreement, three fixed definitions of "the app signals anaemia":
     strict : haemoglobin flagged low
     red    : haemoglobin OR MCV OR MCH flagged low
     broad  : haemoglobin OR MCV OR MCH OR MCHC OR RBC-with-low-HCT flagged low
   DATA NOTE (found after the first run, before conclusions): the 1,000 AneRBC-II reports are exact copies of the 1,000 AneRBC-I reports, and 101 AneRBC-I reports are identical text to another in the same group; analysis uses AneRBC-I only with identical reports counted once.
   PARSER NOTE: the first run of the parser read only 62% of the reports (quoted fields, 'Hemoglobin', ranges written '13 17'); it was corrected to read those formats and re-run. Definitions, labels and ranges were not changed.
   Reported: sensitivity and specificity against the dataset group with Wilson 95% intervals (report-level; patients are not identified, so
   one person may have several images: intervals are too narrow). Limits: the dataset group is not a laboratory diagnosis of anaemia and many
   'anemic' individuals have a normal Hb in the printed range, so low sensitivity of 'strict' is expected and is not a software fault.
   Research only. Not validated for clinical use. */
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "..", "assets", "js") + path.sep;
["core", "rules-supplied", "units", "refs", "formulas", "insight"].forEach(f => require(J + f + ".js"));
const B = globalThis.BTI; if (B.refs && B.refs.ready === false && B.refs.init) B.refs.init();
const ID = { WBC: "wbc", RBC: "rbc", HGB: "hb", HCT: "hct", MCV: "mcv", MCH: "mch", MCHC: "mchc", PLT: "plt", MPV: "mpv" };
const wilson = (k, n, z = 1.96) => { if (!n) return [NaN, NaN]; const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; };
function walk(d) { let o = []; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) o = o.concat(walk(p)); else if (/\.txt$/i.test(e.name)) o.push(p); } return o; }
function parse(txt) {   /* tolerant of the formats seen in the dataset: quoted fields, "Hemoglobin", "FL", "4---10", "13 17", "*3.3", "A 25.4" */
  const out = {};
  for (const raw of txt.replace(/"/g, "").split(/\r?\n/)) {
    const i = raw.indexOf(","), j = raw.lastIndexOf(","); if (i < 0 || j <= i) continue;
    let nm = raw.slice(0, i).trim().toUpperCase(); if (nm === "HEMOGLOBIN" || nm === "HB") nm = "HGB"; const id = ID[nm]; if (!id) continue;
    const val = raw.slice(i + 1, j).match(/\d+(?:\.\d+)?/); if (!val) continue;
    const rg = raw.slice(j + 1).match(/(\d+(?:\.\d+)?)\s*-+\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/);
    out[id] = rg ? { v: +val[0], lo: +(rg[1] || rg[3]), hi: +(rg[2] || rg[4]) } : { v: +val[0], lo: null, hi: null };
  }
  return out;
}
const root = process.argv[2]; if (!root) { console.error("give the folder"); process.exit(2); }
let files = walk(root).filter(f => /cbc/i.test(f) || /CBC_reports/i.test(path.dirname(f)));
const n_all = files.length; files = files.filter(f => !/AneRBC-II/i.test(f));   /* AneRBC-II reports are byte-for-byte copies of AneRBC-I (checked 7 Dec 2026): counting them would double every patient */
const seen = new Set(); let dup = 0; files = files.filter(f => { const k = (/anemic/i.test(f) ? "a" : "h") + fs.readFileSync(f, "utf8").trim(); if (seen.has(k)) { dup++; return false; } seen.add(k); return true; });   /* identical report text within a group counted once */
const res = { n_files_all: n_all, n_files_used: files.length, identical_reports_dropped: dup, parse_failed: 0, incomplete: 0, groups: {}, flag_agreement: {}, decisions: {} };
const rows = [], key = id => B.PARAMS.find(p => p.id === id).key, scale = id => (id === "hct" ? 0.01 : 1);
for (const f of files) {
  const grp = /anemic/i.test(f) && !/healthy/i.test(f) ? "anemic" : /healthy/i.test(f) ? "healthy" : null; if (!grp) continue;
  const c = parse(fs.readFileSync(f, "utf8")); let ids = Object.keys(c);
  if (!ids.length) { res.parse_failed++; continue; } if (!["hb", "mcv", "mch", "mchc"].every(i => c[i] && c[i].lo != null && c[i].hi < 1e9 && c[i].lo < c[i].hi)) { res.incomplete++; continue; }
  Object.keys(c).forEach(i => { if (c[i].lo == null || !(c[i].lo < c[i].hi)) delete c[i]; }); ids = Object.keys(c);
  const d = {}, own = {}; ids.forEach(i => { d[key(i)] = c[i].v * scale(i); own[i] = { r: [c[i].lo * scale(i), c[i].hi * scale(i)] }; own[i].M = own[i].r; own[i].F = own[i].r; });
  const run = over => B.analyse(d, over ? { ranges: own } : { ranges: {} }).flag;
  const fo = run(true), fd = run(false);
  rows.push({ f, grp, c, fo, fd });
}
res.groups = { anemic: rows.filter(r => r.grp === "anemic").length, healthy: rows.filter(r => r.grp === "healthy").length };
/* S: flag agreement with the report's own printed range */
for (const id of Object.values(ID)) { let n = 0, agree = 0; for (const r of rows) { const x = r.c[id]; if (!x) continue; n++; const own = x.v < x.lo ? "low" : x.v > x.hi ? "high" : "normal"; if (r.fo[id] === own) agree++; } if (n) res.flag_agreement[id] = { n, agree, share: +(agree / n).toFixed(4) }; }
const defs = { strict: f => f.hb === "low", red: f => f.hb === "low" || f.mcv === "low" || f.mch === "low", broad: f => f.hb === "low" || f.mcv === "low" || f.mch === "low" || f.mchc === "low" || (f.rbc === "low" && f.hct === "low") };
for (const [src, label] of [["fo", "report_ranges"], ["fd", "default_ranges"]]) for (const [nm, fn] of Object.entries(defs)) {
  let tp = 0, fn_ = 0, tn = 0, fp = 0; for (const r of rows) { const s = fn(r[src]); if (r.grp === "anemic") s ? tp++ : fn_++; else s ? fp++ : tn++; }
  const se = wilson(tp, tp + fn_), sp = wilson(tn, tn + fp);
  res.decisions[label + "/" + nm] = { tp, fn: fn_, tn, fp, sensitivity: +(tp / (tp + fn_)).toFixed(3), sens_ci95: se.map(x => +x.toFixed(3)), specificity: +(tn / (tn + fp)).toFixed(3), spec_ci95: sp.map(x => +x.toFixed(3)) };
}
res.note = "report-level, no patient IDs: intervals too narrow. Dataset group is not a laboratory diagnosis. Research only.";
fs.writeFileSync(process.argv[3] || "anerbc_cbc_results.json", JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 2));
