/* Dashboard · Patients & records (with global search) · Unit converter (page + pop-up) */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI;
  const U = () => BTI.util, $ = (s, r) => (r || document).querySelector(s);
  const dt = ts => new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const pname = id => (BTI.BY_ID[id] || { f: id }).f;
  const S = { q: "", patient: null, conv: { id: "hb", value: "10.5", from: "", to: "" } };

  /* ===================== global search ===================== */
  BTI.search = function (q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return null;
    const has = (...a) => q.split(/\s+/).every(t => a.join(" ").toLowerCase().includes(t));
    return {
      records: BTI.db.search(q).map(x => x.r),
      params: BTI.PARAMS.filter(p => has(p.f, p.n, p.u, p.alias.join(" "))),
      morph: (BTI.MORPH || []).filter(m => has(m.label, m.sub, m.group, m.desc)),
      formulas: (BTI.formulas ? BTI.formulas.library() : []).filter(f => has(f.name, f.expr, f.source || "", f.id)),
      refs: [{ id: "internal", name: "Internal defaults", source: "Illustrative defaults" }].concat(BTI.refs.userSets()).filter(s => has(s.name, s.source || "", s.id))
    };
  };
  function searchHTML(res) {
    if (!res) return "";
    const sec = (t, items) => items.length ? `<h4 style="margin:14px 0 6px">${t} <span class="mini">(${items.length})</span></h4>${items.join("")}` : "";
    const rec = res.records.slice(0, 30).map(r => `<div class="srow"><b>${esc(r.patientId || "(no ID)")}</b> ${esc(r.patientName)} <span class="mini">${esc(r.sampleDate || dt(r.ts))} · ${r.summary.flagged.length} flagged${r.summary.critical.length ? " · critical" : ""} · ${esc(r.source)}</span> <button class="btn sm ghost" data-ropen="${r.id}">Open</button></div>`);
    const par = res.params.map(p => { const x = BTI.refs.lookup(p, "", null, BTI.settings.ranges); return `<div class="srow"><b>${esc(p.f)}</b> <span class="mini">${esc(p.u)}${x ? " · " + fmt(x.range[0]) + "–" + fmt(x.range[1]) + " · " + esc(x.source) : ""}</span></div>`; });
    const mo = res.morph.map(m => `<div class="srow"><b>${esc(m.label)}</b> <span class="mini">${esc(m.group)} · ${esc(m.sub)}</span> <button class="btn sm ghost" data-gomorph="${m.id}">Open</button></div>`);
    const fo = res.formulas.map(f => `<div class="srow"><b>${esc(f.name)}</b> <code>${esc(f.expr)}</code> <span class="mini">v${f.version} · ${esc(f.source || "")}</span></div>`);
    const rf = res.refs.map(s => `<div class="srow"><b>${esc(s.name)}</b> <span class="mini">${esc(s.source || "")}</span></div>`);
    const out = sec("Patient records & reports", rec) + sec("Laboratory parameters", par) + sec("Morphology findings", mo) + sec("Formulas", fo) + sec("Reference sources", rf);
    return out || `<p class="mini">No matches.</p>`;
  }

  /* ===================== dashboard ===================== */
  function dashboard(el) {
    const recs = BTI.db.all(), pats = BTI.db.patients(), batches = BTI.db.batches();
    const abn = recs.filter(r => r.summary.flagged.length), crit = recs.filter(r => r.summary.critical.length);
    const multi = pats.filter(p => p.records > 1 && p.id);
    const pendMorph = recs.filter(r => !r.morph && (r.summary.interp || []).some(i => ["anaemia", "microcytosis", "macrocytosis", "hypochromia", "anisocytosis", "thrombocytopenia", "neutropenia", "pancytopenia", "bicytopenia"].includes(i)));
    const recent = recs.slice().sort((a, b) => b.ts - a.ts).slice(0, 6);
    const stat = (n, l, go) => `<div class="stat" ${go ? `data-go="${go}" style="cursor:pointer"` : ""}><b>${n}</b><span>${l}</span></div>`;
    el.innerHTML = `<div class="page-head"><div><h2>Dashboard</h2><p class="sub">Overview of this browser's records. Synthetic or de-identified data only in a public demo.</p></div><div class="row"><button class="btn primary" data-go="input">New analysis</button><button class="btn" data-go="import">Batch import</button></div></div>
      <div class="stats-row">${stat(pats.length, "patients", "records")}${stat(recs.length, "analyses on file", "records")}${stat(abn.length, "with abnormal results", "records")}${stat(crit.length, "with critical flags", "records")}${stat(pendMorph.length, "pending morphology review", "morph")}${stat(batches.filter(b => !b.rolledBack).length, "imports", "import")}</div>
      <div class="dash-grid"><div class="card"><h3 class="card-title">Recently analysed</h3>${recent.length ? `<table><thead><tr><th>Patient</th><th>Sample</th><th>Status</th><th></th></tr></thead><tbody>${recent.map(r => `<tr><td><b>${esc(r.patientId || "(no ID)")}</b> <span class="mini">${esc(r.patientName)}</span></td><td class="mini">${esc(r.sampleDate || dt(r.ts))}</td><td>${r.summary.critical.length ? `<span class="tag s-crit">Critical</span>` : r.summary.flagged.length ? `<span class="tag s-sig">${r.summary.flagged.length} outside interval</span>` : `<span class="tag s-normal">Within intervals</span>`}</td><td><button class="btn sm ghost" data-ropen="${r.id}">Open</button></td></tr>`).join("")}</tbody></table>` : `<p class="mini">No analyses yet. Run one from <a href="#" data-go="input">Patient &amp; results</a> or load a demo case.</p><button class="btn sm" id="dbDemo">Load a synthetic demo case</button>`}</div>
        <div class="card"><h3 class="card-title">Critical results needing review</h3>${crit.length ? crit.slice(-6).reverse().map(r => `<div class="alert crit" style="margin:0 0 8px"><b>${esc(r.patientId || "(no ID)")} · ${esc(r.sampleDate || dt(r.ts))}</b>${r.summary.critical.map(esc).join("; ")} <button class="btn sm ghost" data-ropen="${r.id}">Open</button></div>`).join("") : `<p class="mini">None flagged. Critical limits are configurable in Administration → Thresholds.</p>`}</div>
        <div class="card"><h3 class="card-title">Quick unit converter</h3><div id="miniConv"></div></div>
        <div class="card"><h3 class="card-title">Recent comparisons</h3>${multi.length ? multi.slice(0, 5).map(p => `<div class="srow"><b>${esc(p.id)}</b> ${esc(p.name)} <span class="mini">${p.records} results</span> <button class="btn sm ghost" data-cmp="${esc(p.id)}">Compare</button></div>`).join("") : `<p class="mini">Patients with two or more results appear here.</p>`}</div>
        <div class="card"><h3 class="card-title">Recently imported</h3>${batches.length ? batches.slice(-5).reverse().map(b => `<div class="srow"><b>${esc(b.name || b.id)}</b> <span class="mini">${dt(b.ts)} · ${b.count} record(s)${b.rolledBack ? " · rolled back" : ""}</span></div>`).join("") : `<p class="mini">No imports yet.</p>`}</div>
        <div class="card"><h3 class="card-title">Integration status</h3><div class="int-chips">${BTI.integrations.LIST.map(i => `<span class="pill ${BTI.integrations.on(i[0]) ? "ok" : "mute"}" title="${esc(i[2])}">${esc(i[1])}: ${BTI.integrations.on(i[0]) ? "ON" : "OFF"}</span>`).join("")}</div><p class="mini" style="margin-top:8px">Switch features on or off in <a href="#" data-go="admin">Administration</a>. Disabled engines are genuinely not used.</p></div></div>`;
    miniConv($("#miniConv", el));
  }

  /* ===================== unit converter ===================== */
  const convParams = () => BTI.PARAMS.filter(p => BTI.units.list(p.id).length > 1);
  function convHTML(prefix) {
    const c = S.conv, p = BTI.BY_ID[c.id], L = BTI.units.list(c.id);
    if (!c.from || !L.includes(c.from)) c.from = L[0]; if (!c.to || !L.includes(c.to)) c.to = L[1] || L[0];
    const r = BTI.units.convert(c.id, parseFloat(c.value), c.from, c.to);
    const all = L.map(u => { const x = BTI.units.convert(c.id, parseFloat(c.value), c.from, u); return x.ok ? `<tr><td>${esc(u)}</td><td><b>${fmt(x.value)}</b></td><td class="mini">${esc(BTI.units.note(c.id, u))}</td></tr>` : ""; }).join("");
    return `<div class="grid g4"><div class="field"><label>Parameter</label><select data-cv="id">${convParams().map(q => `<option value="${q.id}" ${q.id === c.id ? "selected" : ""}>${esc(q.f)}</option>`).join("")}</select></div>
      <div class="field"><label>Value</label><input data-cv="value" type="number" step="any" value="${esc(c.value)}"></div>
      <div class="field"><label>From unit</label><select data-cv="from">${L.map(u => `<option ${u === c.from ? "selected" : ""}>${esc(u)}</option>`).join("")}</select></div>
      <div class="field"><label>To unit</label><select data-cv="to">${L.map(u => `<option ${u === c.to ? "selected" : ""}>${esc(u)}</option>`).join("")}</select></div></div>
      <div class="conv-out">${r.ok ? `<b>${fmt(parseFloat(c.value))} ${esc(c.from)} = ${fmt(r.value)} ${esc(c.to)}</b>` : `<span style="color:var(--crit)">${esc(r.error)}</span>`}</div>
      <p class="mini">The original result is always kept; the analysis engines use the internal unit (${esc(BTI.units.internal(c.id))}). Only units of the same parameter can be converted — unknown units are never assumed.</p>
      <details><summary class="mini">All units for ${esc(p.f)}</summary><table class="plain">${all}</table></details>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-cvuse>Put this value in the entry form</button></div>`;
  }
  function miniConv(host) { if (!host) return; host.innerHTML = convHTML(); host._conv = true; }
  function bindConv(host) {
    if (host._cvb) return; host._cvb = true;
    host.addEventListener("input", e => { if (e.target.dataset.cv === "value") { S.conv.value = e.target.value; const pos = e.target.selectionStart; host.innerHTML = convHTML(); const n = host.querySelector('[data-cv="value"]'); n.focus(); n.setSelectionRange(pos, pos); } });
    host.addEventListener("change", e => { const k = e.target.dataset.cv; if (!k) return; S.conv[k] = e.target.value; if (k === "id") { S.conv.from = ""; S.conv.to = ""; } host.innerHTML = convHTML(); });
    host.addEventListener("click", e => { if (e.target.closest("[data-cvuse]")) { const c = S.conv, p = BTI.BY_ID[c.id], inp = document.getElementById(p.key), us = document.querySelector(`[data-unit="${c.id}"]`); if (inp) { if (us) us.value = c.from; inp.value = c.value; inp.dispatchEvent(new Event("input", { bubbles: true })); U().toast("Value placed in the entry form (" + p.f + ")."); BTI.ui.show("input"); closeConv(); } } });
  }
  function converterPage(el) { el.innerHTML = `<div class="page-head"><div><h2>Unit converter</h2><p class="sub">Convert laboratory units with validated factors. Factors can be edited in Administration → Units.</p></div></div><div class="card" id="convMain"></div>`; const h = $("#convMain", el); h.innerHTML = convHTML(); bindConv(h); }
  let modal = null;
  function closeConv() { if (modal) { modal.remove(); modal = null; } }
  BTI.openConverter = function (id, value) {
    if (id && BTI.BY_ID[id] && BTI.units.list(id).length > 1) { S.conv.id = id; S.conv.from = ""; S.conv.to = ""; if (value != null) S.conv.value = String(value); }
    closeConv(); modal = document.createElement("div"); modal.className = "modal"; modal.setAttribute("role", "dialog"); modal.setAttribute("aria-label", "Unit converter");
    modal.innerHTML = `<div class="modal-box"><div class="card-head"><h3 class="card-title">Unit converter</h3><button class="icon-btn" data-closeconv aria-label="Close">✕</button></div><div id="convModal"></div></div>`;
    document.body.appendChild(modal); const h = modal.querySelector("#convModal"); h.innerHTML = convHTML(); bindConv(h);
    modal.addEventListener("click", e => { if (e.target === modal || e.target.closest("[data-closeconv]")) closeConv(); });
    const f = h.querySelector("input"); if (f) f.focus();
  };
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeConv(); });
  BTI.registerPage("converter", "Unit converter", converterPage);

  /* ===================== patients & records ===================== */
  function openRecord(id) {
    const r = BTI.db.get(id); if (!r) return; BTI.ui.fillForm(r.data); if (r.morph && BTI.setMorphRecord) BTI.setMorphRecord(r.morph);
    BTI.ui.runAnalysis({ stay: false }); U().toast("Record opened and re-analysed with current settings.");
  }
  function records(el) {
    const pats = BTI.db.patients(), res = S.q ? BTI.search(S.q) : null;
    el.innerHTML = `<div class="page-head"><div><h2>Patients &amp; records</h2><p class="sub">Structured records stored in this browser. Search patients, reports, parameters, morphology findings, formulas and reference sources.</p></div><div class="row"><button class="btn sm" id="expRecJson">Export JSON</button><button class="btn sm" id="expRecCsv">Export CSV</button><label class="btn sm" style="margin:0">Import records<input type="file" id="impRec" accept=".json" hidden></label></div></div>
      <div class="card"><input type="search" id="gsrch" placeholder="Search everything — patient ID, “hb low”, “target cells”, “mentzer”, reference source…" value="${esc(S.q)}">${res ? `<div id="sres">${searchHTML(res)}</div>` : ""}</div>
      ${S.patient ? patientDetail(S.patient) : `<div class="card"><h3 class="card-title">Patients (${pats.length})</h3>${pats.length ? `<div style="overflow:auto"><table><thead><tr><th>Patient ID</th><th>Name</th><th>Records</th><th>Last</th><th>Flags</th><th></th></tr></thead><tbody>${pats.map(p => `<tr><td><b>${esc(p.key)}</b></td><td>${esc(p.name)}</td><td>${p.records}</td><td class="mini">${dt(p.last)}</td><td>${p.critical ? `<span class="tag s-crit">critical</span> ` : ""}${p.abnormal ? `<span class="tag s-sig">${p.abnormal} abnormal</span>` : `<span class="tag s-normal">normal</span>`}</td><td><button class="btn sm ghost" data-pat="${esc(p.id || "")}">Open</button> ${p.records > 1 && p.id ? `<button class="btn sm ghost" data-cmp="${esc(p.id)}">Compare</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="mini">No records yet. Every analysis you run is saved here automatically (switch off in Settings if you prefer).</p>`}</div>`}`;
  }
  function wfCell(r) {
    const st = BTI.db.wfStatus(r), h = (r.wf && r.wf.history) || [], last = h[h.length - 1];
    const tag = `<span class="tag ${st === "authorised" ? "s-ok" : st === "rejected" ? "s-crit" : st === "reviewed" ? "s-mild" : "s-na"}">${esc(BTI.db.WF[st])}</span>`;
    const who = last ? `<div class="mini">${esc(last.by)} · ${new Date(last.ts).toLocaleDateString("en-GB")}${last.note ? " · " + esc(last.note) : ""}</div>` : r.approved ? `<div class="mini">${esc(r.approved.by)}</div>` : "";
    const b = (to, l) => `<button class="btn sm ghost" data-wf="${r.id}|${to}">${l}</button>`;
    const acts = st === "analysed" ? b("reviewed", "Mark reviewed") + b("rejected", "Reject") : st === "reviewed" ? b("authorised", "Authorise") + b("rejected", "Reject") : st === "authorised" ? b("analysed", "Re-open") : b("analysed", "Return to analysed");
    return tag + who + `<div>${acts}${h.length ? ` <button class="btn sm ghost" data-wfh="${r.id}">History</button>` : ""}</div>`;
  }
  BTI.openPatient = function (key) { S.patient = key; const b = document.querySelector('#nav [data-page="records"]'); if (b) b.click(); if (BTI.pages.records) BTI.pages.records(document.getElementById("records")); };
  function patientDetail(pid) {
    const L = BTI.db.byPatient(pid).slice().reverse();
    return `<div class="card"><div class="card-head"><h3 class="card-title">Patient ${esc(pid || "(no ID)")}</h3><div class="row"><button class="btn sm" data-patback>← All patients</button>${L.length > 1 && pid ? `<button class="btn sm primary" data-cmp="${esc(pid)}">Compare results</button>` : ""}${BTI.can("delete") ? `<button class="btn sm ghost" data-patdel="${esc(pid)}">Delete patient data…</button>` : ""}</div></div>
      <div style="overflow:auto"><table><thead><tr><th>Sample</th><th>Source</th><th>Flags</th><th>Review</th><th></th></tr></thead><tbody>${L.map(r => `<tr><td>${esc(r.sampleDate || dt(r.ts))}<div class="mini">saved ${dt(r.ts)}</div></td><td class="mini">${esc(r.source)}</td><td>${r.summary.critical.length ? `<span class="tag s-crit">critical</span> ` : ""}${r.summary.flagged.length ? `<span class="tag s-sig">${r.summary.flagged.length} outside</span>` : `<span class="tag s-normal">within</span>`}</td><td class="mini">${wfCell(r)}</td><td><button class="btn sm ghost" data-ropen="${r.id}">Open</button><button class="btn sm ghost" data-rdel="${r.id}">Delete</button></td></tr>`).join("")}</tbody></table></div></div>`;
  }
  const csvCell = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
  function recordsCSV() { const cols = ["record_id", "patient_id", "patient_name", "sample_date", "age_value", "age_unit", "sex", "laboratory", "source"].concat(BTI.PARAMS.map(p => p.key)); return [cols.join(",")].concat(BTI.db.all().map(r => cols.map(k => k === "record_id" ? r.id : k === "patient_id" ? r.patientId : k === "patient_name" ? r.patientName : k === "sample_date" ? r.sampleDate : k === "sex" ? r.data.gender : k === "laboratory" ? r.data.laboratory : k === "source" ? r.source : r.data[k]).map(csvCell).join(","))).join("\n"); }

  function wireGlobal() {
    document.addEventListener("click", e => {
      const b = e.target.closest("button,a"); if (!b) return;
      if (b.dataset.ropen) { e.preventDefault(); openRecord(b.dataset.ropen); }
      else if (b.dataset.pat !== undefined) { S.patient = b.dataset.pat; BTI.pages.records($("#records")); }
      else if (b.dataset.patback !== undefined) { S.patient = null; BTI.pages.records($("#records")); }
      else if (b.dataset.cmp) { S.cmpPatient = b.dataset.cmp; BTI.compareTarget = b.dataset.cmp; BTI.ui.show("compare"); }
      else if (b.dataset.gomorph) { BTI.ui.show("morph"); }
      else if (b.dataset.rdel) { if (confirm("Delete this record?")) { if (!BTI.db.remove(b.dataset.rdel)) U().toast("Authorised records cannot be deleted — re-open it first (administrator, with a reason).", true); BTI.pages.records($("#records")); } }
      else if (b.dataset.patdel !== undefined) { if (confirm("Permanently delete ALL records for this patient from this browser?")) { BTI.db.byPatient(b.dataset.patdel).forEach(r => BTI.db.remove(r.id, true)); BTI.audit("patient.delete", b.dataset.patdel); S.patient = null; BTI.pages.records($("#records")); } }
      else if (b.dataset.wf) { const [id, to] = b.dataset.wf.split("|"); const by = prompt("Your name or initials (recorded in the audit log):"); if (!by) return; const note = (to === "rejected" || to === "analysed") ? prompt("Reason / note" + (to === "rejected" ? " (required):" : " (required to re-open an authorised record):")) || "" : ""; const r = BTI.db.advance(id, to, by, note); if (!r.ok) U().toast(r.error, true); BTI.pages.records($("#records")); }
      else if (b.dataset.wfh) { const r = BTI.db.get(b.dataset.wfh); alert(((r.wf && r.wf.history) || []).map(h => new Date(h.ts).toLocaleString("en-GB") + " — " + h.from + " → " + h.to + " by " + h.by + (h.note ? " (" + h.note + ")" : "")).join("\n") || "No history."); }
      else if (b.dataset.rapprove) { const by = prompt("Reviewer name / initials:"); if (by) { BTI.db.update(b.dataset.rapprove, { approved: { by: by.trim(), ts: Date.now() } }); BTI.audit("record.review", b.dataset.rapprove + " by " + by); BTI.pages.records($("#records")); } }
      else if (b.id === "dbDemo") { BTI.ui.loadDemo("iron"); }
      else if (b.id === "expRecJson") U().download("blood-test-records.json", JSON.stringify({ app: "Blood Test Insight", version: BTI.VERSION, exported: new Date().toISOString(), records: BTI.db.all() }, null, 2));
      else if (b.id === "expRecCsv") U().download("blood-test-records.csv", recordsCSV(), "text/csv");
    });
    document.addEventListener("input", e => { if (e.target.id === "gsrch") { S.q = e.target.value; const host = $("#records"), pos = e.target.selectionStart; BTI.pages.records(host); const n = $("#gsrch"); n.focus(); n.setSelectionRange(pos, pos); } });
    document.addEventListener("change", e => {
      if (e.target.id === "impRec" && e.target.files[0]) { const r = new FileReader(); r.onload = () => { try { const j = JSON.parse(String(r.result)); const have = new Set(BTI.db.all().map(x => x.id)); const add = (j.records || []).filter(x => x && x.id && x.data && !have.has(x.id)); BTI.db._save(BTI.db.all().concat(add)); BTI.audit("records.import", add.length + " records"); U().toast(add.length + " record(s) imported."); BTI.pages.records($("#records")); } catch (er) { U().toast("Invalid records file.", true); } }; r.readAsText(e.target.files[0]); }
    });
  }
  BTI.on("app:init", () => {
    wireGlobal();
    /* topbar: converter + search shortcuts */
    const right = document.querySelector(".topbar-right");
    if (right && !$("#tbConv")) {
      const c = document.createElement("button"); c.id = "tbConv"; c.className = "btn sm"; c.type = "button"; c.title = "Unit converter"; c.textContent = "⇄ Units"; c.onclick = () => BTI.openConverter(); right.prepend(c);
      const s = document.createElement("input"); s.type = "search"; s.id = "tbSearch"; s.placeholder = "Search…"; s.setAttribute("aria-label", "Search"); s.className = "tb-search";
      s.onkeydown = e => { if (e.key === "Enter" && s.value.trim()) { S.q = s.value.trim(); S.patient = null; BTI.ui.show("records"); s.value = ""; } };
      right.prepend(s);
    }
  });
  BTI.registerPage("dashboard", "Dashboard", dashboard);
  BTI.registerPage("records", "Patients & records", records);
})(typeof window !== "undefined" ? window : globalThis);
