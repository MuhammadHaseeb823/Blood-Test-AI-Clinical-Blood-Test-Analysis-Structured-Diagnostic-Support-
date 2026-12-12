/* node tests/new-modules.js : checks for the statistics, fusion, uncertainty, explanation, trend, retrieval, pipeline, reader-study and experiment modules. */
const path = require("path"), J = path.join(__dirname, "..", "assets", "js") + path.sep;
["core", "rules-supplied", "units", "refs", "formulas", "insight", "interp", "morph-data", "api", "ai", "db", "kb", "compare", "stats", "uncertainty", "fusion", "explain", "trend", "retrieval", "pipeline", "readers", "experiments", "lab-ops", "clinqc"].forEach(f => { try { require(J + f + ".js"); } catch (e) { if (!["compare", "kb", "ai", "lab-ops"].includes(f)) throw e; console.log("note: could not load", f, e.message.slice(0, 60)); } });
const B = globalThis.BTI; if (B.refs && B.refs.ready === false && B.refs.init) B.refs.init();
const res = []; const add = (id, d, exp, fn) => { let a, ok; try { a = fn(); if (a && typeof a.then === "function") throw new Error("use addA"); a = String(a); ok = a === String(exp); } catch (e) { a = "ERROR " + e.message; ok = false; } res.push({ id, d, ok, exp, a }); };
const addA = async (id, d, exp, fn) => { let a, ok; try { a = String(await fn()); ok = a === String(exp); } catch (e) { a = "ERROR " + e.message; ok = false; } res.push({ id, d, ok, exp, a }); };
const S = B.stats, r3 = x => x.toFixed(3);

(async () => {
  add("STA-01", "Wilson 95% interval for 50/100", "0.404-0.596", () => { const w = S.wilson(50, 100); return r3(w.lo) + "-" + r3(w.hi); });
  add("STA-02", "McNemar exact p for 10 vs 0 discordant", "0.00195", () => S.mcnemar(10, 0).p.toFixed(5));
  add("STA-03", "Cohen kappa worked example", "0.500", () => r3(S.cohenKappa([1, 1, 0, 0], [1, 0, 0, 0]).kappa));
  add("STA-04", "Fleiss kappa is 1 for perfect agreement", "1.000", () => r3(S.fleissKappa([["a", "a", "a"], ["b", "b", "b"], ["a", "a", "a"], ["b", "b", "b"]]).kappa));
  add("STA-05", "ROC AUC: perfect 1, reversed 0, random-ish tie 0.5", "1.000|0.000|0.500", () => [S.rocAuc([.1, .2, .8, .9], [0, 0, 1, 1]), S.rocAuc([.9, .8, .2, .1], [0, 0, 1, 1]), S.rocAuc([.5, .5, .5, .5], [0, 1, 0, 1])].map(r3).join("|"));
  add("STA-06", "Average precision is 1 when positives rank first", "1.000", () => r3(S.averagePrecision([.9, .8, .2, .1], [1, 1, 0, 0])));
  add("STA-07", "PSI of a sample against itself is 0", "0.000", () => r3(S.psi([.1, .2, .3, .9, .95], [.1, .2, .3, .9, .95])));
  add("STA-08", "Reference change value Hb (CVa 1.5, CVi 2.8)", "8.80", () => S.rcv(1.5, 2.8).toFixed(2));
  add("STA-09", "OLS slope", "2.000", () => r3(S.slope([0, 1, 2, 3], [1, 3, 5, 7])));
  add("STA-10", "Cluster bootstrap resamples whole clusters and is repeatable", "true|true", () => { const cl = ["a", "a", "b", "b", "c", "c", "d", "d"], ok = [1, 1, 1, 0, 0, 0, 1, 1]; const f = ix => ix.reduce((s, i) => s + ok[i], 0) / ix.length; const x = S.clusterBootstrap(cl, f, 300, 7), y = S.clusterBootstrap(cl, f, 300, 7); return [x.lo === y.lo && x.hi === y.hi, x.lo <= x.estimate && x.estimate <= x.hi].join("|"); });
  add("STA-11", "Confusion matrix, per-class recall CI and macro-F1", "2|0.667|0.800", () => { const m = S.confusion(["a", "a", "a", "b", "b"], ["a", "a", "b", "b", "b"], ["a", "b"]), pc = S.perClass(m, ["a", "b"]); return [m[0][0], r3(pc[0].recall), r3(S.macroF1(m, ["a", "b"]))].join("|"); });
  add("STA-12", "ECE is 0 for perfectly calibrated bins and positive otherwise", "0.000|true", () => [r3(S.ece([1, 1, 0.5, 0.5], [1, 1, 1, 0]).ece), S.ece([0.9, 0.9, 0.9, 0.9], [1, 0, 0, 0]).ece > 0.1].join("|"));
  add("STA-13", "Risk-coverage: higher threshold keeps fewer cells", "true", () => { const rc = S.riskCoverage([.5, .6, .9, .95], [0, 1, 1, 1], [0.5, 0.9]); return rc[1].kept_share < rc[0].kept_share && rc[1].accuracy_kept === 1; });
  add("STA-14", "Brier score of a perfect forecast is 0", "0.000", () => r3(S.brier([[1, 0], [0, 1]], [0, 1])));

  add("UNC-01", "Entropy: flat = 1, certain = 0", "1.000|0.000", () => [S.constructor && B.uncertainty.entropy([.5, .5]), B.uncertainty.entropy([1, 0])].map(r3).join("|"));
  add("UNC-02", "Tiers: low, moderate, high, unsupported", "low|moderate|high|unsupported", () => { const U = B.uncertainty; return [U.assess([.6, .4], .8).tier, U.assess([.85, .15], .8).tier, U.assess([.995, .005], .8).tier, U.assess([.995, .005], .8, ["blurred"]).tier].join("|"); });
  add("UNC-03", "Abstain text asks for expert assessment", "true", () => /Expert morphological assessment required/.test(B.uncertainty.assess([.5, .5], .8).text));
  add("UNC-04", "Input checks catch blank and tiny images", "true|true", () => { const flat = new Uint8Array(64 * 64 * 4).fill(128), st = B.uncertainty.imageStats(flat, 64, 64); const w = B.uncertainty.inputChecks(st), t = B.uncertainty.inputChecks({ width: 10, height: 10, contrast: 50, focus: 50 }); return [w.some(x => /contrast/.test(x)), t.some(x => /small/.test(x))].join("|"); });

  /* synthetic film: 3 discs with a pale centre, one touching the edge, one small speck */
  const W = 160, H = 120, img = new Uint8Array(W * H * 4).fill(255);
  const disc = (cx, cy, r, pallor) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) { const v = pallor && d < r * 0.35 ? 200 : 90; const i = (y * W + x) * 4; img[i] = v; img[i + 1] = v - 20 < 0 ? 0 : v - 20; img[i + 2] = v; } } };
  disc(30, 35, 14, true); disc(80, 40, 14, true); disc(125, 85, 14, true); disc(2, 100, 14, false); disc(60, 100, 3, false);
  const seg = B.segmentCells(img, W, H);
  add("PIP-01", "Segmentation finds 4 cells and drops the speck", "4|1", () => seg.objects.length + "|" + seg.discardedSmall);
  add("PIP-02", "Central pallor is filled (area close to pi r^2)", "true", () => { const o = seg.objects.find(o => Math.abs(o.cx - 30) < 3); return o && Math.abs(o.area - Math.PI * 196) / (Math.PI * 196) < 0.12; });
  add("PIP-03", "Edge-touching cell is flagged and not usable", "3", () => seg.objects.filter(o => o.usable).length);
  add("PIP-04", "Round cell circularity is high", "true", () => seg.objects.find(o => Math.abs(o.cx - 80) < 3).circularity > 0.8);
  add("PIP-05", "Crop is square and keeps the cell centred", "true", () => { const c = B.cropObject(img, W, H, seg.objects.find(o => Math.abs(o.cx - 80) < 3)); return c.size * c.size * 4 === c.rgba.length && c.size >= 28; });
  add("PIP-06", "Summary counts candidate labels, never a percent abnormal", "3|2|false", () => { const s = B.filmSummary(seg, [{ label: "a", refer: false }, { label: "a", refer: true }, { label: "b", refer: false }]); return [s.usable, s.candidateCounts.a, "abnormal" in s].join("|"); });
  add("PIP-07", "Quality check flags a blank image as low contrast", "true", () => B.filmQuality(new Uint8Array(300 * 300 * 4).fill(120), 300, 300).issues.some(i => /contrast/.test(i)));

  await addA("EXP-01", "Occlusion map finds the region the prediction depends on", "true", async () => {
    const size = 24, t = new Float32Array(3 * size * size).fill(1), predict = async x => { let s = 0; for (let y = 8; y < 16; y++) for (let xx = 8; xx < 16; xx++) s += x[y * size + xx]; const p = s / 64; return [p, 1 - p]; };
    const m = await B.occlusionMap(predict, t, size, 0, 8, 4), best = m.cells.reduce((a, c) => (c.drop > a.drop ? c : a)), heat = B.occlusionHeat(m, size);
    return best.gx * m.stride >= 4 && best.gx * m.stride <= 12 && heat[12 * size + 12] > heat[1 * size + 1];
  });

  add("TRD-01", "Trend: slope, % change and RCV flag", "rising|true", () => { const d = 864e5, t = B.trendOf("hb", [{ t: 0, v: 13 }, { t: 30 * d, v: 12.5 }, { t: 60 * d, v: 11 }]); return [B.trendOf("hb", [{ t: 0, v: 11 }, { t: d, v: 13 }]).direction, t.lastChangeExceedsRcv].join("|"); });
  add("TRD-02", "Two parameters moving together are reported together", "true", () => { const d = 864e5, r = B.trendReport({ hb: [{ t: 0, v: 14 }, { t: d, v: 11 }], mcv: [{ t: 0, v: 90 }, { t: d, v: 80 }], plt: [{ t: 0, v: 250 }, { t: d, v: 252 }] }); return r.together && r.moved.includes("hb") && !r.moved.includes("plt"); });
  add("TRD-03", "Fewer than 2 points is not a trend", "false", () => B.trendOf("hb", [{ t: 0, v: 12 }]).enough);
  add("TRD-04", "Unknown parameter has no RCV and no flag", "null", () => B.trendOf("zzz", [{ t: 0, v: 1 }, { t: 1, v: 2 }]).lastChangeExceedsRcv);
  add("STA-15", "Log-normal RCV Hb (CVa 1.5, CVi 2.8): rise +9.20%, fall -8.43%, asymmetric and symmetric RCV is 8.80", "9.20|-8.43|true", () => { const r = S.rcvLog(1.5, 2.8); return [r.up.toFixed(2), r.down.toFixed(2), r.up > S.rcv(1.5, 2.8) && -r.down < S.rcv(1.5, 2.8)].join("|"); });
  add("STA-16", "Log-normal RCV: a fall of x% is reversed by a rise of more than x% (|down| < up)", "true", () => { const r = S.rcvLog(5, 40); return r.up > -r.down && r.down > -100; });
  add("TRD-05", "Directional RCV for Hb: +9.5% beyond the +9.20% limit; -9.0% beyond -8.43%; +5% inside", "true|true|false", () => { const d = 864e5; const up = B.trendOf("hb", [{ t: 0, v: 10 }, { t: d, v: 10.95 }]), dn = B.trendOf("hb", [{ t: 0, v: 10 }, { t: d, v: 9.1 }]), sm = B.trendOf("hb", [{ t: 0, v: 10 }, { t: d, v: 10.5 }]); return [up.lastChangeExceedsRcvDirectional, dn.lastChangeExceedsRcvDirectional, sm.lastChangeExceedsRcvDirectional].join("|"); });
  add("TRD-06", "Directional RCV is null for an unknown parameter", "null", () => B.trendOf("zzz", [{ t: 0, v: 1 }, { t: 1, v: 2 }]).lastChangeExceedsRcvDirectional);
  add("DIS-01", "Iron deficiency vs thalassaemia trait is listed when both raised, with ferritin missing when not entered", "true|true|true", () => { const o = B.discriminate({ items: [{ concept: "iron_deficiency" }, { concept: "thalassaemia_trait" }] }, { hb: 9, mcv: 68, rbc: 5.4, rdw: 14 }).find(x => x.id === "DIS-01"); return [o.bothRaised, o.missing.includes("Ferritin") || o.missing.some(n => /erritin/i.test(n)), o.tests.find(t => t.id === "rbc").entered].join("|"); });
  add("DIS-02", "Nothing raised, nothing listed", "0", () => B.discriminate({ items: [] }, {}).length);
  add("DIS-03", "Every discriminator test id is a real parameter and every row has a lean text", "true", () => B.FUSION_DISCRIMINATORS.every(d => d.tests.every(id => B.BY_ID[id]) && d.lean.length > 40 && d.other.length > 0));

  add("RET-01", "Retrieval ranks the microcytosis card first", "KB:microcytosis", () => B.retrieve("small red cells low MCV microcytosis", 3)[0].doc.id);
  add("RET-02", "Citation check: unknown source and unsupported number are caught", "false|number-not-in-source,unknown-source", () => { const docs = B.kbDocs(), r = B.checkCitations("MCV is 12 in this case [KB:microcytosis]. Another point [KB:nope].", docs, [68]); return [r.ok, r.problems.map(p => p.kind).join(",")].join("|"); });
  add("RET-03", "Citation check passes when sources exist and numbers come from the data", "true", () => B.checkCitations("Hb is 9.2 which is low [KB:microcytosis].", B.kbDocs(), [9.2]).ok);

  const mkE = (sets, denied) => { const e = {}; ["formula", "rules", "table", "pattern", "ai", "ml", "manual", "aimorph"].forEach(k => (e[k] = { ran: !!sets[k], set: new Set(sets[k] || []), ev: {}, note: "" })); e.denied = new Set(denied || []); return e; };
  add("FUS-01", "Four numeric engines agreeing count as ONE evidence line", "1|numbers", () => { const f = B.fuse(mkE({ formula: ["microcytosis"], rules: ["microcytosis"], table: ["microcytosis"], pattern: ["microcytosis"] }), null).items[0]; return f.nLines + "|" + f.lines[0]; });
  add("FUS-02", "Numbers + human film observation = 2 independent lines", "2", () => B.fuse(mkE({ rules: ["haemolysis"], manual: ["haemolysis"] }), null).items[0].nLines);
  add("FUS-03", "Human denial against an engine is a contested item needing review", "true|true", () => { const i = B.fuse(mkE({ rules: ["spherocytes"] }, ["spherocytes"]), null).items[0]; return [i.conflict, i.reviewRequired].join("|"); });
  add("FUS-04", "AI-only concept is labelled unvalidated", "true", () => B.fuse(mkE({ ai: ["sickle"] }), null).items[0].onlyUnvalidated);
  add("FUS-05", "Missing tests are listed (iron deficiency without ferritin)", "true", () => B.fuse(mkE({ rules: ["iron_deficiency"] }), { hb: 9, mcv: 70 }).items[0].missing.length > 0);
  add("FUS-06", "Result always carries the not-a-diagnosis note", "true", () => /not a diagnosis/.test(B.fuse(mkE({}), null).note));
  add("FUS-07", "Counterfactual: low Hb needs a positive change to reach the interval", "true", () => { const c = B.counterfactual({ hb: 9, gender: "F", age: 35 }).find(x => x.id === "hb"); return !!c && c.flag === "low" && c.to_reach_interval > 0; });

  add("RDR-01", "Pairwise and Fleiss agreement over three readers", "3|true", () => { const st = { items: ["1", "2", "3", "4"], raters: { A: { 1: "x", 2: "y", 3: "x", 4: "y" }, B: { 1: "x", 2: "y", 3: "x", 4: "x" }, C: { 1: "x", 2: "y", 3: "y", 4: "x" } } }, a = B.readers.agreement(st); return [a.pairs.length, a.fleiss.kappa > 0 && a.fleiss.kappa < 1].join("|"); });
  add("RDR-02", "Consensus returns null on a tie", "x|null", () => { const c = B.readers.consensus({ items: ["1", "2"], raters: { A: { 1: "x", 2: "x" }, B: { 1: "x", 2: "y" } } }); return c["1"] + "|" + c["2"]; });
  add("RDR-03", "Assist effect counts help, harm and automation bias", "1|1|1", () => { const e = B.readers.assistEffect([{ ref: "a", before: "b", ai: "a", after: "a" }, { ref: "a", before: "a", ai: "b", after: "b" }, { ref: "a", before: "a", ai: "a", after: "a" }]); return [e.helped, e.harmed, e.automationBiasCases].join("|"); });
  add("RDR-04", "CSV export has a row per item", "5", () => B.readers.toCSV({ items: ["1", "2", "3", "4"], raters: { A: { 1: "x" } } }).split("\n").length);

  add("LOG-01", "Experiment log: add, list, CSV with metric columns", "1|true", () => { const r = B.experiments.add({ name: "t", model: "m", metrics: { acc: 0.9 }, seed: 1 }); const csv = B.experiments.toCSV(); B.experiments.remove(r.rec.id); return [B.experiments.list().length + 1 - 0 === 1 ? 1 : 0, /metric:acc/.test(csv)].join("|"); });
  add("LOG-02", "Experiment needs a name", "false", () => B.experiments.add({}).ok);
  await addA("LOG-03", "Manifest hash is stable and changes if a file changes", "true|true", async () => { const a = [{ path: "a", size: 1 }, { path: "b", size: 2 }], h1 = await B.hashManifest(a), h2 = await B.hashManifest(a.slice().reverse()), h3 = await B.hashManifest([{ path: "a", size: 1 }, { path: "b", size: 3 }]); return [h1 === h2, h1 !== h3].join("|"); });
  add("LOG-04", "Monitoring needs 30 entries, then flags a shifted distribution", "false|review", () => { B.monitor.clear(); for (let i = 0; i < 10; i++) B.monitor.log("m", 0.5, true); const a = B.monitor.report("m", [0.95, 0.96, 0.97]).enough; B.monitor.clear(); for (let i = 0; i < 40; i++) B.monitor.log("m", 0.3 + (i % 5) * 0.01, true); const r = B.monitor.report("m", Array.from({ length: 40 }, (_, i) => 0.9 + (i % 5) * 0.01), 0.1); B.monitor.clear(); return a + "|" + r.status; });
  add("LOG-05", "Figures are standalone SVG", "true|true", () => [/^<svg/.test(B.figures.confusionSVG([[5, 1], [2, 4]], ["a", "b"])), /^<svg/.test(B.figures.reliabilitySVG(S.ece([.9, .6], [1, 0]).bins))].join("|"));


  /* ---- ClinQC link ---- */
  const Q = B.clinqc, NOW = Date.UTC(2026, 11, 6, 12), good = (o) => Object.assign({ source: "clinqc-bridge", type: "clinqc:status", version: 1, generated: "2026-12-06T11:00:00Z", analytes: [] }, o);
  const A1 = st => ({ name: "Haemoglobin", code: "HGB", instrument: "Analyser 1", level: "Normal", lot: "L1", status: st, rules: st === "rejected" ? ["1-3s"] : [] });
  const C = (arr, hoursAgo) => ({ fetchedAt: NOW - (hoursAgo || 0) * 3.6e6, data: Q.sanitise(good({ analytes: arr })).data }), CONF = { enabled: true, staleHours: 24, map: {} }, INS = { v: { hb: 9 } };
  add("CQ-01", "Valid message accepted; wrong source, version, missing time rejected", "true|false|false|false", () => [Q.sanitise(good({})).ok, Q.sanitise(good({ source: "x" })).ok, Q.sanitise(good({ version: 2 })).ok, Q.sanitise(good({ generated: "no" })).ok].join("|"));
  add("CQ-02", "Unknown status and nameless entries are dropped, not guessed", "1|2", () => { const s = Q.sanitise(good({ analytes: [A1("rejected"), Object.assign(A1("ok?"), {}), { status: "in_control" }] })).data; return s.analytes.length + "|" + s.dropped.length; });
  add("CQ-03", "Sizes are capped and HTML stays as text", "200|true", () => { const many = Array.from({ length: 300 }, () => A1("in_control")), s = Q.sanitise(good({ analytes: many })).data; const t = Q.sanitise(good({ analytes: [Object.assign(A1("in_control"), { name: "<img src=x>" })] })).data.analytes[0].name; return s.analytes.length + "|" + (t === "<img src=x>"); });
  add("CQ-04", "Name mapping: exact name or code, user map wins, no guessing", "hb|hb||wbc", () => [Q.mapParam("Haemoglobin"), Q.mapParam("hb"), Q.mapParam("Hemoglobinish"), Q.mapParam("WCC", { WCC: "wbc" })].join("|"));
  add("CQ-11", "ClinQC abbreviations map to this app's fields (TBIL, UA, FE, CREAT) and unrelated tests do not", "bili|uric|iron|creat|", () => [Q.mapParam("TBIL"), Q.mapParam("UA"), Q.mapParam("FE"), Q.mapParam("Creatinine"), Q.mapParam("ALT") || ""].join("|"));
  add("CQ-12", "Haematology abbreviations in ClinQC map to this app's blood count fields", "hb|neup|lymp|monp|eosp|basp|retp|rdwsd|wbc|plt", () => ["HGB", "NEUT%", "LYMPH%", "MONO%", "EOS%", "BASO%", "RETIC%", "RDW-SD", "WBC", "PLT"].map(x => Q.mapParam(x)).join("|"));
  add("CQ-13", "Reference interval and TEa from ClinQC are kept; a unit written differently still matches", "7.5|11|true", () => { const a = Q.sanitise(good({ analytes: [Object.assign(A1("in_control"), { unit: "g/dL", refLo: 7.5, refHi: 11, tea: 4 })] })).data.analytes[0]; return [a.refLo, a.refHi, Q.unitKey("×10⁹/L") === Q.unitKey("x10^9 / l")].join("|"); });
  add("CQ-14", "Interval is copied between the apps only when units match and sex does not matter", "false|true|false", () => { const hb = Object.assign(A1("in_control"), { unit: "g/dL", refLo: 12, refHi: 16 }), wbc = Object.assign(A1("in_control"), { name: "WBC", code: "WBC", unit: "×10⁹/L", refLo: 4, refHi: 11 }), wrong = Object.assign({}, wbc, { unit: "mg/L" }); return [Q.refPlan(hb, "hb", { hb: { M: [13, 18], F: [12, 16] } }).ok, Q.refPlan(wbc, "wbc").ok, Q.refPlan(wrong, "wbc").ok].join("|"); });
  add("CQ-15", "A write is built only from valid numbers: bad range, TEa over 100, zero SD, text value are refused", "refused|refused|refused|refused|ok", () => { const a = { code: "WBC", name: "WBC", level: "L2" }, r = x => x.error ? "refused" : "ok"; return [r(Q.buildWrite("setAnalyte", a, { refLo: 12, refHi: 5 })), r(Q.buildWrite("setAnalyte", a, { tea: 150 })), r(Q.buildWrite("setAnalyte", a, { sd: 0 })), r(Q.buildWrite("addRun", a, { value: "abc" })), r(Q.buildWrite("setAnalyte", a, { refLo: 4, refHi: 11, tea: 10, lot: "X1" }))].join("|"); });
  add("CQ-16", "A reply is accepted only for the same request id and as a result message", "true|false|false", () => [Q.sanitiseResult({ source: "clinqc-bridge", type: "clinqc:result", version: 1, id: "a", ok: true, detail: { z: 1 } }, "a").ok, Q.sanitiseResult({ source: "clinqc-bridge", type: "clinqc:result", version: 1, id: "b", ok: true }, "a").ok, Q.sanitiseResult({ source: "other", type: "clinqc:result", version: 1, id: "a", ok: true }, "a").ok].join("|"));
  add("CQ-05", "Rejected analyte present in results gives a critical alert", "crit|1", () => { const a = Q.alerts(INS, C([A1("rejected")]), NOW, CONF); return a[0].sev + "|" + a.length; });
  add("CQ-06", "In-control analyte gives no alert; analyte not in the results is ignored", "0|0", () => [Q.alerts(INS, C([A1("in_control")]), NOW, CONF).length, Q.alerts({ v: { wbc: 5 } }, C([A1("rejected")]), NOW, CONF).length].join("|"));
  add("CQ-07", "Old status gives a stale warning; never-read gives an unknown-status warning", "true|true", () => [Q.alerts(INS, C([A1("in_control")], 30), NOW, CONF).some(x => /h old/.test(x.t)), Q.alerts(INS, null, NOW, CONF)[0].t.includes("unknown")].join("|"));
  add("CQ-08", "Switched off means silent", "0", () => Q.alerts(INS, null, NOW, { enabled: false }).length);
  add("CQ-09", "Recheck finds a 1-3s breach that ClinQC called in control and says so", "true|true", () => { const a = Object.assign(A1("in_control"), { mean: 14, sd: 0.3, points: [{ ts: "2026-12-05T08:00:00Z", value: 14 }, { ts: "2026-12-06T08:00:00Z", value: 15.2 }] }); const c = C([a]); return [Q.recheck(c.data.analytes[0]).k === "crit", Q.alerts(INS, c, NOW, CONF).some(x => /says in control/.test(x.t))].join("|"); });
  add("CQ-10", "Recheck needs mean and SD above zero", "null", () => String(Q.recheck(Object.assign(A1("in_control"), { mean: 14, sd: 0, points: [{ ts: 1, value: 1 }] }))));

  res.forEach(r => console.log((r.ok ? "PASS " : "FAIL ") + r.id.padEnd(8) + r.d + (r.ok ? "" : `\n        expected ${r.exp} | actual ${r.a}`)));
  const bad = res.filter(r => !r.ok).length; console.log(`\n${res.length - bad}/${res.length} passed (phase 2-4 modules)`); process.exit(bad ? 1 : 0);
})();
