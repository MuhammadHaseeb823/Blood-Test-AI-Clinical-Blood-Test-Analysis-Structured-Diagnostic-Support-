/* Built-in verification suite. Runs in the browser (Administration → Self-test) and in Node (tests/run-tests.js).
   Each case has an ID, input, expected and actual output. Synthetic data only. This verifies SOFTWARE behaviour
   (calculations, selection logic, parsers); it does not validate clinical rules or reference intervals. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const near = (a, b, t) => Number.isFinite(a) && Math.abs(a - b) <= (t || 1e-6);
  const D = y => y * 365.25;

  function cases() {
    const R = BTI.refs, C = [];
    const add = (id, cat, desc, input, expected, fn) => C.push({ id, cat, desc, input, expected, fn });

    /* ---- reference profile selection ---- */
    [["REF-01", "6 months, F", { ageDays: 6 * 30.4375, sex: "F" }, "infant"],
     ["REF-02", "28 days", { ageDays: 28, sex: "M" }, "neonate"],
     ["REF-03", "29 days (band is exclusive)", { ageDays: 29, sex: "M" }, "infant"],
     ["REF-04", "5 years", { ageDays: D(5), sex: "F" }, "paediatric"],
     ["REF-05", "15 years, F", { ageDays: D(15), sex: "F" }, "adolescent_f"],
     ["REF-06", "15 years, sex not given", { ageDays: D(15), sex: "" }, "adolescent_u"],
     ["REF-07", "32 years, M", { ageDays: D(32), sex: "M" }, "adult_m"],
     ["REF-08", "32 years, F", { ageDays: D(32), sex: "F" }, "adult_f"],
     ["REF-09", "32 years, sex not given", { ageDays: D(32), sex: "" }, "adult_u"],
     ["REF-10", "28 years, F, pregnant", { ageDays: D(28), sex: "F", pregnant: true }, "pregnant"],
     ["REF-11", "28 years, M, pregnancy ticked (ignored)", { ageDays: D(28), sex: "M", pregnant: true }, "adult_m"]
    ].forEach(([id, d, inp, exp]) => add(id, "Reference selection", d, JSON.stringify(inp), exp, () => R.detect(inp).id));
    add("REF-12", "Reference selection", "Age missing → warning raised", "age=null, sex=F", "warning present", () => (R.detect({ ageDays: null, sex: "F" }).warnings || []).length ? "warning present" : "no warning");
    add("REF-13", "Reference selection", "Auto-selection OFF and no override → no assumed profile, result 'not assessed'", "autoRef=false", "profile null, lookup null", () => {
      const s = BTI.settings, keep = s.integrations; s.integrations = Object.assign({}, keep, { autoRef: false });
      const oc = BTI.ctx; BTI.ctx = Object.assign({}, oc, { profileOverride: null, ageDays: D(40), sex: "M" });
      try { const cur = R.current(); return (cur.id === null && R.lookup(BTI.BY_ID.hb, "M", 40, {}) === null) ? "profile null, lookup null" : "profile " + cur.id; }
      finally { s.integrations = keep; BTI.ctx = oc; }
    });
    add("REF-14", "Reference selection", "Manual override wins over automatic selection", "override=paediatric", "paediatric", () => {
      const oc = BTI.ctx; BTI.ctx = Object.assign({}, oc, { profileOverride: { profile: "paediatric", reason: "test" }, ageDays: D(40), sex: "M" });
      try { return R.current().id; } finally { BTI.ctx = oc; }
    });

    /* ---- formulas ---- */
    const FM = BTI.formulas;
    const calc = (d, id) => { const r = FM.run(d).rows.find(x => x.id === id); return r || { status: "absent" }; };
    const num = (id, d, exp, tol) => (() => { const r = calc(d, id); return r.status === "ok" && near(r.value, exp, tol) ? String(exp) : r.status + ":" + r.value; });
    add("FRM-01", "Formulas", "Mentzer index = MCV/RBC (65/5.2)", "MCV 65, RBC 5.2", "12.5", num("mentzer", { mcv: 65, rbc: 5.2 }, 12.5));
    add("FRM-02", "Formulas", "RDWI = MCV×RDW/RBC", "MCV 70, RDW 16, RBC 4", "280", num("rdwi", { mcv: 70, rdw: 16, rbc: 4 }, 280));
    add("FRM-03", "Formulas", "Shine & Lal = MCV²×MCH/100", "MCV 70, MCH 22", "1078", num("shineLal", { mcv: 70, mch: 22 }, 1078));
    add("FRM-04", "Formulas", "Green & King = MCV²×RDW/(Hb×100)", "MCV 70, RDW 16, Hb 10", "78.4", num("greenKing", { mcv: 70, rdw: 16, hb: 10 }, 78.4));
    add("FRM-05", "Formulas", "NLR from absolute counts", "neu 6, lym 2", "3", num("nlr", { neut_abs: 6, lymph_abs: 2 }, 3));
    add("FRM-06", "Formulas", "PLR from absolute counts", "plt 300, lym 2", "150", num("plr", { plt: 300, lymph_abs: 2 }, 150));
    add("FRM-07", "Formulas", "MLR from absolute counts", "mon 0.6, lym 2", "0.3", num("mlr", { mono_abs: 0.6, lymph_abs: 2 }, 0.3));
    add("FRM-08", "Formulas", "NLR derived from WBC and % when absolutes absent", "wbc 10, neu% 60, lym% 30", "2", num("nlr", { wbc: 10, neut_pct: 60, lymph_pct: 30 }, 2));
    add("FRM-09", "Formulas", "Missing input → status 'missing' (not zero)", "MCV only", "missing", () => calc({ mcv: 65 }, "mentzer").status);
    add("FRM-10", "Formulas", "Zero divisor → not calculated", "RBC 0", "not ok", () => calc({ mcv: 65, rbc: 0 }, "mentzer").status === "ok" ? "ok" : "not ok");
    add("FRM-11", "Formulas", "MCV (calculated) = Hct×10/RBC", "Hct 0.40, RBC 5", "80", num("mcvC", { hct: 0.40, rbc: 5 }, 80));
    add("FRM-12", "Formulas", "Parser rejects code (no eval)", "process.exit()", "error", () => { try { FM.evaluate("process.exit()", {}); return "accepted"; } catch (e) { return "error"; } });

    /* ---- units ---- */
    add("UNT-01", "Units", "Hb 120 g/L → 12 g/dL", "120 g/L", "12", () => String(BTI.units.convert("hb", 120, "g/L", "g/dL").value));
    add("UNT-02", "Units", "Round trip g/dL → g/L → g/dL", "13.4", "13.4", () => { const x = BTI.units.convert("hb", BTI.units.convert("hb", 13.4, "g/dL", "g/L").value, "g/L", "g/dL").value; return near(x, 13.4, 1e-9) ? "13.4" : String(x); });

    /* ---- supplied rules / safety ---- */
    if (BTI.runFull) {
      const full = o => BTI.runFull(o);
      add("RUL-01", "Interpretation", "Severe anaemia raises an alert", "Hb 5.5 g/dL, adult M", "alert present", () => { const f = full({ gender: "M", age: 40, hb: 5.5, rbc: 2.2, hct: 0.17, mcv: 78 }); return (f.insight.alerts || []).length || (f.safety || []).length ? "alert present" : "none"; });
      add("RUL-02", "Interpretation", "Normal adult M values → no critical alert", "typical normal CBC", "no critical", () => { const f = full({ gender: "M", age: 35, hb: 15, rbc: 5, hct: 0.45, mcv: 90, mch: 30, mchc: 33, rdw: 13, wbc: 7, plt: 250 }); return (f.insight.alerts || []).some(a => a.sev === "crit") ? "critical" : "no critical"; });
      add("RUL-03", "Interpretation", "Sources reported for every analysis", "any CBC", "sources listed", () => { const f = full({ gender: "F", age: 30, hb: 11, mcv: 70 }); return Object.keys(f.sources || {}).length ? "sources listed" : "none"; });
      add("RUL-04", "Interpretation", "Unvalidated internal library is labelled as such", "any CBC", "label present", () => { const f = full({ gender: "F", age: 30, hb: 11 }); return Object.keys(f.sources || {}).some(k => /not validated/i.test(k)) ? "label present" : "unlabelled"; });
    }

    /* ---- AI helpers (no network) ---- */
    if (BTI.ai && BTI.ai.looksLikeRefusal) {
      add("AI-01", "AI", "A short declining answer is recognised as a refusal", "I'm unable to help with that image.", "true", () => String(BTI.ai.looksLikeRefusal("I'm unable to help with that image.")));
      add("AI-02", "AI", "A substantive answer is not flagged as a refusal", "report summary", "false", () => String(BTI.ai.looksLikeRefusal("**1. Summary** Hb is 9.8 g/dL, below the adult female interval. I cannot see an MCV on this report, so the picture is incomplete.")));
      const FULL = "**1. Summary** Hb 9.8 g/dL. **2. Abnormal findings** x **3. Pattern recognition** x **4. Possible interpretations** x **5. Suggested further investigations** x **6. Limitations** x **7. Confidence and evidence** x";
      add("AI-04", "AI", "Answer checker: complete answer with only supplied numbers passes", "7 headings, Hb 9.8 g/dL in context", "none,none", () => { const c = BTI.ai.checkAnswer(FULL, "Hb 9.8 g/dL (ref 12.0-15.5)"); return (c.missing.length || "none") + "," + (c.unsupportedNumbers.length || "none"); });
      add("AI-05", "AI", "Answer checker: invented value with unit is flagged", "ferritin 4 ng/mL not in context", "ferritin flagged", () => { const c = BTI.ai.checkAnswer(FULL + " Ferritin was 4 ng/mL.", "Hb 9.8 g/dL"); return c.unsupportedNumbers.some(x => /4 ng/.test(x)) ? "ferritin flagged" : "missed"; });
      add("AI-06", "AI", "Answer checker: missing headings are listed", "only sections 1-2", "5 missing", () => String(BTI.ai.checkAnswer("**1. Summary** a **2. Abnormal findings** b", "").missing.length) + " missing");
      add("AI-07", "AI", "Second opinion: keyword comparison lists terms only one answer uses", "A: microcytic anaemia; B: anaemia, urgent", "onlyA=microcytic|onlyB=urgent", () => { const c = BTI.ai.compareAnswers("Microcytic anaemia is likely.", "Anaemia seen; urgent review."); return "onlyA=" + c.onlyA.join(",") + "|onlyB=" + c.onlyB.join(","); });
      add("AI-08", "AI", "Second opinion is not ready until a second provider and key are set", "default settings", "false", () => String(BTI.ai.secondReady()));
      add("AI-09", "AI", "Second opinion view shows a failed provider without hiding the other", "A ok, B failed", "both shown", () => { const h = BTI.ai.secondHTML({ names: ["x", "y"], a: { ok: true, text: "fine" }, b: { ok: false, error: "boom" }, compare: { onlyA: [], onlyB: [], shared: 0 } }, s => String(s), s => String(s)); return /fine/.test(h) && /boom/.test(h) ? "both shown" : "missing"; });
      add("VER-01", "Method verification", "Precision: mean, SD and CV% are computed correctly", "10,10,10,12 (n=4)", "mean 10.5, sd 1, cv 9.5238", () => { const r = BTI.verify.precision([10, 10, 10, 12], 5); return `mean ${r.mean}, sd ${+r.sd.toFixed(0)}, cv ${r.cv}` + (r.pass === false ? "" : " WRONG-PASS"); });
      add("VER-02", "Method verification", "Method comparison: constant +1 offset gives mean difference 1 and slope 1", "pairs (11,10),(21,20),(31,30)", "diff 1, slope 1, r 1", () => { const r = BTI.verify.comparison([[11, 10], [21, 20], [31, 30]], 10); return `diff ${r.meanDiff}, slope ${r.slope}, r ${r.r}`; });
      add("VER-03", "Method verification", "Linearity: perfect line gives slope 1 and R squared 1", "expected=measured", "slope 1, r2 1, dev 0", () => { const r = BTI.verify.linearity([[1, 1], [2, 2], [4, 4], [8, 8]], 5); return `slope ${r.slope}, r2 ${r.r2}, dev ${r.maxDevPct}`; });
      add("VER-04", "Method verification", "Carry-over formula (L1-L3)/(H3-L3)", "H 100,100,100; L 2,1,1", "1.0101", () => String(BTI.verify.carryover([100, 100, 100], [2, 1, 1]).carryoverPct));
      add("VER-05", "Method verification", "Reference check passes at 2/20 outside and fails at 3/20", "20 values", "pass,fail", () => { const base = Array(18).fill(5), a = BTI.verify.refcheck(base.concat([1, 9]), 3, 7), b = BTI.verify.refcheck(Array(17).fill(5).concat([1, 9, 10]), 3, 7); return (a.pass ? "pass" : "fail") + "," + (b.pass ? "pass" : "fail"); });
      add("VER-06", "Method verification", "Too few samples are refused, not guessed", "10 values", "error", () => BTI.verify.refcheck(Array(10).fill(5), 3, 7).error ? "error" : "accepted");
      add("SBX-01", "Sandbox", "Formula sandbox reports changed and unchanged cases", "mcv/rbc vs mcv/rbc*2", "all changed", () => { const f = { expr: "mcv/rbc", validity: "rbc>0" }, c = BTI.sandbox.parseCases("a: mcv=68, rbc=5.2\nb: mcv=62, rbc=6.1"), r = BTI.sandbox.compareFormula(f, "mcv/rbc*2", c); return r.every(x => x.changed) ? "all changed" : "wrong"; });
      add("SBX-02", "Sandbox", "Interval sandbox flags only the values whose flag changes", "12-16 -> 11-15 on 11.5, 15.5", "11.5 changes; 15.5 changes", () => { const r = BTI.sandbox.compareRange([12, 16], [11, 15], [11.5, 15.5]); return r.map(x => x.v + (x.changed ? " changes" : " same")).join("; "); });
      add("SBX-03", "Sandbox", "A missing input shows as missing, never as zero", "mcv=70 only", "NaN", () => { const r = BTI.sandbox.evalFormula("mcv/rbc", "rbc>0", { mcv: 70 }); return Number.isNaN(r.v) ? "NaN" : String(r.v); });
      add("LAB-01", "Laboratory profile", "A profile bundle excludes API keys and patient records", "snapshot keys", "no ai, no records", () => { const b = BTI.labProfiles.snapshot(); const k = JSON.stringify(Object.keys(b.stores).concat(Object.keys(b.settings))); return /"ai"|records|middleware/.test(k) ? "leaks" : "no ai, no records"; });
      add("VER-07", "Method verification", "Linearity with all-zero expected values is an error, never a pass (reviewer case)", "0,0 / 0,1 / 0,2 at 5%", "error", () => { const r = BTI.verify.linearity([[0, 0], [0, 1], [0, 2]], 5); return r.error && r.pass !== true ? "error" : "PASS-LEAK"; });
      add("VER-08", "Method verification", "Constant expected values, constant comparator, zero mean and equal H3/L3 are all refused", "four degenerate sets", "4 errors", () => { const e = [BTI.verify.linearity([[2, 1], [2, 2], [2, 3]], 5), BTI.verify.comparison([[1, 2], [2, 2], [3, 2]], 5), BTI.verify.precision([0, 0, 0], 5), BTI.verify.carryover([5, 5, 5], [2, 1, 5], 5)]; return e.filter(x => x.error).length + " errors"; });
      add("VER-09", "Method verification", "No pass is reported without a usable acceptance limit", "valid data, blank limit", "null", () => String(BTI.verify.linearity([[1, 1], [2, 2], [4, 4]], NaN).pass));
      add("VER-10", "Method verification", "Carry-over has an acceptance limit and a pass/fail", "1.01% vs 5% and vs 0.5%", "true,false", () => BTI.verify.carryover([100, 100, 100], [2, 1, 1], 5).pass + "," + BTI.verify.carryover([100, 100, 100], [2, 1, 1], 0.5).pass);
      add("VER-11", "Method verification", "A value exactly at the limit passes despite floating-point rounding", "deviation 5.000000000000004 vs 5", "true", () => String(BTI.verify.linearity([[2, 2.1], [4, 4], [8, 8]], 5).pass));
      add("LAB-02", "Laboratory profile", "Hostile or malformed profile bundles are rejected before saving", "7 bad bundles", "all rejected", () => { const bad = [null, [], {}, { kind: "labprofile-bundle" }, { kind: "labprofile-bundle", stores: { evil: 1 } }, { kind: "labprofile-bundle", stores: { formulas: "x" } }, { kind: "labprofile-bundle", stores: {}, settings: { ai: {} } }]; return bad.every(b => BTI.labProfiles.validate(b).errors.length) ? "all rejected" : "accepted one"; });
      add("LAB-03", "Laboratory profile", "Applying a partial profile leaves other sections alone, saves a restore point, and rollback restores the old state", "formulas cleared; refSets not in bundle", "refSets kept, formulas gone, then restored", () => {
        const st = BTI.store, keepRef = st.get("refSets", null), keepF = st.get("formulas", null), keepBk = st.get("labProfileBackup", null);
        try {
          st.set("refSets", ["keep"]); st.set("formulas", { a: 1 });
          BTI.labProfiles.apply({ kind: "labprofile-bundle", software: BTI.VERSION, stores: { formulas: null }, settings: {} });
          const mid = JSON.stringify(st.get("refSets", null)) + "/" + JSON.stringify(st.get("formulas", "gone")) + "/" + !!BTI.labProfiles.backup();
          BTI.labProfiles.rollback(); const end = JSON.stringify(st.get("formulas", "gone"));
          return mid === '["keep"]/"gone"/true' && end === '{"a":1}' ? "refSets kept, formulas gone, then restored" : mid + " | " + end;
        } finally { keepRef == null ? st.del("refSets") : st.set("refSets", keepRef); keepF == null ? st.del("formulas") : st.set("formulas", keepF); keepBk == null ? st.del("labProfileBackup") : st.set("labProfileBackup", keepBk); }
      });
      add("AI-03", "AI", "Data-URL splitting for image attachments", "data:image/jpeg;base64,AAAA", "image/jpeg|AAAA", () => { const x = BTI.ai.splitDataUrl("data:image/jpeg;base64,AAAA"); return x.mime + "|" + x.data; });
    }

    /* ---- QC (Westgard) ---- */
    if (BTI.qcEvaluate) {
      const has = (zs, i, r) => (BTI.qcEvaluate(zs)[i] || []).includes(r) ? "yes" : "no";
      add("QC-01", "QC", "1-3s: single point beyond 3 SD", "z=3.4", "yes", () => has([0, 3.4], 1, "1-3s"));
      add("QC-02", "QC", "2-2s: two consecutive same side >2 SD", "2.3, 2.4", "yes", () => has([0, 2.3, 2.4], 2, "2-2s"));
      add("QC-03", "QC", "R-4s: range >4 SD across a run", "+2.2, -2.2", "yes", () => has([0, 2.2, -2.2], 2, "R-4s"));
      add("QC-04", "QC", "4-1s: four consecutive >1 SD same side", "1.2×4", "yes", () => has([1.2, 1.3, 1.1, 1.4], 3, "4-1s"));
      add("QC-05", "QC", "10x: ten consecutive same side of mean", "0.3×10", "yes", () => has(Array(10).fill(0.3), 9, "10x"));
      add("QC-06", "QC", "In-control series raises no rule", "±0.5", "no", () => has([0.2, -0.4, 0.5, -0.1, 0.3], 4, "1-3s"));
    }

    /* ---- import ---- */
    if (BTI.importer && BTI.importer.table) {
      const v = r => r.map(x => BTI.importer.validate(x, { policy: "assume", existing: [], batchHashes: new Set() }));
      add("IMP-01", "Import", "CSV: g/L converted to g/dL; two patients split", "Hb 98 g/L", "9.8", () => { const r = v(BTI.importer.table(BTI.importer.parseDelimited("Patient ID,Age,Sex,Hb (g/L),WBC (x10^9/L)\nP1,34 y,F,98,12.5\nP2,40 y,M,140,7\n"), "a.csv")); return r.length === 2 && near(r[0].rows.find(x => x.id === "hb").value, 9.8, 1e-9) ? "9.8" : "fail"; });
      add("IMP-02", "Import", "Duplicate sample flagged", "same record twice", "duplicate", () => { const recs = BTI.importer.table(BTI.importer.parseDelimited("Patient ID,Date,Hb (g/dL)\nP1,2026-03-01,12\nP1,2026-03-01,12\n"), "d.csv"); const hs = new Set(); const o = recs.map(r => BTI.importer.validate(r, { policy: "assume", existing: [], batchHashes: hs })); return o.some(x => x.duplicate || (x.warnings || []).some(w => /duplicate/i.test(w)) || (x.errors || []).some(w => /duplicate/i.test(w))) ? "duplicate" : "not flagged"; });
      add("IMP-05", "Import", "Unit stated → high confidence; unit assumed → medium", "Hb with/without unit", "high, medium", () => { const a = v(BTI.importer.table(BTI.importer.parseDelimited("Patient ID,Hb (g/dL),WBC\nC1,12,7\n"), "c.csv"))[0].rows; return a.find(x => x.id === "hb").confLevel + ", " + a.find(x => x.id === "wbc").confLevel; });
      add("IMP-06", "Import", "OCR + assumed unit → low confidence blocks import until verified", "OCR record, WBC no unit", "blocked, then allowed", () => { const mk = () => { const r = BTI.importer.table(BTI.importer.parseDelimited("Patient ID,WBC\nC2,7\n"), "o.png")[0]; r.ocr = true; return r; }; const r1 = mk(), a = v([r1])[0], blocked = a.errors.some(e => /Low confidence/.test(e)); const r2 = mk(); r2.rows.forEach(x => { x.verified = true; }); const b = v([r2])[0]; return blocked && !b.errors.some(e => /Low confidence/.test(e)) ? "blocked, then allowed" : "blocked=" + blocked; });
      if (BTI.importer.astm) add("IMP-07", "Import", "ASTM E1394: patient, results and units parsed (with STX/ETX framing)", "H/P/O/R records, HGB 105 g/L", "hb 10.5, id A-9", () => { const m = "\x021H|\\^&|||SYSMEX^XN\rP|1||A-9||Doe^Jane||19900115|F\rO|1|S1||^^^CBC|||20260301093000\rR|1|^^^HGB|105|g/L|||N\rR|2|^^^WBC|12.1|10*9/L|||N\rL|1|N\x03AB\r"; const r = v(BTI.importer.astm(m, "t.astm")); const hb = r[0] && r[0].rows.find(x => x.id === "hb"); return hb && near(hb.value, 10.5, 1e-9) && r[0].patient.id === "A-9" ? "hb 10.5, id A-9" : "fail " + JSON.stringify(r[0] && r[0].patient); });
      if (BTI.importer.fhir) add("IMP-09", "Import", "FHIR Bundle: Patient + Observations (LOINC) → one record, age from birth date", "Hb 105 g/L, WBC 12.1", "hb 10.5, F, age 36", () => { const b = { resourceType: "Bundle", entry: [{ resource: { resourceType: "Patient", id: "p1", gender: "female", birthDate: "1990-01-15", name: [{ given: ["Jane"], family: "Doe" }], identifier: [{ value: "FH-1" }] } }, { resource: { resourceType: "Observation", subject: { reference: "Patient/p1" }, effectiveDateTime: "2026-03-01T09:30:00Z", code: { coding: [{ system: "http://loinc.org", code: "718-7", display: "Hemoglobin" }] }, valueQuantity: { value: 105, unit: "g/L" } } }, { resource: { resourceType: "Observation", subject: { reference: "Patient/p1" }, effectiveDateTime: "2026-03-01", code: { coding: [{ code: "6690-2" }] }, valueQuantity: { value: 12.1, unit: "10*9/L" } } }] }; const r = v(BTI.importer.json(b, "f.json")); const x = r[0], hb = x && x.rows.find(q => q.id === "hb"); return r.length === 1 && hb && near(hb.value, 10.5, 1e-9) && x.patient.gender === "F" && Math.round(x.patient.age_value) === 36 && x.patient.id === "FH-1" ? "hb 10.5, F, age 36" : "fail " + JSON.stringify(x && x.patient); });
      if (BTI.importer.hl7) add("IMP-03", "Import", "HL7 ORU: patient and OBX parsed", "ORU^R01 with HGB 105 g/L", "hb 10.5", () => { const m = "MSH|^~\\&|SYSMEX|LAB1|||20260301101500||ORU^R01|1|P|2.3\rPID|1||SYN-77||Doe^Jane||19900115|F\rOBR|1|||CBC|||20260301093000\rOBX|1|NM|HGB^Hemoglobin||105|g/L\rOBX|2|NM|WBC^WBC||12.1|10*9/L"; const r = v(BTI.importer.hl7(m, "t.hl7")); const hb = r[0] && r[0].rows.find(x => x.id === "hb"); return hb && near(hb.value, 10.5, 1e-9) ? "hb 10.5" : "fail"; });
    }
    /* ---- validation library: SYNTHETIC textbook-style cases. "Expected" = a pattern that should be raised / not raised; this checks the
       engine against the author's documented expectations, it is NOT clinical truth until reviewed by a haematologist. ---- */
    if (BTI.runFull) {
      const V = [
        ["VAL-01", "Normal adult male raises no pattern", { gender: "M", age: 35, hb: 15, rbc: 5, hct: .45, mcv: 90, mch: 30, mchc: 33, rdw: 13, wbc: 7, plt: 250, neut_abs: 4, lymph_abs: 2.2 }, [], ["iron", "thal", "b12", "inf", "tcp", "pancyt", "ery", "neutropenia", "blast"]],
        ["VAL-02", "Microcytic, high RDW, low Hb → iron pattern, not trait-type", { gender: "F", age: 30, hb: 8.5, rbc: 3.8, hct: .27, mcv: 68, mch: 21, mchc: 30, rdw: 19, wbc: 7, plt: 420, ferritin: 6 }, ["iron"], ["thal", "b12"]],
        ["VAL-03", "Microcytosis with high RBC and normal RDW → trait-type pattern", { gender: "F", age: 25, hb: 10.5, rbc: 5.6, hct: .33, mcv: 60, mch: 19, mchc: 31, rdw: 14, wbc: 6.5, plt: 260 }, ["thal"], ["b12"]],
        ["VAL-04", "Macrocytosis with cytopenias → B12/folate pattern", { gender: "F", age: 60, hb: 9, rbc: 2.6, hct: .28, mcv: 112, mch: 35, mchc: 33, rdw: 17, wbc: 3.2, plt: 110 }, ["b12"], ["iron", "thal"]],
        ["VAL-05", "Leucocytosis with neutrophilia → infection/inflammation pattern", { gender: "M", age: 40, hb: 14.5, rbc: 4.9, hct: .43, mcv: 88, mch: 30, mchc: 34, rdw: 13, wbc: 18, plt: 300, neut_abs: 15, lymph_abs: 1.5 }, ["inf"], ["blast", "pancyt"]],
        ["VAL-06", "Severe pancytopenia → pancytopenia and neutropenia patterns", { gender: "M", age: 50, hb: 7, rbc: 2.3, hct: .21, mcv: 92, mch: 30, mchc: 33, rdw: 15, wbc: 1.8, plt: 35, neut_abs: .6, lymph_abs: 1 }, ["pancyt", "neutropenia", "tcp"], ["inf"]],
        ["VAL-07", "Platelets 850 → thrombocytosis pattern", { gender: "F", age: 30, hb: 13, rbc: 4.5, hct: .4, mcv: 88, mch: 30, mchc: 33, rdw: 13, wbc: 7, plt: 850 }, ["tcs"], ["tcp"]],
        ["VAL-08", "Hb 20, Hct 0.62 → erythrocytosis pattern", { gender: "M", age: 55, hb: 20, rbc: 7, hct: .62, mcv: 89, mch: 29, mchc: 33, rdw: 13, wbc: 11, plt: 480 }, ["ery"], ["iron", "b12"]],
        ["VAL-09", "Absolute eosinophils 2.1 → eosinophilia pattern", { gender: "F", age: 30, hb: 13, rbc: 4.5, hct: .4, mcv: 88, mch: 30, mchc: 33, rdw: 13, wbc: 9, plt: 280, eos_abs: 2.1 }, ["eos"], ["inf"]],
        ["VAL-10", "WBC 45 with lymphocytes 38 → lymphocytosis pattern", { gender: "M", age: 60, hb: 13, rbc: 4.5, hct: .4, mcv: 88, mch: 30, mchc: 33, rdw: 13, wbc: 45, plt: 200, lymph_abs: 38 }, ["lymph"], ["iron"]]
      ];
      V.forEach(([id, d, inp, must, mustNot]) => add(id, "Validation (synthetic)", d, JSON.stringify(inp).slice(0, 90) + "…", "raise: " + (must.join(",") || "none") + " | not: " + mustNot.join(","), () => {
        const ids = BTI.runFull(inp).insight.patterns.map(p => p.id), miss = must.filter(x => !ids.includes(x)), bad = mustNot.filter(x => ids.includes(x));
        return !miss.length && !bad.length ? "raise: " + (must.join(",") || "none") + " | not: " + mustNot.join(",") : "missing [" + miss.join(",") + "] unexpected [" + bad.join(",") + "] got [" + ids.join(",") + "]";
      }));
      add("VAL-11", "Validation (synthetic)", "Severe pancytopenia raises a critical safety flag", "Hb 7, WBC 1.8, Plt 35", "critical flagged", () => (BTI.runFull(V[5][2]).safety || []).length ? "critical flagged" : "none");
      add("VAL-12", "Validation (synthetic)", "Same input always gives identical output (determinism)", "VAL-02 twice", "identical", () => JSON.stringify(BTI.runFull(V[1][2]).insight.patterns) === JSON.stringify(BTI.runFull(V[1][2]).insight.patterns) ? "identical" : "differs");
    }
    /* ---- image quality (synthetic pixels) ---- */
    if (BTI.imageQualityFromPixels) {
      const mk = (w, h, f) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y), i = (y * w + x) * 4; a[i] = r; a[i + 1] = g; a[i + 2] = b; a[i + 3] = 255; } return a; };
      const sharp = mk(200, 200, (x, y) => { const v = ((x >> 3) + (y >> 3)) & 1 ? 40 : 215; return [v, v, v]; });
      const flat = mk(200, 200, () => [200, 200, 200]), dark = mk(200, 200, (x, y) => { const v = ((x >> 3) + (y >> 3)) & 1 ? 5 : 25; return [v, v, v]; });
      const Q = (px, w, h, ow, oh, m) => BTI.imageQualityFromPixels(px, w, h, ow, oh, m || "cell");
      add("IMG-01", "Image quality", "Sharp high-contrast pattern is not flagged for focus", "checkerboard", "ok", () => Q(sharp, 200, 200, 200, 200).items.find(i => i.name.startsWith("Focus")).status);
      add("IMG-02", "Image quality", "Flat featureless image is flagged for focus and contrast", "uniform grey", "poor,poor", () => { const q = Q(flat, 200, 200, 200, 200); return q.items.find(i => i.name.startsWith("Focus")).status + "," + q.items.find(i => i.name.startsWith("Contrast")).status; });
      add("IMG-03", "Image quality", "Very dark image is flagged for brightness; overall inadequate", "near-black", "poor,inadequate", () => { const q = Q(dark, 200, 200, 200, 200); return q.items.find(i => i.name.startsWith("Brightness")).status + "," + q.overall; });
      add("IMG-04", "Image quality", "Tiny whole-field image is flagged for resolution", "120×90 field", "poor", () => Q(sharp, 120, 90, 120, 90, "field").items.find(i => i.name === "Resolution").status);
    }
    return C;
  }

  BTI.selftest = {
    cases,
    run() {
      const out = cases().map(c => { let actual, ok = false; try { actual = String(c.fn()); ok = actual === String(c.expected); } catch (e) { actual = "ERROR: " + e.message; } return { id: c.id, category: c.cat, description: c.desc, input: c.input, expected: c.expected, actual, pass: ok }; });
      return { version: BTI.VERSION, date: new Date().toISOString(), total: out.length, passed: out.filter(x => x.pass).length, results: out };
    },
    csv(rep) { const q = s => '"' + String(s).replace(/"/g, '""') + '"'; return ["Test ID,Category,Description,Input,Expected,Actual,Result,Software version,Date"].concat(rep.results.map(r => [r.id, r.category, r.description, r.input, r.expected, r.actual, r.pass ? "PASS" : "FAIL", rep.version, rep.date].map(q).join(","))).join("\n"); }
  };

  function page(el) {
    const esc = BTI.util && BTI.util.esc ? BTI.util.esc : x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    el.innerHTML = `<div class="card"><h2>Self-test</h2><p class="mini">Runs ${cases().length} built-in checks on this browser: reference-profile selection, formulas, unit conversion, rule sanity, Westgard QC and import parsers. It verifies that the software behaves as specified using synthetic inputs — it does <b>not</b> validate clinical rules or reference intervals.</p><button class="btn" id="stRun">Run all tests</button> <button class="btn ghost" id="stCsv" hidden>Download report (CSV)</button><div id="stOut" style="margin-top:12px"></div></div>`;
    let rep = null;
    el.querySelector("#stRun").onclick = () => {
      rep = BTI.selftest.run();
      el.querySelector("#stOut").innerHTML = `<div class="alert ${rep.passed === rep.total ? "ok" : "crit"}"><b>${rep.passed} of ${rep.total} passed</b>Software ${esc(rep.version)} · ${esc(new Date(rep.date).toLocaleString("en-GB"))}</div><div style="overflow:auto"><table class="tbl"><thead><tr><th>ID</th><th>Category</th><th>Check</th><th>Input</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead><tbody>${rep.results.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.category)}</td><td>${esc(r.description)}</td><td>${esc(r.input)}</td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td><span class="tag ${r.pass ? "s-ok" : "s-crit"}">${r.pass ? "PASS" : "FAIL"}</span></td></tr>`).join("")}</tbody></table></div>`;
      el.querySelector("#stCsv").hidden = false;
      if (BTI.audit) BTI.audit("selftest.run", `${rep.passed}/${rep.total} passed`);
    };
    el.querySelector("#stCsv").onclick = () => rep && BTI.util.download(`self-test-${Date.now()}.csv`, BTI.selftest.csv(rep), "text/csv");
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("selftest", "Self-test", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
