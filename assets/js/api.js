/* Public API: one call that runs everything (supplied rules + pattern engine + formulas + automated interpretation).
   Use it from other apps via window.BTI.runFull(...), via postMessage when embedded in an iframe,
   or server-side in Node (see middleware/server.js). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* Accepts the original data shape: { gender, age, wbc, rbc, hb, ..., clinical_details } plus optional
     age_value/age_unit, sample_date, laboratory, pregnant, trimester, profile_override, … */
  BTI.normaliseInput = function (raw) {
    const d = { patient_name: raw.patient_name || "", patient_id: raw.patient_id || "", gender: raw.gender || raw.sex || "", clinical_details: raw.clinical_details || raw.morphology || "" };
    const unit = ["days", "months", "years"].includes(raw.age_unit) ? raw.age_unit : "years";
    const av = BTI.numOrNull(raw.age_value != null ? raw.age_value : raw.age);
    d.age_value = av; d.age_unit = raw.age_value != null ? unit : "years";
    d.age = av == null ? null : (BTI.refs && BTI.refs.ready ? BTI.refs.daysToYears(BTI.refs.ageToDays(av, d.age_unit)) : av);
    ["sample_date", "laboratory", "clinical_info", "treatment"].forEach(k => { d[k] = raw[k] || ""; });
    d.pregnant = !!raw.pregnant; d.trimester = +raw.trimester || 1; const po = raw.profile_override; d.profile_override = po ? (typeof po === "string" ? { profile: po, reason: raw.override_reason || "" } : po) : null;
    if (raw.entered) d.entered = raw.entered;
    BTI.PARAMS.forEach(p => { d[p.key] = BTI.numOrNull(raw[p.key] != null ? raw[p.key] : raw[p.id]); });
    return d;
  };

  /* make the reference-profile context follow the data being analysed */
  BTI.syncCtx = function (d) {
    const c = BTI.ctx; c.sex = d.gender || "";
    const days = BTI.refs && BTI.refs.ready ? BTI.refs.ageToDays(BTI.valid(d.age_value) ? d.age_value : (BTI.valid(d.age) ? d.age : null), BTI.valid(d.age_value) ? (d.age_unit || "years") : "years") : null;
    c.ageDays = days; c.pregnant = !!d.pregnant; c.trimester = +d.trimester || 1; c.profileOverride = d.profile_override || null;
  };

  /* manual-morphology record → text keywords + NRBC rate for the rule engines (provenance kept separate) */
  BTI.morphFeed = function (rec) {
    const out = { text: "", nrbc100: undefined, present: [] };
    if (!rec || !BTI.MORPH) return out;
    const kw = [];
    Object.keys(rec).forEach(id => { const r = rec[id], m = BTI.MORPH_BY_ID[id]; if (!m || !r || r.status !== "present") return; out.present.push(id); if (m.keyword) kw.push(m.keyword); });
    out.text = kw.join(", ");
    const n = rec.nrbc; if (n && n.status === "present" && Number.isFinite(+n.observed) && Number.isFinite(+n.counted) && +n.counted > 0) out.nrbc100 = +n.observed / +n.counted * 100;
    if (n && n.status === "absent") out.nrbc100 = 0;
    return out;
  };

  BTI.runFull = function (raw, opts) {
    opts = opts || {};
    const data = BTI.normaliseInput(raw); BTI.syncCtx(data);
    const feed = BTI.integrations.on("manualMorphFeed") ? BTI.morphFeed(opts.manualMorph) : { text: "", nrbc100: undefined, present: [] };
    const extraMorph = [opts.extraMorph, feed.text].filter(Boolean).join(", ");
    const supplied = BTI.runSupplied(data, extraMorph);
    const safety = BTI.suppliedSafety(data, extraMorph);
    const insight = BTI.analyse(data, { extraMorph, nrbc100: feed.nrbc100, ranges: opts.ranges });
    const interp = BTI.interp ? BTI.interp.run(insight) : null;
    const profile = BTI.refs ? BTI.refs.current() : null;
    const count = s => supplied.filter(r => r.severity === s).length;
    const sources = BTI.refs && BTI.refs.ready ? BTI.refs.sourcesUsed(data.gender, data.age) : {};
    const versions = { app: BTI.VERSION, referenceSet: BTI.refs ? BTI.refs.activeSetId() : "n/a", internalLibrary: BTI.integrations.on("refLibrary"), profile: profile && profile.id, formulas: BTI.formulas ? BTI.formulas.library().filter(f => f.enabled !== false).map(f => f.id + "@v" + f.version) : [], supplied: "rule-table-1.0", patterns: "weighted-1.0", at: new Date().toISOString() };
    return { version: BTI.VERSION, data, supplied, safety, insight, interp, profile, sources, versions, summary: { findings: supplied.length, high: count("High"), critical: count("Critical"), patterns: insight.patterns.length, alerts: insight.alerts.length } };
  };

  /* Embedding: parent page posts {type:"bti:analyse", id, data} and receives {type:"bti:result", id, result}.
     Only origins listed in Settings → Middleware → Allowed origins (or the page's own origin) are answered. */
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", ev => {
      const msg = ev.data;
      if (!msg || msg.type !== "bti:analyse") return;
      if (!BTI.integrations.on("externalApi")) { ev.source.postMessage({ type: "bti:error", id: msg.id, error: "External API is switched off in Administration → Integrations." }, ev.origin); return; }
      const allowed = String((BTI.settings.middleware || {}).allowedOrigins || "").split(",").map(s => s.trim()).filter(Boolean);
      if (ev.origin !== window.location.origin && !allowed.includes(ev.origin)) return;
      try {
        const result = BTI.runFull(msg.data || {});
        ev.source.postMessage({ type: "bti:result", id: msg.id, result }, ev.origin);
      } catch (e) {
        ev.source.postMessage({ type: "bti:error", id: msg.id, error: String(e && e.message || e) }, ev.origin);
      }
    });
  }

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
