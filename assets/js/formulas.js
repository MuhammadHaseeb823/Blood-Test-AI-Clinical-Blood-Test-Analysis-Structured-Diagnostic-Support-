/* Formula engine — independent of AI. Safe expression evaluator (no eval), versioned definitions,
   validity conditions, missing-value handling, reference sources. Measured and calculated values stay distinct.
   Variables use internal units: hb g/dL · rbc ×10¹²/L · hct L/L (also hct_pct) · wbc/plt/diff ×10⁹/L · % for percentages. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* ---------- tiny expression parser: numbers, names, + - * / ^, ( ), comparisons, functions ---------- */
  const FUN = { min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, log: Math.log, ln: Math.log, log10: Math.log10, exp: Math.exp, pow: Math.pow, round: Math.round, floor: Math.floor, ceil: Math.ceil,
    coalesce: (...a) => { for (const x of a) if (Number.isFinite(x)) return x; return NaN; },
    iff: (c, a, b) => (Number.isFinite(c) ? (c ? a : b) : NaN) };
  function tokenize(src) {
    const t = [], re = /\s*(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|>=|<=|==|!=|&&|\|\||[-+*/^(),<>!])/y; let m, i = 0;
    while (i < src.length) { re.lastIndex = i; m = re.exec(src); if (!m) { if (/^\s*$/.test(src.slice(i))) break; throw new Error("Unexpected character at " + (i + 1) + ": “" + src[i] + "”"); } t.push(m[1]); i = re.lastIndex; }
    return t;
  }
  function parse(src) {
    const t = tokenize(src); let p = 0; const peek = () => t[p], next = () => t[p++];
    const expect = x => { if (next() !== x) throw new Error("Expected “" + x + "”"); };
    function prim() {
      const x = next(); if (x === undefined) throw new Error("Unexpected end of formula");
      if (/^[\d.]/.test(x)) return { n: parseFloat(x) };
      if (x === "(") { const e = or(); expect(")"); return e; }
      if (x === "-") return { u: "-", a: pow() }; if (x === "+") return pow(); if (x === "!") return { u: "!", a: pow() };
      if (/^[A-Za-z_]/.test(x)) {
        if (peek() === "(") { next(); const args = []; if (peek() !== ")") { do { args.push(or()); } while (peek() === "," && next()); } expect(")"); if (!FUN[x]) throw new Error("Unknown function “" + x + "”"); return { f: x, args }; }
        return { v: x };
      }
      throw new Error("Unexpected “" + x + "”");
    }
    function pow() { let b = prim(); if (peek() === "^") { next(); b = { b: "^", l: b, r: pow() }; } return b; }
    function mul() { let l = pow(); while (peek() === "*" || peek() === "/") { const o = next(); l = { b: o, l, r: pow() }; } return l; }
    function add() { let l = mul(); while (peek() === "+" || peek() === "-") { const o = next(); l = { b: o, l, r: mul() }; } return l; }
    function cmp() { let l = add(); while ([">", "<", ">=", "<=", "==", "!="].includes(peek())) { const o = next(); l = { b: o, l, r: add() }; } return l; }
    function and() { let l = cmp(); while (peek() === "&&") { next(); l = { b: "&&", l, r: cmp() }; } return l; }
    function or() { let l = and(); while (peek() === "||") { next(); l = { b: "||", l, r: and() }; } return l; }
    const ast = or(); if (p < t.length) throw new Error("Unexpected “" + t[p] + "”"); return ast;
  }
  function ev(n, vars) {
    if (n.n !== undefined) return n.n;
    if (n.v) { const x = vars[n.v]; return x === undefined || x === null ? NaN : x; }
    if (n.u) { const a = ev(n.a, vars); return n.u === "-" ? -a : (Number.isFinite(a) ? +!a : NaN); }
    if (n.f) return FUN[n.f](...n.args.map(a => ev(a, vars)));
    const a = ev(n.l, vars), b = ev(n.r, vars);
    switch (n.b) { case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return a / b; case "^": return Math.pow(a, b);
      /* comparisons with an unknown (NaN) operand are unknown, not false → reported as "missing", not "invalid" */
      case ">": case "<": case ">=": case "<=": case "==": case "!=": if (Number.isNaN(a) || Number.isNaN(b)) return NaN; break;
      case "&&": if ((a === 0 && !Number.isNaN(a)) || (b === 0 && !Number.isNaN(b))) return 0; if (Number.isNaN(a) || Number.isNaN(b)) return NaN; return +(!!a && !!b);
      case "||": if ((a && !Number.isNaN(a)) || (b && !Number.isNaN(b))) return 1; if (Number.isNaN(a) || Number.isNaN(b)) return NaN; return 0; }
    switch (n.b) { case ">": return +(a > b); case "<": return +(a < b); case ">=": return +(a >= b); case "<=": return +(a <= b); case "==": return +(a === b); case "!=": return +(a !== b); }
    return NaN;
  }
  const names = n => n.n !== undefined ? [] : n.v ? [n.v] : n.u ? names(n.a) : n.f ? n.args.flatMap(names) : names(n.l).concat(names(n.r));

  /* ---------- default library ---------- */
  const F = (id, name, expr, unit, requires, validity, source, extra) => Object.assign({ id, name, expr, unit, requires, validity: validity || "", source, version: 1, reviewed: "2026-11-23", enabled: true, kind: "calculated", note: "" }, extra || {});
  const SRC_STD = "Standard haematology definition";
  BTI.formulas = {
    parse, evaluate: (src, vars) => ev(parse(src), vars), variables: src => Array.from(new Set(names(parse(src)))),
    DEFAULTS: [
      F("mcvC", "MCV (calculated)", "hct_pct*10/rbc", "fL", ["hct", "rbc"], "rbc>0", SRC_STD + ": MCV = Hct(%) × 10 / RBC"),
      F("mchC", "MCH (calculated)", "hb*10/rbc", "pg", ["hb", "rbc"], "rbc>0", SRC_STD + ": MCH = Hb(g/dL) × 10 / RBC"),
      F("mchcC", "MCHC (calculated)", "hb/hct", "g/dL", ["hb", "hct"], "hct>0", SRC_STD + ": MCHC = Hb(g/dL) × 100 / Hct(%)"),
      F("anc", "Absolute neutrophil count", "wbc*(neup+iff(bands_in_anc, coalesce(bandp,0), 0))/100", "×10⁹/L", ["wbc", "neup"], "wbc>=0", SRC_STD + ": ANC = WBC × neutrophil % / 100 (bands added when enabled in Administration → Rules)"),
      F("aec", "Absolute eosinophil count", "wbc*eosp/100", "×10⁹/L", ["wbc", "eosp"], "wbc>=0", SRC_STD + ": AEC = WBC × eosinophil % / 100"),
      F("alc", "Absolute lymphocyte count", "wbc*lymp/100", "×10⁹/L", ["wbc", "lymp"], "wbc>=0", SRC_STD + ": ALC = WBC × lymphocyte % / 100"),
      F("amc", "Absolute monocyte count", "wbc*monp/100", "×10⁹/L", ["wbc", "monp"], "wbc>=0", SRC_STD),
      F("abc", "Absolute basophil count", "wbc*basp/100", "×10⁹/L", ["wbc", "basp"], "wbc>=0", SRC_STD),
      F("mentzer", "Mentzer index", "mcv/rbc", "", ["mcv", "rbc"], "rbc>0", "Mentzer 1973 (screening heuristic): MCV / RBC"),
      F("rdwi", "RDW index (RDWI)", "mcv*rdw/rbc", "", ["mcv", "rdw", "rbc"], "rbc>0", "Jayabose et al. 1999 (screening heuristic): MCV × RDW-CV / RBC", { note: "Limitation: screening index only; cut-offs differ between analyzers/populations. Never diagnostic alone." }),
      F("shineLal", "Shine & Lal index", "mcv^2*mch/100", "", ["mcv", "mch"], "", "Shine & Lal 1977 (screening heuristic): MCV² × MCH / 100", { note: "Limitation: screening index only; population-dependent cut-off. Never diagnostic alone." }),
      F("greenKing", "Green & King index", "mcv^2*rdw/(hb*100)", "", ["mcv", "rdw", "hb"], "hb>0", "Green & King 1989 (screening heuristic): MCV² × RDW-CV / (Hb g/dL × 100)", { note: "Limitation: screening index only; population-dependent cut-off. Never diagnostic alone." }),
      F("plr", "Platelet : lymphocyte ratio", "plt/coalesce(lym,alc)", "", ["plt"], "coalesce(lym,alc)>0", "Platelets / absolute lymphocytes (measured, otherwise calculated ALC)", { note: "Limitation: non-specific inflammatory marker; no universal cut-off." }),
      F("mlr", "Monocyte : lymphocyte ratio", "coalesce(mon,amc)/coalesce(lym,alc)", "", [], "coalesce(lym,alc)>0 && coalesce(mon,amc)>=0", "Absolute monocytes / absolute lymphocytes (measured, otherwise calculated)", { note: "Limitation: non-specific inflammatory marker; no universal cut-off." }),
      F("rdwCheck", "Rule of three (Hct% ÷ Hb)", "hct_pct/hb", "", ["hct", "hb"], "hb>0", "Hct(%) ≈ 3 × Hb(g/dL) in normal red cells"),
      F("tsat", "Transferrin saturation", "iron/tibc*100", "%", ["iron", "tibc"], "tibc>0", SRC_STD + ": serum iron / TIBC × 100"),
      F("nlr", "Neutrophil : lymphocyte ratio", "coalesce(neu,anc)/coalesce(lym,alc)", "", [], "coalesce(lym,alc)>0", "Uses measured absolute counts, otherwise calculated ANC/ALC"),
      F("cca", "Albumin-corrected calcium", "ca+0.02*(40-alb)", "mmol/L", ["ca", "alb"], "alb>0", "Payne et al. 1973 correction (albumin in g/L)"),
      F("egfr", "eGFR (CKD-EPI 2021, creatinine)", "142*pow(min(creat/88.4/(0.9-0.2*sexf),1),-0.302+0.061*sexf)*pow(max(creat/88.4/(0.9-0.2*sexf),1),-1.2)*pow(0.9938,age)*(1+0.012*sexf)", "mL/min/1.73m²", ["creat"], "age>=18 && creat>0", "Inker et al., NEJM 2021 — valid for adults only", { note: "Not calculated for patients under 18; paediatric eGFR needs a different equation." }),
      F("retaC", "Reticulocytes (absolute, calculated)", "retp*rbc*10", "×10⁹/L", ["retp", "rbc"], "rbc>0", "Retic % × RBC"),
      F("wbcCorr", "WBC corrected for NRBC", "wbc*100/(100+nrbc100)", "×10⁹/L", ["wbc"], "nrbc100>=0", "Corrected WBC = WBC × 100 / (100 + NRBC per 100 WBC); NRBC count comes from manual morphology")
    ]
  };
  const FM = BTI.formulas;
  FM.store = () => BTI.store.get("formulas", null);
  /* effective library: defaults overlaid with user changes (edits, additions, disabled flags), each with version history */
  FM.library = function () {
    const saved = FM.store() || {}, out = [];
    FM.DEFAULTS.forEach(d => { const s = saved[d.id]; out.push(s ? Object.assign({}, d, s.current, { custom: false, history: s.history || [] }) : Object.assign({}, d, { custom: false, history: [] })); });
    Object.keys(saved).forEach(id => { if (!FM.DEFAULTS.find(d => d.id === id)) out.push(Object.assign({ custom: true }, saved[id].current, { history: saved[id].history || [] })); });
    return out;
  };
  FM.save = function (f, reason) {
    const saved = FM.store() || {}, prev = FM.library().find(x => x.id === f.id), entry = saved[f.id] || { history: [] };
    if (prev) entry.history = (entry.history || []).concat([{ ts: Date.now(), role: BTI.settings.role, reason: reason || "", snapshot: Object.assign({}, { name: prev.name, expr: prev.expr, unit: prev.unit, validity: prev.validity, source: prev.source, version: prev.version, enabled: prev.enabled, requires: prev.requires, note: prev.note }) }]).slice(-30);
    entry.current = { id: f.id, name: f.name, expr: f.expr, unit: f.unit, validity: f.validity || "", requires: f.requires || [], source: f.source || "", note: f.note || "", enabled: f.enabled !== false, version: (prev ? prev.version : 0) + 1, reviewed: new Date().toISOString().slice(0, 10), kind: "calculated" };
    saved[f.id] = entry; BTI.store.set("formulas", saved); BTI.audit("formula.save", `${f.id} v${entry.current.version}${reason ? " — " + reason : ""}`); return entry.current;
  };
  FM.toggle = function (id, on) { const f = FM.library().find(x => x.id === id); if (f) { const c = Object.assign({}, f, { enabled: on }); FM.save(c, on ? "enabled" : "disabled"); } };
  FM.restore = function (id, idx) {
    const f = FM.library().find(x => x.id === id); if (!f || !f.history[idx]) return; const snap = f.history[idx].snapshot; FM.save(Object.assign({}, f, snap), "restored v" + snap.version);
  };
  FM.reset = function (id) { const saved = FM.store() || {}; delete saved[id]; BTI.store.set("formulas", saved); BTI.audit("formula.reset", id); };
  FM.validate = function (f) {
    const errs = []; if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(f.id || "")) errs.push("ID must be letters, numbers and underscores.");
    try { FM.parse(f.expr); } catch (e) { errs.push("Formula: " + e.message); }
    if (f.validity) try { FM.parse(f.validity); } catch (e) { errs.push("Validity: " + e.message); }
    return errs;
  };

  /* variables available to formulas from a data object keyed by original keys */
  FM.vars = function (d, extra) {
    const v = {}; BTI.PARAMS.forEach(p => { if (BTI.valid(d[p.key])) v[p.id] = d[p.key]; });
    if (v.hct != null) v.hct_pct = v.hct * 100;
    v.age = BTI.valid(d.age) ? d.age : NaN; v.sexf = d.gender === "F" ? 1 : d.gender === "M" ? 0 : NaN;
    v.bands_in_anc = BTI.settings.config && BTI.settings.config.ancIncludesBands ? 1 : 0;
    return Object.assign(v, extra || {});
  };
  /* run all enabled formulas in order; later ones can use earlier outputs by id */
  FM.run = function (d, extra) {
    const res = {}, rows = [], vars = FM.vars(d, extra);
    if (!BTI.integrations.on("formulas")) return { values: {}, rows: [], off: true };
    FM.library().forEach(f => {
      if (f.enabled === false) { rows.push({ id: f.id, name: f.name, status: "disabled", unit: f.unit, version: f.version }); return; }
      let val = NaN, status = "ok", why = "";
      try {
        const ast = parse(f.expr), need = names(ast).filter(n => n !== "bands_in_anc" && n !== "sexf" && n !== "age" && n !== "hct_pct" && !(n in FUN));
        const miss = (f.requires || []).filter(r => !Number.isFinite(vars[r]));
        if (miss.length) { status = "missing"; why = "Missing: " + miss.map(m => (BTI.BY_ID[m] || { n: m }).n).join(", "); }
        else {
          if (f.validity) { const ok = ev(parse(f.validity), vars); if (!ok) { status = Number.isNaN(ok) ? "missing" : "invalid"; why = status === "missing" ? "Inputs missing" : "Validity condition not met (" + f.validity + ")"; } }
          if (status === "ok") { val = ev(ast, vars); if (!Number.isFinite(val)) { status = "missing"; val = NaN; why = why || "Inputs missing or result undefined"; } }
        }
      } catch (e) { status = "error"; why = e.message; }
      if (status === "ok") { res[f.id] = val; vars[f.id] = val; }
      rows.push({ id: f.id, name: f.name, value: status === "ok" ? val : null, unit: f.unit, status, why, expr: f.expr, source: f.source, version: f.version, reviewed: f.reviewed, kind: "calculated" });
    });
    return { values: res, rows };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
