/* Engine comparison matrix (formula · rules · supplied table · pattern · AI · ML · manual morphology · AI morphology)
   + historical comparison page (trends, % change, delta checks, morphology & AI changes, chronological report).
   Engines are never merged: each keeps its own column, and disagreements are flagged for human review. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI, $ = (s, r) => (r || document).querySelector(s);

  const CL = { anaemia: "Anaemia", microcytosis: "Microcytosis", macrocytosis: "Macrocytosis", hypochromia: "Hypochromia", anisocytosis: "Anisocytosis", erythrocytosis: "Raised Hb / erythrocytosis", neutrophilia: "Neutrophilia", neutropenia: "Neutropenia", lymphocytosis: "Lymphocytosis", lymphopenia: "Lymphopenia", eosinophilia: "Eosinophilia", leucopenia: "Low white-cell count", leucocytosis: "Raised white-cell count", thrombocytosis: "Thrombocytosis", thrombocytopenia: "Thrombocytopenia", pancytopenia: "Pancytopenia", bicytopenia: "Bicytopenia", iron_deficiency: "Iron deficiency pattern", thalassaemia_trait: "Thalassaemia-trait pattern", megaloblastic: "Megaloblastic / B12-folate pattern", haemolysis: "Haemolysis pattern", infection_inflammation: "Infection / inflammation", target_cells: "Target cells", schistocytes: "Schistocytes / fragmentation", spherocytes: "Spherocytes", sickle: "Sickle cells", nrbc: "Nucleated red cells", blasts: "Blast-like cells", toxic_changes: "Toxic changes", left_shift: "Left shift / immature granulocytes", reactive_lymphocytes: "Reactive / atypical lymphocytes", polychromasia: "Polychromasia", rouleaux: "Rouleaux", platelet_clumps: "Platelet clumping", malaria: "Malaria / parasites" };
  BTI.CONCEPT_LABEL = CL;
  const SUP_MAP = [[/iron deficiency/i, ["iron_deficiency", "anaemia"]], [/b12|folate/i, ["megaloblastic", "macrocytosis"]], [/microcytic anaemia/i, ["microcytosis", "anaemia"]], [/macrocytic anaemia/i, ["macrocytosis", "anaemia"]], [/chronic disease|nutritional anaemia/i, ["anaemia"]], [/infection|inflammat/i, ["infection_inflammation"]], [/eosinophilia/i, ["eosinophilia"]], [/thrombocytopenia/i, ["thrombocytopenia"]], [/thrombocytosis/i, ["thrombocytosis"]], [/leuk(a)?emia/i, ["blasts"]], [/myeloma/i, ["rouleaux"]], [/haemoly/i, ["haemolysis"]], [/aplastic/i, ["pancytopenia"]], [/neutropenia/i, ["neutropenia"]], [/neutrophilia/i, ["neutrophilia"]], [/lymphocytosis/i, ["lymphocytosis"]], [/raised haemoglobin/i, ["erythrocytosis"]], [/red-cell variation/i, ["anisocytosis", "haemolysis"]], [/liver-related macrocytic/i, ["macrocytosis"]], [/hypochromic film/i, ["microcytosis", "hypochromia"]], [/fragmentation/i, ["schistocytes"]], [/blasts reported/i, ["blasts"]], [/malaria/i, ["malaria"]]];
  const PAT_MAP = { iron: ["iron_deficiency"], thal: ["thalassaemia_trait"], b12: ["megaloblastic"], acd: ["anaemia"], haem: ["haemolysis"], inf: ["infection_inflammation"], neutropenia: ["neutropenia"], lymph: ["lymphocytosis"], eos: ["eosinophilia"], tcp: ["thrombocytopenia"], tcs: ["thrombocytosis"], ery: ["erythrocytosis"], pancyt: ["pancytopenia"], mal: ["malaria"], blast: ["blasts"] };
  const ML_MAP = [[/iron/i, "iron_deficiency"], [/thal/i, "thalassaemia_trait"], [/b12|megalo|folate|macrocyt/i, "megaloblastic"], [/haem|hemoly/i, "haemolysis"], [/infect|inflam/i, "infection_inflammation"], [/anaem|anemia/i, "anaemia"], [/leuk|blast/i, "blasts"]];

  /* collect each engine's raised concepts: { concepts:Set, evidence:{concept:text}, ran:boolean, note } */
  BTI.engines = function (last) {
    const full = last.full, a = full.insight, E = {}, mk = (ran, note) => ({ ran, note: note || "", set: new Set(), ev: {} }), add = (e, c, t) => { if (!CL[c]) return; e.set.add(c); e.ev[c] = (e.ev[c] ? e.ev[c] + "; " : "") + t; };
    /* 1 formula engine: concepts implied by calculated indices only */
    const F = mk(BTI.integrations.on("formulas"), BTI.integrations.on("formulas") ? "" : "switched off"), v = (a.formulas && a.formulas.values) || {}, rg = a.rng;
    if (F.ran) {
      const lowM = a.v.mcv != null && a.flag.mcv === "low", hiM = a.v.mcv != null && a.flag.mcv === "high";
      if (v.mcvC != null && rg.mcv) { if (v.mcvC < rg.mcv[0]) add(F, "microcytosis", `calculated MCV ${fmt(v.mcvC)} fL below interval`); if (v.mcvC > rg.mcv[1]) add(F, "macrocytosis", `calculated MCV ${fmt(v.mcvC)} fL above interval`); }
      if (v.mchcC != null && rg.mchc && v.mchcC < rg.mchc[0]) add(F, "hypochromia", `calculated MCHC ${fmt(v.mchcC)} below interval`);
      if (v.mentzer != null && (lowM || (v.mcvC != null && rg.mcv && v.mcvC < rg.mcv[0]))) add(F, v.mentzer < 13 ? "thalassaemia_trait" : "iron_deficiency", `Mentzer index ${fmt(v.mentzer)} (${v.mentzer < 13 ? "<13" : ">13"}; screening heuristic)`);
      if (v.tsat != null && v.tsat < 16) add(F, "iron_deficiency", `transferrin saturation ${fmt(v.tsat)}%`);
      if (v.nlr != null && v.nlr > 5) add(F, "infection_inflammation", `neutrophil:lymphocyte ratio ${fmt(v.nlr)}`);
      if (v.anc != null && rg.neu && v.anc < rg.neu[0]) add(F, "neutropenia", `calculated ANC ${fmt(v.anc)}`); if (v.anc != null && rg.neu && v.anc > rg.neu[1]) add(F, "neutrophilia", `calculated ANC ${fmt(v.anc)}`);
      if (v.aec != null && rg.eos && v.aec > rg.eos[1]) add(F, "eosinophilia", `calculated AEC ${fmt(v.aec)}`);
      if (v.alc != null && rg.lym && v.alc < rg.lym[0]) add(F, "lymphopenia", `calculated ALC ${fmt(v.alc)}`); if (v.alc != null && rg.lym && v.alc > rg.lym[1]) add(F, "lymphocytosis", `calculated ALC ${fmt(v.alc)}`);
      if (v.retaC != null && v.retaC > 100) add(F, "polychromasia", `reticulocytes ${fmt(v.retaC)} ×10⁹/L (marrow response)`);
      if (!F.set.size && !Object.keys(v).length) F.ran = false, F.note = "no calculable indices";
    }
    E.formula = F;
    /* 2 automated interpretation (rule engine) */
    const R = mk(!!full.interp); if (full.interp) full.interp.findings.forEach(f => add(R, f.concept, f.detail)); E.rules = R;
    /* 3 supplied rule table */
    const T = mk(true); full.supplied.forEach(r => SUP_MAP.forEach(([rx, cs]) => { if (rx.test(r.condition)) cs.forEach(c => add(T, c, r.condition + " [" + r.severity + "]")); })); E.table = T;
    /* 4 weighted pattern engine */
    const P = mk(true); a.patterns.forEach(p => (PAT_MAP[p.id] || []).forEach(c => add(P, c, `${p.title} (${p.level})`))); E.pattern = P;
    /* 5 AI */
    const A = mk(!!(last.ai && last.ai.concepts), !BTI.integrations.on("ai") ? "switched off" : last.ai ? "" : "not run"); if (last.ai && last.ai.concepts) last.ai.concepts.forEach(c => add(A, c, "named in the AI's considerations")); E.ai = A;
    /* 6 ML */
    const M = mk(!!full.ml, !BTI.integrations.on("ml") ? "switched off" : full.ml ? "" : "no model / not used"); if (full.ml) full.ml.top.forEach(p => ML_MAP.forEach(([rx, c]) => { if (rx.test(p.label) && p.score >= 0.3) add(M, c, `${p.label} ${Math.round(p.score * 100)}%`); })); E.ml = M;
    /* 7 manual morphology (own observations) + explicit negatives */
    const rec = last.morph, H = mk(!!rec, rec ? "" : "no record"); const denied = new Set();
    if (rec) Object.keys(rec).forEach(id => { const m = BTI.MORPH_BY_ID[id], r = rec[id]; if (!m || !m.concept) return; if (r.status === "present") add(H, m.concept, m.label + (r.grade ? " (" + r.grade + ")" : "")); else if (r.status === "absent") denied.add(m.concept); });
    E.manual = H; E.denied = denied;
    /* 8 AI morphology (verified vs unverified are kept apart) */
    const AM = mk(false, !BTI.integrations.on("aiMorph") ? "switched off" : "no analysis"); const am = BTI.getAIMorphConcepts ? BTI.getAIMorphConcepts() : null;
    if (am && BTI.integrations.on("aiMorph") && (am.verified.size || am.unverified.size)) { AM.ran = true; AM.note = ""; am.verified.forEach(c => add(AM, c, "AI detection confirmed by a human")); am.unverified.forEach(c => { if (!AM.set.has(c)) add(AM, c, "AI detection — NOT yet human-verified"); AM.unv = AM.unv || new Set(); AM.unv.add(c); }); }
    E.aimorph = AM; return E;
  };
  const COLS = [["formula", "Formula engine", "calculated indices"], ["rules", "Rule engine", "automated interpretation"], ["table", "Supplied rule table", "your Excel/SOP rules"], ["pattern", "Pattern engine", "weighted evidence"], ["ai", "AI", "separate engine"], ["ml", "ML", "experimental"], ["manual", "Manual morphology", "human"], ["aimorph", "AI morphology", "unvalidated"]];

  BTI.comparisonHTML = function (last) {
    const E = BTI.engines(last), concepts = new Set(); COLS.forEach(([k]) => E[k].set.forEach(c => concepts.add(c))); E.denied.forEach(c => { if (COLS.some(([k]) => k !== "manual" && E[k].set.has(c))) concepts.add(c); });
    const order = Object.keys(CL), list = Array.from(concepts).sort((x, y) => order.indexOf(x) - order.indexOf(y));
    if (!list.length) return `<div class="card">No engine raised a pattern concept for these inputs, so there is nothing to compare. Engines: ${COLS.map(([k, n]) => `${n} — ${E[k].ran ? "ran" : esc(E[k].note || "no output")}`).join(" · ")}.</div>`;
    const rows = list.map(c => {
      const who = COLS.filter(([k]) => E[k].set.has(c)).map(([k, n]) => n), ran = COLS.filter(([k]) => E[k].ran).length, conflict = E.denied.has(c) && who.some(n => n !== "Manual morphology");
      const status = conflict ? `<span class="tag s-crit">Conflict — human review</span>` : who.length === 1 ? `<span class="tag s-mild">Single engine</span>` : who.length >= 2 && who.length < ran ? `<span class="tag s-mild">Partial agreement</span>` : `<span class="tag s-normal">All running engines agree</span>`;
      const cells = COLS.map(([k]) => { const e = E[k]; if (!e.ran) return `<td class="cmp-na" title="${esc(e.note || "not run")}">n/a</td>`; const on = e.set.has(c), unv = e.unv && e.unv.has(c); return on ? `<td class="cmp-on" title="${esc(e.ev[c] || "")}"><b>●</b> raised${unv ? "<small> (unverified)</small>" : ""}</td>` : (k === "manual" && E.denied.has(c) ? `<td class="cmp-neg" title="Recorded as not identified">✕ not identified</td>` : `<td class="cmp-off" title="Not raised by this engine">–</td>`); }).join("");
      return `<tr class="${conflict ? "cmp-conf" : ""}"><td><b>${esc(CL[c])}</b></td>${cells}<td>${status}</td></tr>`;
    }).join("");
    return `<div class="card" style="overflow:auto"><table class="cmp-table"><thead><tr><th>Concept</th>${COLS.map(([k, n, s]) => `<th>${n}<div class="mini">${s}</div></th>`).join("")}<th>Agreement</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="mini" style="margin:8px 0 0">Each engine keeps its own column and is never merged with the others. “n/a” means the engine produced no output (off, not run, or no data). “–” means it ran and did not raise the concept. Hover a mark for that engine's evidence. When engines conflict the row is highlighted for human review — no automatic winner is chosen. Run the AI from the AI interpretation page to fill its column.</p></div>`;
  };

  /* ===================== historical comparison ===================== */
  const S = { pid: null, pick: {}, chart: ["hb", "wbc", "plt", "mcv"] };
  const dlabel = r => r.sampleDate || new Date(r.ts).toLocaleDateString("en-GB");
  function rangeFor(rec, p) { const raw = BTI.normaliseInput(rec.data); BTI.syncCtx(raw); return BTI.getRange(p, raw.gender, raw.age, BTI.settings.ranges); }
  const dist = (v, rg) => !rg ? null : v < rg[0] ? rg[0] - v : v > rg[1] ? v - rg[1] : 0;
  function trendWord(vals, rgs) {
    const n = vals.length; if (n < 2) return { t: "—", k: "mute" }; const a = vals[n - 2], b = vals[n - 1], ra = rgs[n - 2], rb = rgs[n - 1], da = dist(a, ra), db = dist(b, rb);
    if (da == null || db == null) return { t: b > a ? "↑ rising" : b < a ? "↓ falling" : "unchanged", k: "mute" };
    if (da === 0 && db === 0) return { t: "stable within interval", k: "ok" }; if (db < da) return { t: "improving (toward interval)", k: "ok" }; if (db > da) return { t: "worsening (away from interval)", k: "crit" }; return { t: "unchanged", k: "mute" };
  }
  function chartSVG(p, recs, rgs, vals) {
    const W = 340, H = 150, m = { l: 38, r: 10, t: 12, b: 26 }, pts = vals.map((v, i) => v == null ? null : { v, i }).filter(Boolean); if (!pts.length) return "";
    const all = pts.map(x => x.v).concat(rgs.flatMap(r => r ? r : [])), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.12 || 1, y0 = lo - pad, y1 = hi + pad, n = recs.length;
    const X = i => m.l + (n === 1 ? (W - m.l - m.r) / 2 : i / (n - 1) * (W - m.l - m.r)), Y = v => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
    const band = rgs.map((r, i) => r ? [X(i), Y(r[1]), Y(r[0])] : null); const up = band.filter(Boolean);
    const bandPath = up.length > 1 ? `<polygon points="${up.map(b => b[0] + "," + b[1]).join(" ")} ${up.slice().reverse().map(b => b[0] + "," + b[2]).join(" ")}" fill="var(--ok)" opacity=".14"/>` : up.length === 1 ? `<rect x="${m.l}" y="${up[0][1]}" width="${W - m.l - m.r}" height="${up[0][2] - up[0][1]}" fill="var(--ok)" opacity=".14"/>` : "";
    const line = pts.length > 1 ? `<polyline points="${pts.map(q => X(q.i) + "," + Y(q.v)).join(" ")}" fill="none" stroke="var(--brand)" stroke-width="2"/>` : "";
    const dots = pts.map(q => { const out = rgs[q.i] && (q.v < rgs[q.i][0] || q.v > rgs[q.i][1]); return `<circle cx="${X(q.i)}" cy="${Y(q.v)}" r="4" fill="${out ? "var(--warn)" : "var(--brand)"}" stroke="var(--card)" stroke-width="1.5"><title>${esc(dlabel(recs[q.i]))}: ${fmt(q.v)} ${esc(p.u)}${out ? " (outside interval)" : ""}</title></circle><text x="${X(q.i)}" y="${Y(q.v) - 8}" text-anchor="middle" font-size="9" fill="var(--ink)">${fmt(q.v)}</text>`; }).join("");
    const xl = recs.map((r, i) => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="var(--muted)">${esc(dlabel(r).slice(0, 10))}</text>`).join("");
    const yl = [y0 + pad, (y0 + y1) / 2, y1 - pad].map(v => `<text x="${m.l - 4}" y="${Y(v) + 3}" text-anchor="end" font-size="9" fill="var(--muted)">${fmt(v)}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(p.f)} over time, green band is the reference interval">${bandPath}<line x1="${m.l}" y1="${H - m.b}" x2="${W - m.r}" y2="${H - m.b}" stroke="var(--line)"/>${line}${dots}${xl}${yl}</svg>`;
  }
  BTI.historyHTML = function (pid, picked) {
    const all = BTI.db.byPatient(pid), recs = picked ? all.filter(r => picked[r.id] !== false) : all;
    if (recs.length < 1) return `<p class="mini">No records.</p>`;
    const ps = BTI.PARAMS.filter(p => recs.some(r => BTI.valid(r.data[p.key])));
    const labs = new Set(recs.map(r => r.data.laboratory || "—")), srcs = new Set(recs.map(r => (r.summary.sources || []).join("|")));
    const rows = ps.map(p => {
      const vals = recs.map(r => BTI.valid(r.data[p.key]) ? r.data[p.key] : null), rgs = recs.map(r => rangeFor(r, p)), present = vals.map((v, i) => v == null ? null : { v, i }).filter(Boolean);
      const first = present[0], last = present[present.length - 1], pc = present.length > 1 && first.v !== 0 ? (last.v - first.v) / Math.abs(first.v) * 100 : null, pv = present.length > 1 ? present[present.length - 2] : null, pcPrev = pv && pv.v !== 0 ? (last.v - pv.v) / Math.abs(pv.v) * 100 : null;
      const tw = trendWord(present.map(x => x.v), present.map(x => rgs[x.i])), lim = (BTI.settings.config.deltaPct || {})[p.id];
      return `<tr><td><b>${esc(p.f)}</b> <span class="mini">${esc(p.u)}</span></td>${vals.map((v, i) => { if (v == null) return `<td class="mini">—</td>`; const st = BTI.statusOf(p, v, rgs[i]); return `<td>${fmt(v)} <span class="tag s-${st.k}" title="${esc(st.t)}">${st.k === "normal" ? "ok" : st.k === "na" ? "n/a" : st.dir === "low" ? "L" : "H"}</span></td>`; }).join("")}<td>${pc == null ? "" : (pc > 0 ? "+" : "") + pc.toFixed(0) + "%"}</td><td>${pcPrev == null ? "" : `<span ${lim != null && Math.abs(pcPrev) >= lim ? 'style="color:var(--warn);font-weight:600" title="Exceeds delta-check limit"' : ""}>${(pcPrev > 0 ? "+" : "") + pcPrev.toFixed(0)}%</span>`}</td><td><span class="pill ${tw.k}">${esc(tw.t)}</span></td></tr>`;
    }).join("");
    const charts = S.chart.map(id => BTI.BY_ID[id]).filter(p => p && ps.includes(p)).map(p => `<div class="chart-card"><b>${esc(p.f)}</b> <span class="mini">${esc(p.u)}</span>${chartSVG(p, recs, recs.map(r => rangeFor(r, p)), recs.map(r => BTI.valid(r.data[p.key]) ? r.data[p.key] : null))}</div>`).join("");
    const abn = recs.map(r => { const f = r.summary.flagged.map(x => (BTI.BY_ID[x.id] || { n: x.id }).n + " " + x.flag); return `<tr><td>${esc(dlabel(r))}</td><td class="mini">${f.length ? esc(f.join(", ")) : "none"}</td></tr>`; }).join("");
    /* morphology + AI changes */
    const mset = r => new Set(r.morph ? Object.keys(r.morph).filter(k => r.morph[k].status === "present") : []);
    const morphRows = recs.map((r, i) => { const s = mset(r), pr = i ? mset(recs[i - 1]) : null; const added = pr ? [...s].filter(x => !pr.has(x)) : [...s], gone = pr ? [...pr].filter(x => !s.has(x)) : []; const nm = id => (BTI.MORPH_BY_ID[id] || { label: id }).label; return `<tr><td>${esc(dlabel(r))}</td><td class="mini">${r.morph ? esc([...s].map(nm).join(", ") || "none present") : "no morphology record"}${pr && added.length ? `<div>new: ${esc(added.map(nm).join(", "))}</div>` : ""}${gone.length ? `<div>no longer recorded: ${esc(gone.map(nm).join(", "))}</div>` : ""}</td></tr>`; }).join("");
    const aiRows = recs.map(r => `<tr><td>${esc(dlabel(r))}</td><td class="mini">${r.ai && r.ai.concepts ? esc(r.ai.concepts.map(c => CL[c] || c).join(", ") || "none") : "AI not run for this result"}</td></tr>`).join("");
    const deltas = recs.slice(1).map((r, i) => BTI.db.delta(r.data, recs[i]).filter(x => x.flagged).map(x => `${esc(dlabel(recs[i]))} → ${esc(dlabel(r))}: ${esc(BTI.BY_ID[x.id].n)} ${fmt(x.prev)} → ${fmt(x.cur)} (${x.pct > 0 ? "+" : ""}${x.pct.toFixed(0)}%, limit ±${x.limit}%)`)).flat();
    return `<div class="card"><h3 class="card-title">Results over time</h3><div style="overflow:auto"><table><thead><tr><th>Parameter</th>${recs.map(r => `<th>${esc(dlabel(r))}<div class="mini">${esc(r.data.laboratory || "")}</div></th>`).join("")}<th>Δ first→last</th><th>Δ vs previous</th><th>Trend</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="mini" style="margin:8px 0 0">All values are held in the standard unit, so reports entered in different units compare directly. Status (L/H/ok) is judged against the reference interval that applied to <i>that</i> result (its own age profile and source). Trend words describe movement relative to the interval, not clinical improvement.${labs.size > 1 ? ` <b>Results come from different laboratories (${esc([...labs].join(", "))}) — analyser and interval differences may explain part of any change.</b>` : ""}${srcs.size > 1 ? " <b>Different reference sources were used between results.</b>" : ""}</p></div>
      ${deltas.length ? `<div class="alert warn"><b>Delta checks exceeded</b><ul style="margin:4px 0 0;padding-left:18px">${deltas.map(x => `<li>${x}</li>`).join("")}</ul></div>` : ""}
      <div class="card"><div class="card-head"><h3 class="card-title">Trends</h3><div class="chips">${ps.map(p => `<span class="chip ${S.chart.includes(p.id) ? "on" : ""}" data-chart="${p.id}">${esc(p.n)}</span>`).join("")}</div></div><div class="chart-grid">${charts || `<p class="mini">Select parameters above.</p>`}</div></div>
      <div class="grid g2"><div class="card"><h3 class="card-title">Abnormality tracking</h3><table class="plain">${abn}</table></div><div class="card"><h3 class="card-title">Manual morphology over time</h3><table class="plain">${morphRows}</table></div></div>
      <div class="card"><h3 class="card-title">AI interpretation over time <span class="mini">concepts the AI raised when it was run — a separate engine</span></h3><table class="plain">${aiRows}</table></div>`;
  };

  function page(el) {
    const pats = BTI.db.patients().filter(p => p.id && p.records >= 1), cur = BTI.current && BTI.current();
    if (BTI.compareTarget) { S.pid = BTI.compareTarget; BTI.compareTarget = null; S.pick = {}; }
    if (!S.pid) S.pid = (cur && cur.data.patient_id) || (pats[0] && pats[0].id) || null;
    if (!BTI.integrations.on("history")) return;
    const all = S.pid ? BTI.db.byPatient(S.pid) : [];
    el.innerHTML = `<div class="page-head"><div><h2>Comparison</h2><p class="sub">Compare a patient's results over time: values, % change, delta checks, trends, morphology and AI interpretation changes.</p></div><div class="row noprint"><button class="btn sm primary" id="cmpPrint">Print chronological report</button></div></div>
      <div class="card"><div class="row"><label class="mini">Patient&nbsp;<select id="cmpPat">${pats.length ? pats.map(p => `<option value="${esc(p.id)}" ${p.id === S.pid ? "selected" : ""}>${esc(p.id)} ${esc(p.name)} (${p.records})</option>`).join("") : `<option value="">no patients with IDs yet</option>`}</select></label></div>
      ${all.length ? `<div class="chips" style="margin-top:8px">${all.map(r => `<span class="chip ${S.pick[r.id] === false ? "" : "on"}" data-cpick="${r.id}">${esc(dlabel(r))}</span>`).join("")}</div>` : ""}</div>
      <div id="cmpBody">${all.length ? BTI.historyHTML(S.pid, S.pick) : `<div class="card empty"><h3>Nothing to compare yet</h3><p>Records are saved when you run analyses or import reports. Use the same Patient ID to link results over time.</p></div>`}</div>`;
    if (!el._w) {
      el._w = true;
      el.addEventListener("change", e => { if (e.target.id === "cmpPat") { S.pid = e.target.value; S.pick = {}; page(el); } });
      el.addEventListener("click", e => {
        const c = e.target.closest("[data-cpick],[data-chart],#cmpPrint"); if (!c) return;
        if (c.dataset.cpick) { S.pick[c.dataset.cpick] = S.pick[c.dataset.cpick] === false; page(el); }
        else if (c.dataset.chart) { const i = S.chart.indexOf(c.dataset.chart); if (i >= 0) S.chart.splice(i, 1); else S.chart.push(c.dataset.chart); page(el); }
        else if (c.id === "cmpPrint") window.print();
      });
    }
  }
  BTI.registerPage("compare", "Comparison", page, { gate: "history" });
})(typeof window !== "undefined" ? window : globalThis);
