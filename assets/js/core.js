/* Blood Test AI — core: parameter model, ranges, storage, settings, helpers.
   Works in the browser and in Node (for the optional middleware). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  BTI.VERSION = "3.10.1";

  BTI.GROUPS = [
    "Full blood count", "Red-cell indices", "White-cell differential", "Platelets",
    "Iron & anaemia studies", "Renal & metabolic", "Liver & inflammation"
  ];

  /* id  = short id used by the pattern engine
     key = field id / JSON key (kept identical to the original app so exports stay compatible) */
  const P = (id, key, n, f, u, g, range, pl, alias, extra) =>
    Object.assign({ id, key, n, f, u, g, pl, alias }, range, extra || {});

  BTI.PARAMS = [
    P("wbc", "wbc", "WBC", "White blood cells", "×10⁹/L", 0, { r: [4, 11] }, [0.1, 500], ["wbc", "whitebloodcell", "leukocytes", "leucocytes", "tlc", "totalwbc"]),
    P("rbc", "rbc", "RBC", "Red blood cells", "×10¹²/L", 0, { M: [4.5, 6], F: [4, 5.5] }, [1, 9], ["rbc", "redbloodcell", "erythrocytes"]),
    P("hb", "hb", "Hb", "Haemoglobin", "g/dL", 0, { M: [13, 18], F: [12, 16] }, [2, 25], ["hb", "hgb", "haemoglobin", "hemoglobin"]),
    P("hct", "hct", "HCT", "Haematocrit", "L/L", 0, { M: [0.4, 0.52], F: [0.36, 0.47] }, [0.08, 0.75], ["hct", "pcv", "haematocrit", "hematocrit"], { step: 0.001 }),
    P("mcv", "mcv", "MCV", "Mean cell volume", "fL", 1, { r: [80, 100] }, [40, 160], ["mcv"]),
    P("mch", "mch", "MCH", "Mean cell haemoglobin", "pg", 1, { r: [27, 33] }, [10, 50], ["mch"]),
    P("mchc", "mchc", "MCHC", "Mean cell Hb concentration", "g/dL", 1, { r: [32, 36] }, [20, 42], ["mchc"]),
    P("rdw", "rdw", "RDW-CV", "Red-cell distribution width", "%", 1, { r: [11.5, 14.5] }, [8, 40], ["rdw", "rdwcv"]),
    P("rdwsd", "rdw_sd", "RDW-SD", "Red-cell distribution width (SD)", "fL", 1, { r: [39, 46] }, [20, 100], ["rdwsd", "rdw-sd"]),
    P("retp", "retic_pct", "Retic %", "Reticulocytes (percent)", "%", 1, { r: [0.5, 2.5] }, [0, 50], ["retic%", "reticpct", "reticulocytepercent", "reticulocytes%", "retic"]),
    P("reta", "retic_abs", "Retic abs", "Reticulocytes (absolute)", "×10⁹/L", 1, { r: [25, 100] }, [0, 1000], ["reticabs", "reticulocytes#", "reticulocyteabsolute", "absoluteretic"]),
    P("bandp", "band_pct", "Band %", "Band neutrophils (percent)", "%", 2, { r: [0, 6] }, [0, 100], ["bandpct", "bands", "band%", "bandneutrophils"]),
    P("neup", "neut_pct", "Neutrophil %", "Neutrophils (percent)", "%", 2, { r: [40, 75] }, [0, 100], ["neutpct", "neutrophilpercent", "neutrophils%", "neut%"]),
    P("neu", "neut_abs", "Neutrophils", "Neutrophils (absolute)", "×10⁹/L", 2, { r: [2, 7.5] }, [0, 400], ["neutabs", "anc", "neutrophils", "neutrophilabsolute", "neut#"]),
    P("lymp", "lymph_pct", "Lymphocyte %", "Lymphocytes (percent)", "%", 2, { r: [20, 40] }, [0, 100], ["lymphpct", "lymphocytepercent", "lymph%", "lym%"]),
    P("lym", "lymph_abs", "Lymphocytes", "Lymphocytes (absolute)", "×10⁹/L", 2, { r: [1, 4] }, [0, 400], ["lymphabs", "alc", "lymphocytes", "lymph#", "lym#"]),
    P("monp", "mono_pct", "Monocyte %", "Monocytes (percent)", "%", 2, { r: [2, 10] }, [0, 100], ["monopct", "monocytepercent", "mono%"]),
    P("mon", "mono_abs", "Monocytes", "Monocytes (absolute)", "×10⁹/L", 2, { r: [0.2, 0.8] }, [0, 100], ["monoabs", "monocytes", "mono#"]),
    P("eosp", "eos_pct", "Eosinophil %", "Eosinophils (percent)", "%", 2, { r: [0, 6] }, [0, 100], ["eospct", "eosinophilpercent", "eos%"]),
    P("eos", "eos_abs", "Eosinophils", "Eosinophils (absolute)", "×10⁹/L", 2, { r: [0, 0.5] }, [0, 100], ["eosabs", "eosinophils", "eos#"]),
    P("basp", "baso_pct", "Basophil %", "Basophils (percent)", "%", 2, { r: [0, 2] }, [0, 100], ["basopct", "basophilpercent", "baso%"]),
    P("bas", "baso_abs", "Basophils", "Basophils (absolute)", "×10⁹/L", 2, { r: [0, 0.1] }, [0, 50], ["basoabs", "basophils", "baso#"]),
    P("plt", "plt", "Platelets", "Platelet count", "×10⁹/L", 3, { r: [150, 450] }, [1, 2500], ["plt", "platelets", "plateletcount"]),
    P("mpv", "mpv", "MPV", "Mean platelet volume", "fL", 3, { r: [7.5, 12.5] }, [4, 20], ["mpv"]),
    P("ferr", "ferritin", "Ferritin", "Ferritin", "µg/L", 4, { M: [30, 400], F: [15, 150] }, [0.5, 10000], ["ferritin"]),
    P("iron", "iron", "Iron", "Serum iron", "µmol/L", 4, { r: [10, 30] }, [0, 80], ["iron", "serumiron"]),
    P("tibc", "tibc", "TIBC", "Total iron-binding capacity", "µmol/L", 4, { r: [45, 72] }, [10, 150], ["tibc"]),
    P("b12", "b12", "Vitamin B12", "Vitamin B12", "ng/L", 4, { r: [200, 900] }, [10, 5000], ["b12", "vitaminb12", "cobalamin"]),
    P("fol", "folate", "Folate", "Folate", "µg/L", 4, { r: [3, 20] }, [0.2, 100], ["folate", "serumfolate"]),
    P("urea", "urea", "Urea", "Urea", "mmol/L", 5, { r: [2.5, 7.8] }, [0.5, 100], ["urea", "bun"]),
    P("creat", "creatinine", "Creatinine", "Creatinine", "µmol/L", 5, { M: [60, 110], F: [45, 90] }, [10, 2500], ["creatinine", "creat", "scr"]),
    P("ca", "calcium", "Calcium", "Calcium", "mmol/L", 5, { r: [2.2, 2.6] }, [0.8, 5], ["calcium", "ca"]),
    P("uric", "uric_acid", "Uric acid", "Uric acid", "µmol/L", 5, { M: [200, 430], F: [140, 360] }, [20, 1500], ["uricacid", "urate"]),
    P("bili", "bilirubin", "Bilirubin", "Total bilirubin", "µmol/L", 6, { r: [3, 21] }, [0, 800], ["bilirubin", "bili", "totalbilirubin"]),
    P("alp", "alp", "ALP", "Alkaline phosphatase", "U/L", 6, { r: [30, 130] }, [5, 3000], ["alp", "alkalinephosphatase"]),
    P("alb", "albumin", "Albumin", "Albumin", "g/L", 6, { r: [35, 50] }, [5, 70], ["albumin", "alb"]),
    P("crp", "crp", "CRP", "C-reactive protein", "mg/L", 6, { r: [0, 5] }, [0, 800], ["crp", "creactiveprotein"]),
    P("ldh", "ldh", "LDH", "Lactate dehydrogenase", "U/L", 6, { r: [120, 250] }, [20, 10000], ["ldh"]),
    P("esr", "esr", "ESR", "Erythrocyte sedimentation rate", "mm/h", 6, { r: [0, 20] }, [0, 150], ["esr"])
  ];
  BTI.BY_ID = Object.fromEntries(BTI.PARAMS.map(p => [p.id, p]));
  BTI.BY_KEY = Object.fromEntries(BTI.PARAMS.map(p => [p.key, p]));

  /* ---------- ranges (optionally overridden in Settings) ---------- */
  /* Legacy adult ranges (used to seed the internal library and as a fallback when the library module is absent) */
  BTI.legacyRange = function (p, sex, age, over) {
    if (p.id === "esr" && !(over && over.esr)) {
      if (age == null) return [0, 20];
      const m = sex === "F" ? (age + 10) / 2 : sex === "M" ? age / 2 : (age + 5) / 2;
      return [0, Math.max(10, m)];
    }
    const o = (over && over[p.id]) || {};
    const M = o.M || p.M, F = o.F || p.F, r = o.r || p.r;
    if (M && F) {
      if (sex === "M") return M;
      if (sex === "F") return F;
      return [Math.min(M[0], F[0]), Math.max(M[1], F[1])];
    }
    return r || M || F;
  };
  /* Returns [lo, hi] or null when no interval applies (e.g. internal library switched off and no external set). */
  BTI.getRange = function (p, sex, age, over) {
    if (BTI.refs && BTI.refs.ready) { const x = BTI.refs.lookup(p, sex, age, over); return x ? x.range : null; }
    return BTI.legacyRange(p, sex, age, over);
  };
  BTI.ctx = BTI.ctx || { profileOverride: null, pregnant: false, trimester: 1, ageDays: null };

  /* ---------- helpers ---------- */
  BTI.fmt = x => x == null || Number.isNaN(x) ? "–" : Math.abs(x) >= 100 ? String(Math.round(x)) : String(Math.round(x * 100) / 100);
  BTI.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  BTI.numOrNull = s => { if (s === "" || s == null) return null; const n = parseFloat(s); return Number.isFinite(n) ? n : null; };
  BTI.valid = v => v !== null && v !== undefined && Number.isFinite(v);

  /* ---------- storage (safe in private mode / Node) ---------- */
  const mem = {};
  const ls = () => { try { return root.localStorage; } catch (e) { return null; } };
  const ss = () => { try { return root.sessionStorage; } catch (e) { return null; } };
  BTI.store = {
    get(k, def) { try { const s = ls(); const raw = s ? s.getItem("bti:" + k) : mem[k]; return raw == null ? def : JSON.parse(raw); } catch (e) { return def; } },
    set(k, v) { try { const s = ls(); const raw = JSON.stringify(v); if (s) s.setItem("bti:" + k, raw); else mem[k] = raw; } catch (e) { } },
    del(k) { try { const s = ls(); if (s) s.removeItem("bti:" + k); delete mem[k]; } catch (e) { } },
    sget(k, def) { try { const s = ss(); const raw = s ? s.getItem("bti:" + k) : null; return raw == null ? def : JSON.parse(raw); } catch (e) { return def; } },
    sset(k, v) { try { const s = ss(); if (s) s.setItem("bti:" + k, JSON.stringify(v)); } catch (e) { } },
    sdel(k) { try { const s = ss(); if (s) s.removeItem("bti:" + k); } catch (e) { } }
  };

  /* ---------- settings ---------- */
  BTI.PRESETS = {
    clinical: { name: "Clinical teal", brand: "#0f766e", brand2: "#115e59", accent: "#2563eb" },
    crimson: { name: "Crimson", brand: "#b3243b", brand2: "#7a1426", accent: "#2f6fed" },
    ocean: { name: "Ocean", brand: "#0b6bcb", brand2: "#084b91", accent: "#12a594" },
    forest: { name: "Forest", brand: "#1f7a4d", brand2: "#145437", accent: "#c27c0e" },
    violet: { name: "Violet", brand: "#6d3fd1", brand2: "#4a249a", accent: "#e0457b" },
    slate: { name: "Slate", brand: "#3b4a63", brand2: "#222d40", accent: "#e06c2f" },
    contrast: { name: "High contrast", brand: "#000000", brand2: "#1a1a1a", accent: "#0050d8" }
  };
  BTI.DEFAULT_SETTINGS = {
    theme: "auto", lang: "en", preset: "clinical", colors: { light: {}, dark: {} }, fontScale: 1, density: "comfortable", radius: 14,
    offline: false,
    ai2: { provider: "none", model: "", endpoint: "" },
    ai: { provider: "none", model: "", endpoint: "", rememberKey: false, temperature: 0.2, deidentify: true, includeImages: false, extraSystem: "", maxTokens: 1500 },
    middleware: { enabled: false, url: "", authHeader: "Authorization", authValue: "", allowedOrigins: "" },
    ranges: {}, showFlagsOnInput: true,
    integrations: { refLibrary: true, ai: true, aiMorph: true, ml: true, externalApi: true, autoImport: true, autoRef: true, formulas: true, history: true, manualMorphFeed: true },
    role: "admin", refs: { activeSet: "internal" },
    config: { ancIncludesBands: false, deltaPct: { hb: 20, wbc: 50, plt: 50, mcv: 8, neu: 60 }, critical: { hbLow: 7, hbHigh: 20, wbcLow: 1, wbcHigh: 30, neuSevere: 0.5, neuModerate: 1, pltVeryLow: 30, pltLow: 50, pltHigh: 1000 } }
  };
  const deepMerge = (a, b) => {
    const out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    Object.keys(b || {}).forEach(k => {
      out[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && typeof a[k] === "object" && a[k] && !Array.isArray(a[k]) ? deepMerge(a[k], b[k]) : b[k];
    });
    return out;
  };
  BTI.settings = deepMerge(BTI.DEFAULT_SETTINGS, BTI.store.get("settings", {}));
  BTI.saveSettings = function () {
    const copy = JSON.parse(JSON.stringify(BTI.settings));
    // secrets are never written to the main settings blob
    delete copy.ai.key; delete copy.middleware.authValue;
    BTI.store.set("settings", copy);
  };
  /* API keys: session-only by default; persisted only if the user ticks "remember" */
  BTI.secrets = {
    get(name) { return BTI.store.sget("sec:" + name, null) || BTI.store.get("sec:" + name, ""); },
    set(name, val, remember) {
      BTI.store.sdel("sec:" + name); BTI.store.del("sec:" + name);
      if (!val) return;
      if (remember) BTI.store.set("sec:" + name, val); else BTI.store.sset("sec:" + name, val);
    }
  };

  /* ---------- integrations (each one genuinely gates its feature) ---------- */
  BTI.integrations = {
    LIST: [
      ["refLibrary", "Internal reference library", "When off, only an active external/lab reference set is used; results without an interval are shown as “not assessed”."],
      ["autoRef", "Automatic reference-profile selection", "When off, the reference profile must be chosen manually."],
      ["formulas", "Automated formulas", "When off, no calculated indices are produced (and pattern checks that need them are skipped)."],
      ["ai", "AI interpretation", "Stops all AI explanation and chat calls. Rules, formulas and morphology are unaffected."],
      ["aiMorph", "AI morphology", "Stops image analysis by AI. Manual morphology is unaffected."],
      ["ml", "Machine learning", "Hides model training and the model second opinion."],
      ["externalApi", "External API / middleware", "Blocks the middleware provider and the postMessage embedding API."],
      ["autoImport", "Automatic import (batch extraction)", "When off, results can only be typed in."],
      ["history", "Historical comparison & delta checks", "When off, comparison pages and delta flags are unavailable."],
      ["manualMorphFeed", "Use manual morphology in rule engines", "When off, recorded manual findings are not passed to the rule engines."],
      ["qc", "Quality control module", "Hides the QC page and stops QC status being shown on results."],
      ["analyzers", "Analyzer integration (HL7 mapping)", "Hides the analyzer registry; HL7 files can still be read by Batch import using the dictionary only."]
    ],
    on(k) { const v = (BTI.settings.integrations || {})[k]; return v !== false; },
    why(k) { const x = this.LIST.find(i => i[0] === k); return x ? `“${x[1]}” is switched off in Administration → Integrations. ${x[2]}` : ""; }
  };

  /* ---------- roles (UI-level only — real enforcement needs a secured backend) & audit trail ---------- */
  BTI.ROLES = { viewer: "Viewer", tech: "Technologist", admin: "Administrator" };
  BTI.can = function (perm) {
    const r = BTI.settings.role || "admin";
    const map = { viewer: ["view"], tech: ["view", "enter", "review", "morph", "import", "report"], admin: ["view", "enter", "review", "morph", "import", "report", "config", "delete"] };
    return (map[r] || map.viewer).includes(perm);
  };
  /* Offline mode: refuses every call that would leave this device (AI providers, CDN libraries, image search). Local servers still work. */
  BTI.net = {
    isLocal(u) { try { const h = new URL(u, "http://x").hostname; return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(h) || h === "x"; } catch (e) { return false; } },
    guard(url, what) { if (BTI.settings.offline && !BTI.net.isLocal(url)) throw new Error("Offline mode is on, so " + (what || "this request") + " is blocked. Turn it off in Settings to use online features."); }
  };
  BTI.audit = function (action, detail) {
    const log = BTI.store.get("audit", []); log.push({ ts: Date.now(), role: BTI.settings.role || "admin", action, detail: detail == null ? "" : String(detail).slice(0, 400) });
    BTI.store.set("audit", log.slice(-1500));
  };

  /* ---------- tiny event bus ---------- */
  const handlers = {};
  BTI.on = (ev, fn) => { (handlers[ev] = handlers[ev] || []).push(fn); };
  BTI.emit = (ev, data) => { (handlers[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
