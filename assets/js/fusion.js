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

  /* Competing explanations and what would help tell them apart. Teaching heuristics, NOT validated decision rules: every row is listed in the
     evidence register as unreviewed. `tests` are parameter ids that the app can hold; `other` are tests the app does not take as input.
     `lean` says, in plain words, which way a result leans; it is a prompt for a clinician, never a diagnosis. */
  BTI.FUSION_DISCRIMINATORS = [
    { id: "DIS-01", a: "iron_deficiency", b: "thalassaemia_trait", tests: ["ferr", "tibc", "rbc", "rdw"], other: ["haemoglobin A2 quantification (HPLC or electrophoresis)"],
      lean: "A low ferritin leans towards iron deficiency; a normal ferritin with a high red cell count and a normal or low RDW leans towards thalassaemia trait. Iron deficiency can coexist with thalassaemia trait." },
    { id: "DIS-02", a: "iron_deficiency", b: "infection_inflammation", tests: ["ferr", "crp", "tibc", "iron"], other: ["soluble transferrin receptor, where available"],
      lean: "Ferritin rises with inflammation, so a normal ferritin with a raised CRP does not exclude iron deficiency; a low ferritin supports it despite inflammation. Low iron with low binding capacity leans towards inflammation." },
    { id: "DIS-03", a: "megaloblastic", b: "haemolysis", tests: ["b12", "fol", "retp", "ldh", "bili"], other: ["blood film for oval macrocytes and hypersegmented neutrophils", "haptoglobin", "direct antiglobulin test"],
      lean: "Low B12 or folate leans towards megaloblastic change; a high reticulocyte count with raised LDH and bilirubin leans towards haemolysis. Both can raise MCV." },
    { id: "DIS-04", a: "haemolysis", b: "infection_inflammation", tests: ["ldh", "bili", "retp", "crp"], other: ["haptoglobin", "blood film"],
      lean: "A raised reticulocyte count with raised LDH and indirect bilirubin leans towards haemolysis; a raised CRP alone does not separate them." },
    { id: "DIS-05", a: "anaemia", b: "pancytopenia", tests: ["neu", "plt", "retp"], other: ["blood film", "bone marrow assessment where indicated"],
      lean: "Anaemia with low neutrophils and low platelets is a different question from anaemia alone and needs specialist review; reticulocytes help separate poor production from loss or destruction." }
  ];
  /* For each competing pair where at least one side was raised: which of its tests are already entered, which are missing, and what else the app cannot take. */
  BTI.discriminate = function (F, data) {
    const have = data ? BTI.toShort(data) : {}, raised = new Set((F && F.items || []).map(i => i.concept)), labels = BTI.CONCEPT_LABEL || {};
    return BTI.FUSION_DISCRIMINATORS.filter(d => raised.has(d.a) || raised.has(d.b)).map(d => {
      const tests = d.tests.map(id => ({ id, name: (BTI.BY_ID[id] || { n: id }).n, value: have[id] == null ? null : have[id], entered: have[id] != null }));
      const bothRaised = raised.has(d.a) && raised.has(d.b), missing = tests.filter(t => !t.entered);
      return { id: d.id, a: d.a, b: d.b, labelA: labels[d.a] || d.a, labelB: labels[d.b] || d.b, bothRaised, tests, missing: missing.map(t => t.name), other: d.other.slice(), lean: d.lean };
    }).sort((x, y) => (y.bothRaised - x.bothRaised) || (y.missing.length - x.missing.length) || x.id.localeCompare(y.id));
  };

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

  /* One chain per finding for the evidence map: observed finding, what supports it, competing explanations, what is missing, human review.
     Built only from what fuse() and discriminate() already return; it adds no new claim. */
  BTI.evidenceGraph = function (F, disc) {
    disc = disc || [];
    return (F && F.items || []).map(i => {
      const competing = [];
      disc.forEach(d => { if (d.a === i.concept && d.labelB) competing.push({ label: d.labelB, both: d.bothRaised, missing: d.missing.slice(), other: d.other.slice() }); else if (d.b === i.concept && d.labelA) competing.push({ label: d.labelA, both: d.bothRaised, missing: d.missing.slice(), other: d.other.slice() }); });
      const missing = Array.from(new Set(i.missing.concat(...competing.map(c => c.missing))));
      return { concept: i.concept, label: i.label, status: i.status, tone: i.tone, lines: i.lines.slice(), support: i.engines.map(k => ({ engine: k, line: BTI.FUSION_LINES[k].line, text: i.evidence[k] || "" })), competing, missing, review: i.reviewRequired, conflict: i.conflict };
    });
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
