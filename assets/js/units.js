/* Unit recognition & conversion. Every parameter has one INTERNAL unit; other units carry a factor
   (value_in_internal = value × factor). Incompatible conversions are refused; unknown units are never assumed.
   Factors can be edited in Administration → Units (stored as overrides, logged). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* [label, factor, aliases(normalised), note?] */
  const CELLS = (internal) => [[internal, 1, ["x10^9/l", "10^9/l", "10e9/l", "×10⁹/l", "x10⁹/l", "g/l", "gpt/l", "109/l", "x10e9/l", "10*9/l", "k/ul", "k/µl", "×10³/µl", "x10^3/ul", "10^3/ul", "10³/µl", "10^3/µl", "x10³/µl", "10^3/mm3", "x10^3/mm3", "10³/mm³", "thou/ul", "thousand/ul", "k/mm3"]], ["/µL", 0.001, ["/ul", "/µl", "per ul", "/mm3", "/mm³", "cells/ul", "cells/µl", "cells/mm3"]]];
  const DEFS = {
    hb: { internal: "g/dL", units: [["g/dL", 1, ["g/dl", "gm/dl", "gm%", "g%"]], ["g/L", 0.1, ["g/l", "gm/l"]], ["mmol/L", 1.611, ["mmol/l"], "monomeric Hb basis (×1.611)"]] },
    rbc: { internal: "×10¹²/L", units: [["×10¹²/L", 1, ["x10^12/l", "10^12/l", "×10¹²/l", "x10¹²/l", "t/l", "tera/l", "x10e12/l", "10*12/l", "×10⁶/µl", "x10^6/ul", "10^6/ul", "10^6/µl", "10⁶/µl", "m/ul", "m/µl", "mill/ul", "million/ul", "10^6/mm3", "x10^6/mm3", "mil/ul", "mil/µl", "x10⁶/µl"]], ["/µL", 1e-6, ["/ul", "/µl", "/mm3", "/mm³", "cells/ul"]]] },
    hct: { internal: "L/L", units: [["L/L", 1, ["l/l", "fraction", "ratio"]], ["%", 0.01, ["%", "percent", "pcv%", "vol%"]]] },
    mcv: { internal: "fL", units: [["fL", 1, ["fl", "µm³", "um3", "µm3", "um^3", "µm^3", "femtolitre", "femtoliter"]]] },
    mch: { internal: "pg", units: [["pg", 1, ["pg", "picogram"]], ["fmol", 16.115, ["fmol"], "÷ → pg (×16.115)"]] },
    mchc: { internal: "g/dL", units: [["g/dL", 1, ["g/dl", "gm/dl", "g%"]], ["g/L", 0.1, ["g/l"]]] },
    rdw: { internal: "%", units: [["%", 1, ["%", "percent"]]] },
    rdwsd: { internal: "fL", units: [["fL", 1, ["fl"]]] },
    retp: { internal: "%", units: [["%", 1, ["%", "percent"]]] },
    reta: { internal: "×10⁹/L", units: CELLS("×10⁹/L") },
    wbc: { internal: "×10⁹/L", units: CELLS("×10⁹/L") }, neu: { internal: "×10⁹/L", units: CELLS("×10⁹/L") }, lym: { internal: "×10⁹/L", units: CELLS("×10⁹/L") },
    mon: { internal: "×10⁹/L", units: CELLS("×10⁹/L") }, eos: { internal: "×10⁹/L", units: CELLS("×10⁹/L") }, bas: { internal: "×10⁹/L", units: CELLS("×10⁹/L") },
    plt: { internal: "×10⁹/L", units: CELLS("×10⁹/L") },
    neup: { internal: "%", units: [["%", 1, ["%", "percent"]]] }, lymp: { internal: "%", units: [["%", 1, ["%", "percent"]]] }, monp: { internal: "%", units: [["%", 1, ["%", "percent"]]] },
    eosp: { internal: "%", units: [["%", 1, ["%", "percent"]]] }, basp: { internal: "%", units: [["%", 1, ["%", "percent"]]] }, bandp: { internal: "%", units: [["%", 1, ["%", "percent"]]] },
    mpv: { internal: "fL", units: [["fL", 1, ["fl"]]] },
    ferr: { internal: "µg/L", units: [["µg/L", 1, ["ug/l", "µg/l", "ng/ml", "mcg/l"]], ["pmol/L", 0.445, ["pmol/l"], "÷ 2.247"]] },
    iron: { internal: "µmol/L", units: [["µmol/L", 1, ["umol/l", "µmol/l", "micromol/l"]], ["µg/dL", 0.1791, ["ug/dl", "µg/dl", "mcg/dl"]]] },
    tibc: { internal: "µmol/L", units: [["µmol/L", 1, ["umol/l", "µmol/l"]], ["µg/dL", 0.1791, ["ug/dl", "µg/dl", "mcg/dl"]]] },
    b12: { internal: "ng/L", units: [["ng/L", 1, ["ng/l", "pg/ml"]], ["pmol/L", 1.355, ["pmol/l"]]] },
    fol: { internal: "µg/L", units: [["µg/L", 1, ["ug/l", "µg/l", "ng/ml"]], ["nmol/L", 0.4413, ["nmol/l"]]] },
    urea: { internal: "mmol/L", units: [["mmol/L", 1, ["mmol/l"]], ["BUN mg/dL", 0.357, ["bun mg/dl", "mg/dl bun"], "urea-nitrogen basis"]] },
    creat: { internal: "µmol/L", units: [["µmol/L", 1, ["umol/l", "µmol/l"]], ["mg/dL", 88.4, ["mg/dl"]]] },
    ca: { internal: "mmol/L", units: [["mmol/L", 1, ["mmol/l"]], ["mg/dL", 0.2495, ["mg/dl"]]] },
    uric: { internal: "µmol/L", units: [["µmol/L", 1, ["umol/l", "µmol/l"]], ["mg/dL", 59.48, ["mg/dl"]]] },
    bili: { internal: "µmol/L", units: [["µmol/L", 1, ["umol/l", "µmol/l"]], ["mg/dL", 17.1, ["mg/dl"]]] },
    alp: { internal: "U/L", units: [["U/L", 1, ["u/l", "iu/l"]]] },
    alb: { internal: "g/L", units: [["g/L", 1, ["g/l"]], ["g/dL", 10, ["g/dl"]]] },
    crp: { internal: "mg/L", units: [["mg/L", 1, ["mg/l"]], ["mg/dL", 10, ["mg/dl"]]] },
    ldh: { internal: "U/L", units: [["U/L", 1, ["u/l", "iu/l"]]] },
    esr: { internal: "mm/h", units: [["mm/h", 1, ["mm/hr", "mm/h", "mm/1st hr", "mm/hour"]]] }
  };

  const norm = u => String(u == null ? "" : u).toLowerCase().replace(/\s+/g, "").replace(/[µμ]/g, "µ").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, c => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).replace(/[·×]/g, "x").replace(/\*/g, "^");
  const normAlias = u => norm(u).replace(/^x/, "x").replace(/µ/g, "u");

  function factorOverrides() { return (BTI.store && BTI.store.get("unitFactors", {})) || {}; }

  BTI.units = {
    DEFS,
    list(id) { return DEFS[id] ? DEFS[id].units.map(u => u[0]) : []; },
    internal(id) { return DEFS[id] ? DEFS[id].internal : (BTI.BY_ID[id] || {}).u || ""; },
    factor(id, unitLabel) {
      const d = DEFS[id]; if (!d) return null; const u = d.units.find(x => x[0] === unitLabel); if (!u) return null;
      const ov = factorOverrides()[id + "|" + unitLabel]; return ov != null ? ov : u[1];
    },
    /* Recognise a unit string for a parameter → label or null (never guesses) */
    recognise(id, text) {
      const d = DEFS[id]; if (!d || text == null || String(text).trim() === "") return null; const t = normAlias(text);
      for (const u of d.units) { if (normAlias(u[0]) === t || u[2].some(a => normAlias(a) === t)) return u[0]; }
      return null;
    },
    /* convert a value between two units of the same parameter */
    convert(id, value, from, to) {
      const d = DEFS[id]; if (!d) return { ok: false, error: "No unit table for this parameter." };
      if (!Number.isFinite(value)) return { ok: false, error: "Enter a numeric value." };
      const a = this.factor(id, from), b = this.factor(id, to);
      if (a == null) return { ok: false, error: `“${from || "?"}” is not a recognised unit for this parameter.` };
      if (b == null) return { ok: false, error: `“${to || "?"}” is not a recognised unit for this parameter.` };
      return { ok: true, value: value * a / b, from, to };
    },
    toInternal(id, value, unit) { const f = this.factor(id, unit || this.internal(id)); return f == null ? null : value * f; },
    note(id, unit) { const d = DEFS[id]; const u = d && d.units.find(x => x[0] === unit); return u && u[3] || ""; }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
