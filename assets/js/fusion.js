/* Evidence-aware fusion of the separate engines (never a diagnosis).
   Principle: agreement between engines is NOT proof. Engines that read the same numbers are grouped into one evidence line,
   so four numeric rules agreeing count as one line, not four. Contradictions and missing information are shown, not hidden.
   Research use only; not clinically validated. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* engine -> evidence line and a plain statement of what kind of evidence it is (a description, not a measured weight) */
  BTI.FUSION_LINES = {
    formula: { line: "numbers", kind: "Deterministic calculation from the entered numbers; arithmetic is software-tested, the thresholds are screening heuristics." },
    rules: { line: "numbers", kind: "Transparent rule on the entered numbers; not clinically validated." },
    table: { line: "numbers", kind: "Your own imported rule table; only as good as its author." },
    pattern: { line: "numbers", kind: "Weighted pattern score on the entered numbers; not clinically validated." },
    manual: { line: "film-human", kind: "A person's own blood-film observation; depends on the observer and the film." },
    aimorph: { line: "film-ai", kind: "General AI vision suggestion on an image; unvalidated, counts only after a human confirms it." },
    ml: { line: "ml-numbers", kind: "Statistical model on the numbers; only as good as its training data, which may be small or synthetic." },
    ai: { line: "ai-text", kind: "Language-model text; can sound sure and be wrong; unvalidated." }
  };
  const UNVALIDATED = new Set(["ai", "aimorph", "ml"]);

  /* what a concept usually needs before it can be judged (short ids from BTI.PARAMS) */
  BTI.FUSION_NEEDS = {
    iron_deficiency: ["ferr", "iron", "tibc"], thalassaemia_trait: ["rbc", "mcv", "rdw"], megaloblastic: ["b12", "fol"],
    haemolysis: ["retp", "ldh", "bili"], infection_inflammation: ["crp"], anaemia: ["hb", "mcv"], neutropenia: ["neu"], thrombocytopenia: ["plt"],
    pancytopenia: ["hb", "neu", "plt"], eosinophilia: ["eos"], polychromasia: ["retp"]
  };
  /* concept -> teaching-card id (BTI.KB) where one exists */
  const KB_ALIAS = { microcytosis: "microcytosis", macrocytosis: "macrocytosis", iron_deficiency: "microcytosis", thalassaemia_trait: "microcytosis", megaloblastic: "macrocytosis", haemolysis: "haemolysis", erythrocytosis: "polycythaemia", anaemia: "normocytic" };

  BTI.fuse = function (E, data) {
    const labels = BTI.CONCEPT_LABEL || {}, order = Object.keys(labels), engines = Object.keys(BTI.FUSION_LINES);
    const have = data ? BTI.toShort(data) : {}, concepts = new Set();
    engines.forEach(k => E[k] && E[k].set && E[k].set.forEach(c => concepts.add(c)));
    const notRun = engines.filter(k => !(E[k] && E[k].ran)).map(k => ({ engine: k, why: (E[k] && E[k].note) || "no output" }));
    const items = Array.from(concepts).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(c => {
      const who = engines.filter(k => E[k] && E[k].set.has(c));
      const lines = Array.from(new Set(who.map(k => BTI.FUSION_LINES[k].line)));
      const denied = !!(E.denied && E.denied.has(c)), conflict = denied && who.some(k => k !== "manual");
      const onlyUnvalidated = who.length > 0 && who.every(k => UNVALIDATED.has(k));
      const missing = (BTI.FUSION_NEEDS[c] || []).filter(id => have[id] == null).map(id => (BTI.BY_ID[id] || { n: id }).n);
      let status, tone;
      if (conflict) { status = "Contested: a human observation argues against it. Needs human review."; tone = "crit"; }
      else if (lines.length >= 2) { status = `Raised by ${lines.length} independent evidence lines. Agreement is not proof: the lines can share assumptions or data.`; tone = "info"; }
      else if (onlyUnvalidated) { status = "Raised only by an unvalidated source. Treat as a question, not a finding."; tone = "warn"; }
      else if (lines[0] === "numbers") { status = "Raised from the numbers alone. Several numeric engines agreeing still counts as one line."; tone = "mild"; }
      else { status = "Single evidence line."; tone = "mild"; }
      const kb = (BTI.KB || []).find(k => k.id === (KB_ALIAS[c] || c)) || null;
      return { concept: c, label: labels[c] || c, engines: who, lines, nLines: lines.length, status, tone, conflict, denied, onlyUnvalidated,
        evidence: Object.fromEntries(who.map(k => [k, E[k].ev[c] || ""])),
        missing, clues: kb ? kb.clues : [], next: kb ? kb.next : [], reviewRequired: conflict || onlyUnvalidated || missing.length > 0 || lines.length < 2 };
    });
    const unresolved = [];
    items.forEach(i => { if (i.conflict) unresolved.push(`${i.label}: engines raise it but a human observation says it is absent.`); if (i.missing.length) unresolved.push(`${i.label}: not testable without ${i.missing.join(", ")}.`); });
    E.denied && E.denied.forEach(c => { if (!concepts.has(c)) return; });
    return { items, notRun, unresolved, count: items.length, reviewRequired: items.filter(i => i.reviewRequired).length,
      note: "This is a structured summary of what separate engines raised. It is not a diagnosis and has not been evaluated against clinical outcomes." };
  };

  /* what would have to change for each flagged value to sit inside its interval (a transparency aid, not advice) */
  BTI.counterfactual = function (d) {
    const a = BTI.analyse(d), out = [];
    BTI.PARAMS.forEach(p => {
      const f = a.flag[p.id], r = a.rng[p.id], v = a.v[p.id]; if (!r || v == null || (f !== "low" && f !== "high")) return;
      const target = f === "low" ? r[0] : r[1], delta = target - v;
      out.push({ id: p.id, name: p.n, unit: p.u, value: v, flag: f, interval: r, to_reach_interval: delta, percent: v ? delta / Math.abs(v) * 100 : null });
    });
    return out;
  };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
