/* Automated haematology interpretation (rule-based, independent of AI).
   Produces pattern DESCRIPTIONS from flagged indices using the selected (age-specific) reference interval.
   Thresholds can be overridden per rule (Administration → Rules). Never a diagnosis. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* simple rules: parameter + direction. Composite rules defined below. */
  const SIMPLE = [
    { id: "anaemia", label: "Haemoglobin below the reference interval", p: "hb", dir: "low", concept: "anaemia" },
    { id: "microcytosis", label: "Reduced MCV (microcytosis)", p: "mcv", dir: "low", concept: "microcytosis" },
    { id: "macrocytosis", label: "Increased MCV (macrocytosis)", p: "mcv", dir: "high", concept: "macrocytosis" },
    { id: "hypochromia", label: "Reduced MCH (hypochromia)", p: "mch", dir: "low", concept: "hypochromia" },
    { id: "lowMchc", label: "Reduced MCHC", p: "mchc", dir: "low", concept: "hypochromia" },
    { id: "rdwHigh", label: "Increased RDW (anisocytosis on indices)", p: "rdw", dir: "high", concept: "anisocytosis" },
    { id: "neutrophilia", label: "Neutrophilia", p: "neu", dir: "high", concept: "neutrophilia" },
    { id: "neutropenia", label: "Neutropenia", p: "neu", dir: "low", concept: "neutropenia" },
    { id: "lymphocytosis", label: "Lymphocytosis", p: "lym", dir: "high", concept: "lymphocytosis" },
    { id: "lymphopenia", label: "Lymphopenia", p: "lym", dir: "low", concept: "lymphopenia" },
    { id: "eosinophilia", label: "Eosinophilia", p: "eos", dir: "high", concept: "eosinophilia" },
    { id: "thrombocytosis", label: "Thrombocytosis", p: "plt", dir: "high", concept: "thrombocytosis" },
    { id: "thrombocytopenia", label: "Thrombocytopenia", p: "plt", dir: "low", concept: "thrombocytopenia" },
    { id: "leucopenia", label: "Reduced total white-cell count", p: "wbc", dir: "low", concept: "leucopenia" },
    { id: "leucocytosis", label: "Raised total white-cell count", p: "wbc", dir: "high", concept: "leucocytosis" },
    { id: "erythrocytosis", label: "Raised haemoglobin", p: "hb", dir: "high", concept: "erythrocytosis" }
  ];
  const COMPOSITE = [
    { id: "pancytopenia", label: "Pancytopenia-type picture (low Hb, low neutrophils/WBC and low platelets)", concept: "pancytopenia" },
    { id: "bicytopenia", label: "Bicytopenia (two of: low Hb, low neutrophils/WBC, low platelets)", concept: "bicytopenia" }
  ];

  const cfg = () => BTI.store.get("rulesCfg", {});
  BTI.interp = {
    SIMPLE, COMPOSITE,
    all() { const c = cfg(); return SIMPLE.concat(COMPOSITE).map(r => Object.assign({ enabled: true, lo: null, hi: null }, r, c[r.id] || {})); },
    save(id, patch) { const c = cfg(); c[id] = Object.assign({}, c[id], patch); BTI.store.set("rulesCfg", c); BTI.audit("rule.save", id + " " + JSON.stringify(patch)); },
    reset(id) { const c = cfg(); delete c[id]; BTI.store.set("rulesCfg", c); BTI.audit("rule.reset", id); },

    /* a: BTI.analyse() output. Returns { findings:[{id,label,value,unit,detail,concept,basis}], description, concepts:Set } */
    run(a) {
      const rules = this.all(), found = [], flagged = {};
      const state = {};
      rules.filter(r => r.p).forEach(r => {
        const v = a.v[BTI.BY_ID[r.p] && BTI.BY_ID[r.p].id]; if (v == null) { state[r.id] = null; return; }
        const rg = a.rng[r.p]; let lo = r.lo != null ? r.lo : rg ? rg[0] : null, hi = r.hi != null ? r.hi : rg ? rg[1] : null;
        if (lo == null && hi == null) { state[r.id] = null; return; }
        const hit = r.dir === "low" ? (lo != null && v < lo) : (hi != null && v > hi);
        state[r.id] = r.enabled ? hit : null;
        if (r.enabled && hit) {
          const p = BTI.BY_ID[r.p], src = r.lo != null || r.hi != null ? "custom rule threshold" : (a.refInfo && a.refInfo[r.p] ? a.refInfo[r.p].source : "reference interval");
          found.push({ id: r.id, label: r.label, value: v, unit: p.u, param: p.f, detail: `${p.f} ${BTI.fmt(v)} ${p.u} vs ${r.dir === "low" ? "lower" : "upper"} limit ${BTI.fmt(r.dir === "low" ? lo : hi)}`, concept: r.concept, basis: src });
        }
      });
      const cyto = ["anaemia", "neutropenia", "thrombocytopenia"].map(i => state[i] || (i === "neutropenia" && state.leucopenia && state.neutropenia == null)).filter(Boolean).length;
      const known = ["anaemia", "thrombocytopenia"].every(i => state[i] !== null && state[i] !== undefined) && (state.neutropenia != null || state.leucopenia != null);
      COMPOSITE.forEach(r => {
        const on = (cfg()[r.id] || {}).enabled !== false; if (!on || !known) return;
        if (r.id === "pancytopenia" && cyto === 3) found.push({ id: r.id, label: r.label, detail: "Low Hb, low neutrophils/WBC and low platelets together", concept: r.concept, basis: "composite of reference-interval flags" });
        if (r.id === "bicytopenia" && cyto === 2) found.push({ id: r.id, label: r.label, detail: "Two of the three lineages are below their intervals", concept: r.concept, basis: "composite of reference-interval flags" });
      });
      /* red-cell pattern sentence */
      const is = id => found.some(f => f.id === id), parts = [];
      const size = is("microcytosis") ? "Microcytic" : is("macrocytosis") ? "Macrocytic" : (a.v.mcv != null && a.flag.mcv === "normal" ? "Normocytic" : null);
      const colour = is("hypochromia") || is("lowMchc") ? "hypochromic" : (a.v.mch != null && a.flag.mch === "normal" ? "normochromic" : null);
      const hasRbcPattern = size || colour;
      let description = "";
      if (hasRbcPattern) {
        description = [size, colour].filter(Boolean).join(", ") + " red-cell indices" + (is("rdwHigh") ? " with increased RDW" : "") + (is("anaemia") ? ", with haemoglobin below the reference interval" : "") + ".";
        description = description.replace(/^([a-z])/, c => c.toUpperCase());
      }
      const other = found.filter(f => !["microcytosis", "macrocytosis", "hypochromia", "lowMchc", "rdwHigh", "anaemia"].includes(f.id)).map(f => f.label);
      const wbcPlt = other.length ? " Other findings: " + other.join("; ") + "." : "";
      description = (description + wbcPlt).trim() || "No automated pattern was triggered by the entered values (or the required values/intervals were not available).";
      const concepts = new Set(found.map(f => f.concept).filter(Boolean));
      return { findings: found, description: description + " This is a pattern description, not a diagnosis.", concepts: Array.from(concepts), state };
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
