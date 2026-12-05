/* Structured record store (browser localStorage under "bti:records") — patients, analyses, imports, rollback, search, delta checks.
   Demo-grade storage: it lives in this browser only. Real patient data needs a secured backend (see README / ROADMAP). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const KEY = "records", BKEY = "importBatches";
  const hashOf = d => { const parts = [d.patient_id || "", d.sample_date || "", d.gender || "", d.age_value != null ? d.age_value + d.age_unit : ""]; BTI.PARAMS.forEach(p => { if (BTI.valid(d[p.key])) parts.push(p.id + "=" + Math.round(d[p.key] * 1000) / 1000); }); return parts.join("|"); };
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  BTI.db = {
    hashOf,
    all() { return BTI.store.get(KEY, []); },
    _save(l) { BTI.store.set(KEY, l); BTI.emit("db:changed"); },
    get(id) { return this.all().find(r => r.id === id) || null; },
    remove(id, force) { const r = this.get(id); if (r && this.wfStatus(r) === "authorised" && !force) return false; this._save(this.all().filter(r => r.id !== id)); BTI.audit("record.delete", id + (force ? " (forced, authorised record)" : "")); return true; },
    /* sample workflow: analysed → reviewed → authorised (second person) · rejected · re-open (admin, reason). Roles are UI-level only. */
    WF: { analysed: "Analysed", reviewed: "Reviewed", authorised: "Authorised", rejected: "Rejected" },
    wfStatus(r) { return (r.wf && r.wf.status) || (r.approved ? "reviewed" : "analysed"); },
    advance(id, to, by, note) {
      const l = this.all(), r = l.find(x => x.id === id); if (!r) return { ok: false, error: "Record not found." };
      const from = this.wfStatus(r); by = String(by || "").trim(); note = String(note || "").trim();
      if (!by) return { ok: false, error: "Enter your name or initials." };
      const reviewer = (r.approved && r.approved.by) || ((r.wf && r.wf.history || []).slice().reverse().find(h => h.to === "reviewed") || {}).by;
      if (to === "reviewed") { if (from !== "analysed") return { ok: false, error: "Only analysed records can be reviewed." }; if (!BTI.can("review")) return { ok: false, error: "Your role cannot review." }; }
      else if (to === "authorised") { if (from !== "reviewed") return { ok: false, error: "A record must be reviewed before it is authorised." }; if (!BTI.can("review")) return { ok: false, error: "Your role cannot authorise." }; if (reviewer && reviewer.toLowerCase() === by.toLowerCase()) return { ok: false, error: "Authorisation must be by a different person from the reviewer (" + reviewer + ")." }; }
      else if (to === "rejected") { if (from === "authorised") return { ok: false, error: "Re-open an authorised record before rejecting it." }; if (!BTI.can("review")) return { ok: false, error: "Your role cannot reject." }; if (!note) return { ok: false, error: "A reason is required." }; }
      else if (to === "analysed") { if (from === "authorised" && !BTI.can("config")) return { ok: false, error: "Only an administrator can re-open an authorised record." }; if (from === "authorised" && !note) return { ok: false, error: "A reason is required to re-open." }; if (from === "analysed") return { ok: false, error: "Already at this stage." }; }
      else return { ok: false, error: "Unknown status." };
      const wf = r.wf || { history: [] }; wf.history = (wf.history || []).concat([{ from, to, by, note, ts: Date.now(), role: BTI.settings.role }]); wf.status = to; r.wf = wf;
      if (to === "reviewed") r.approved = { by, ts: Date.now() }; if (to === "analysed") r.approved = null;
      this._save(l); BTI.audit("record.workflow", `${id}: ${from} → ${to} by ${by}${note ? " — " + note : ""}`); return { ok: true };
    },
    /* record built from an analysis (S.last) — duplicates (same hash) are updated, not repeated */
    fromAnalysis(last, opts) {
      opts = opts || {}; const f = last.full, d = f.data, a = f.insight;
      const summary = { flagged: a.flagged.map(x => ({ id: x.id, flag: x.flag })), interp: f.interp ? f.interp.findings.map(x => x.id) : [], supplied: f.supplied.map(r => ({ c: r.condition, s: r.severity })), critical: a.alerts.filter(x => x.sev === "crit").map(x => x.t), patterns: a.patterns.map(p => ({ t: p.title, l: p.level })), profile: f.profile && f.profile.id, sources: Object.keys(f.sources || {}) };
      return { id: uid("r"), ts: last.ts, sampleDate: d.sample_date || "", patientId: d.patient_id || "", patientName: d.patient_name || "", data: JSON.parse(JSON.stringify(d)), morph: opts.morph || null, summary, versions: f.versions, source: opts.source || "manual", batchId: opts.batchId || null, hash: hashOf(d), approved: null, notes: "" };
    },
    saveAnalysis(last, opts) {
      if (!BTI.can("enter")) return null;
      const rec = this.fromAnalysis(last, opts), list = this.all(), i = list.findIndex(r => r.hash === rec.hash && r.source === rec.source && !rec.batchId);
      if (i >= 0) { rec.id = list[i].id; rec.approved = list[i].approved; rec.notes = list[i].notes; rec.wf = list[i].wf; list[i] = rec; } else list.push(rec);
      this._save(list); return rec;
    },
    update(id, patch) { const l = this.all(), i = l.findIndex(r => r.id === id); if (i >= 0) { Object.assign(l[i], patch); this._save(l); } },
    byPatient(pid) { return this.all().filter(r => r.patientId === pid).sort((a, b) => (a.sampleDate || "").localeCompare(b.sampleDate || "") || a.ts - b.ts); },
    patients() {
      const m = {}; this.all().forEach(r => { const k = r.patientId || "(no ID)"; const p = m[k] = m[k] || { id: r.patientId, key: k, name: r.patientName, records: 0, last: 0, abnormal: 0, critical: 0 }; p.records++; p.last = Math.max(p.last, r.ts); if (r.patientName) p.name = r.patientName; const sm = r.summary || {}; p.abnormal += (sm.flagged || []).length ? 1 : 0; p.critical += (sm.critical || []).length ? 1 : 0; });
      return Object.values(m).sort((a, b) => b.last - a.last);
    },
    /* free-text search across patients, parameters, flags, morphology, conditions */
    search(q) {
      q = String(q || "").trim().toLowerCase(); if (!q) return [];
      const out = [];
      this.all().forEach(r => {
        const hay = [r.patientId, r.patientName, r.sampleDate, r.data.laboratory, r.source, (r.summary.supplied || []).map(x => x.c).join(" "), (r.summary.patterns || []).map(x => x.t).join(" "), (r.summary.interp || []).join(" "), r.morph ? Object.keys(r.morph).map(k => (BTI.MORPH_BY_ID[k] || {}).label || k).join(" ") : "", (r.summary.flagged || []).map(x => ((BTI.BY_ID[x.id] || {}).f || x.id) + " " + x.flag).join(" ")].join(" ").toLowerCase();
        if (q.split(/\s+/).every(t => hay.includes(t))) out.push({ type: "record", r });
      });
      return out;
    },
    /* delta check against the previous record for the same patient */
    previous(rec) {
      if (!rec.patientId) return null; const L = this.byPatient(rec.patientId).filter(x => x.id !== rec.id && x.hash !== rec.hash); const cur = rec.sampleDate || ""; const earlier = L.filter(x => (x.sampleDate || "") < cur || ((x.sampleDate || "") === cur && x.ts < rec.ts));
      return earlier.length ? earlier[earlier.length - 1] : null;
    },
    delta(curData, prevRec) {
      const pct = BTI.settings.config.deltaPct || {}, out = [];
      if (!prevRec) return out;
      BTI.PARAMS.forEach(p => {
        const c = curData[p.key], pv = prevRec.data[p.key]; if (!BTI.valid(c) || !BTI.valid(pv) || pv === 0) return;
        const ch = (c - pv) / Math.abs(pv) * 100, lim = pct[p.id];
        out.push({ id: p.id, prev: pv, cur: c, pct: ch, limit: lim == null ? null : lim, flagged: lim != null && Math.abs(ch) >= lim, prevDate: prevRec.sampleDate || new Date(prevRec.ts).toLocaleDateString("en-GB") });
      });
      return out;
    },

    /* ---- import batches (for history + rollback) ---- */
    batches() { return BTI.store.get(BKEY, []); },
    saveBatch(b) { const l = this.batches(); const i = l.findIndex(x => x.id === b.id); if (i >= 0) l[i] = b; else l.push(b); BTI.store.set(BKEY, l.slice(-200)); },
    rollback(batchId) {
      const n = this.all().filter(r => r.batchId === batchId).length; this._save(this.all().filter(r => r.batchId !== batchId));
      const l = this.batches(), b = l.find(x => x.id === batchId); if (b) { b.rolledBack = Date.now(); BTI.store.set(BKEY, l); } BTI.audit("import.rollback", batchId + " (" + n + " records)"); return n;
    },
    uid
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
