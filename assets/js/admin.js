/* Administration: Reference library · Formula manager · Administration (integrations, rules, limits, bands, unit factors,
   grading criteria, audit log, backup/restore, role). Roles are UI-level only; real enforcement needs a secured backend. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI;
  const U = () => BTI.util, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const toast = (m, e) => U().toast(m, e);
  const dt = ts => new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const canCfg = () => BTI.can("config");
  const deny = () => toast("Your current role (" + (BTI.ROLES[BTI.settings.role] || BTI.settings.role) + ") cannot change configuration. Roles here are a UI convenience, not security.", true);
  const sw = (id, on, label, dis) => `<label class="sw"><input type="checkbox" id="${id}" ${on ? "checked" : ""} ${dis ? "disabled" : ""}><span class="sw-t" aria-hidden="true"></span><span class="sw-l">${esc(label)}</span></label>`;
  const csvCell = v => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const T = { ref: { open: null }, fm: { edit: null, hist: null, test: {} }, ad: { tab: "integrations", auditQ: "" } };

  /* ================================ REFERENCE LIBRARY ================================ */
  function reflib(el) {
    const R = BTI.refs, internalOn = BTI.integrations.on("refLibrary"), sets = R.userSets(), act = R.activeSetId(), ints = R.internalSet();
    const params = BTI.PARAMS.filter(p => ints.entries.some(e => e.param === p.id));
    const open = T.ref.open && sets.find(s => s.id === T.ref.open);
    el.innerHTML = `<div class="card"><div class="card-head"><h2 class="card-title">Reference library</h2></div>
      <p class="mini">Every result displays the reference source that produced its interval. Lookup order: custom range override → the <b>active set</b> below → the internal library (if switched on). If nothing applies, the result is shown as “not assessed”.</p>
      <div class="grid g2">
        <div class="card sub"><h3 class="card-title">Internal library</h3>${sw("rlInt", internalOn, internalOn ? "Internal library is ON" : "Internal library is OFF", !canCfg())}
          <div class="mini" style="margin-top:6px">Source shown on results: <b>${esc(ints.name)}</b>${ints.year ? " (" + esc(ints.year) + ")" : ""}. ${esc(ints.note || "")}</div>
          <div class="alert warn" style="margin-top:8px"><b>Illustrative defaults</b>The internal intervals are general textbook-style defaults, not a validated or laboratory-specific source. For real use, switch the library off and load your laboratory's own intervals.</div></div>
        <div class="card sub"><h3 class="card-title">Active reference set</h3><select id="rlAct" ${canCfg() ? "" : "disabled"} aria-label="Active reference set"><option value="internal" ${act === "internal" ? "selected" : ""}>Internal library only</option>${sets.map(s => `<option value="${s.id}" ${act === s.id ? "selected" : ""}>${esc(s.name)} (${s.entries.length} intervals)</option>`).join("")}</select>
          <p class="mini" style="margin-top:6px">${act === "internal" ? "No external set is active." : "The selected set is consulted first; the internal library fills gaps only if it is on."}</p></div></div></div>

      <div class="card"><div class="card-head"><h3 class="card-title">Your reference sets</h3><button class="btn primary sm" id="rlNew" ${canCfg() ? "" : "disabled"}>New set</button></div>
        ${sets.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Source / citation</th><th>Year</th><th>Laboratory</th><th>Effective</th><th>Review by</th><th>Intervals</th><th></th></tr></thead><tbody>${sets.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.source || "—")}</td><td>${esc(s.year || "—")}</td><td>${esc(s.lab || "—")}</td><td>${esc(s.effective || "—")}</td><td>${esc(s.review || "—")}</td><td>${s.entries.length}</td><td style="white-space:nowrap"><button class="btn sm" data-o="${s.id}">${T.ref.open === s.id ? "Close" : "Open"}</button> <button class="btn sm" data-x="${s.id}">Export CSV</button> <button class="btn sm ghost" data-d="${s.id}" ${canCfg() ? "" : "disabled"}>Delete</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="mini">No sets yet. Create one, then add intervals one by one or import a table (CSV).</p>`}
      </div>
      ${open ? setEditor(open) : ""}
      <div class="card"><h3 class="card-title">Internal library contents (read-only)</h3><div class="table-wrap" style="max-height:340px;overflow:auto"><table class="tbl"><thead><tr><th>Parameter</th>${["neonate", "infant", "paediatric", "adolescent_m", "adolescent_f", "adult_m", "adult_f", "pregnant"].map(k => `<th>${esc((BTI.PROFILES[k] || k).split(" (")[0])}</th>`).join("")}</tr></thead><tbody>${params.map(p => `<tr><td>${esc(p.f)} <span class="mini">${esc(p.u)}</span></td>${["neonate", "infant", "paediatric", "adolescent_m", "adolescent_f", "adult_m", "adult_f", "pregnant"].map(k => { const e = ints.entries.find(x => x.param === p.id && x.profile === k); return `<td>${e ? fmt(e.lo) + "–" + fmt(e.hi) : "—"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div></div>`;

    $("#rlInt", el).onchange = e => { if (!canCfg()) { e.target.checked = !e.target.checked; return deny(); } BTI.settings.integrations.refLibrary = e.target.checked; BTI.saveSettings(); R.invalidate(); BTI.audit("integration.refLibrary", e.target.checked ? "on" : "off"); reflib(el); };
    $("#rlAct", el).onchange = e => { BTI.settings.refs = BTI.settings.refs || {}; BTI.settings.refs.activeSet = e.target.value; BTI.saveSettings(); R.invalidate(); BTI.audit("refset.activate", e.target.value); toast("Active reference set changed. Re-run the analysis to apply."); reflib(el); };
    $("#rlNew", el).onclick = () => { if (!canCfg()) return deny(); const name = prompt("Name of the reference set (e.g. “City Hospital 2026 adult”):"); if (!name) return; const s = R.userSets(); const n = { id: BTI.db.uid("rs"), name, source: "", year: "", lab: "", effective: "", review: "", notes: "", entries: [] }; s.push(n); R.saveUserSets(s); T.ref.open = n.id; BTI.audit("refset.create", name); reflib(el); };
    $$("[data-o]", el).forEach(b => b.onclick = () => { T.ref.open = T.ref.open === b.dataset.o ? null : b.dataset.o; reflib(el); });
    $$("[data-d]", el).forEach(b => b.onclick = () => { if (!confirm("Delete this reference set?")) return; R.saveUserSets(R.userSets().filter(s => s.id !== b.dataset.d)); if (R.activeSetId() === b.dataset.d) { BTI.settings.refs.activeSet = "internal"; BTI.saveSettings(); } R.invalidate(); BTI.audit("refset.delete", b.dataset.d); reflib(el); });
    $$("[data-x]", el).forEach(b => b.onclick = () => { const s = R.userSets().find(x => x.id === b.dataset.x); U().download((s.name || "set").replace(/\W+/g, "_") + ".csv", "parameter,profile,lower,upper,unit\n" + s.entries.map(e => [e.param, e.profile, e.lo, e.hi, BTI.units.internal(e.param)].map(csvCell).join(",")).join("\n"), "text/csv"); });
    if (open) wireSetEditor(el, open);
  }
  function setEditor(s) {
    return `<div class="card"><h3 class="card-title">Edit set: ${esc(s.name)}</h3>
      <div class="grid g4">${[["name", "Name"], ["source", "Source citation"], ["year", "Publication year"], ["lab", "Laboratory"], ["effective", "Effective date"], ["review", "Review date"], ["version", "Version"], ["population", "Population"], ["specimen", "Specimen type"], ["analyzer", "Analyzer / method"], ["notes", "Notes"]].map(([k, l]) => `<div class="field"><label>${l}<input data-meta="${k}" value="${esc(s[k] || "")}" ${canCfg() ? "" : "disabled"}></label></div>`).join("")}<div class="field"><label>Validated by laboratory<select data-meta="validated" ${canCfg() ? "" : "disabled"}><option value="" ${s.validated === "yes" ? "" : "selected"}>No / not recorded</option><option value="yes" ${s.validated === "yes" ? "selected" : ""}>Yes — validated</option></select></label></div></div>
      <h4>Add an interval</h4>
      <div class="grid g4"><div class="field"><label>Parameter<select id="rsP">${BTI.PARAMS.map(p => `<option value="${p.id}">${esc(p.f)}</option>`).join("")}</select></label></div><div class="field"><label>Population / profile<select id="rsPr">${Object.entries(BTI.PROFILES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label></div>
        <div class="field"><label>Lower limit<input id="rsLo" type="number" step="any"></label></div><div class="field"><label>Upper limit<input id="rsHi" type="number" step="any"></label></div>
        <div class="field"><label>Unit<select id="rsU"></select></label></div><div class="field" style="grid-column:span 2"><label>Citation / note for this interval<input id="rsN" placeholder="optional"></label></div><div class="field" style="align-self:end"><button class="btn primary" id="rsAdd" ${canCfg() ? "" : "disabled"}>Add interval</button></div></div>
      <h4>Import a table</h4><p class="mini">CSV columns: <code>parameter, profile, lower, upper, unit</code> (profile, unit and <code>citation</code> optional — a citation per interval; units are converted to the internal unit; unknown rows are reported, never guessed).</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input type="file" id="rsFile" accept=".csv,.txt,text/csv"><button class="btn" id="rsPaste" ${canCfg() ? "" : "disabled"}>Paste CSV…</button></div><div id="rsMsg" class="mini"></div>
      <h4>Intervals in this set (${s.entries.length})</h4>
      <div class="table-wrap" style="max-height:300px;overflow:auto"><table class="tbl"><thead><tr><th>Parameter</th><th>Profile</th><th>Lower</th><th>Upper</th><th>Unit</th><th>Citation / note</th><th></th></tr></thead><tbody>${s.entries.map((e, i) => `<tr><td>${esc((BTI.BY_ID[e.param] || {}).f || e.param)}</td><td>${esc(BTI.PROFILES[e.profile] || e.profile)}</td><td>${fmt(e.lo)}</td><td>${fmt(e.hi)}</td><td>${esc(BTI.units.internal(e.param))}</td><td>${esc(e.note || "")}</td><td><button class="btn sm ghost" data-rm="${i}" ${canCfg() ? "" : "disabled"}>Remove</button></td></tr>`).join("") || `<tr><td colspan="7" class="mini">Empty.</td></tr>`}</tbody></table></div></div>`;
  }
  function wireSetEditor(el, s) {
    const R = BTI.refs, save = () => { const all = R.userSets(), i = all.findIndex(x => x.id === s.id); all[i] = s; R.saveUserSets(all); R.invalidate(); };
    $$("[data-meta]", el).forEach(i => i.onchange = () => { s[i.dataset.meta] = i.value; save(); BTI.audit("refset.edit", s.name + " " + i.dataset.meta); });
    const fillU = () => { $("#rsU", el).innerHTML = BTI.units.list($("#rsP", el).value).map(u => `<option>${esc(u)}</option>`).join("") || `<option>${esc(BTI.BY_ID[$("#rsP", el).value].u)}</option>`; };
    $("#rsP", el).onchange = fillU; fillU();
    $("#rsAdd", el).onclick = () => {
      if (!canCfg()) return deny();
      const pid = $("#rsP", el).value; let lo = parseFloat($("#rsLo", el).value), hi = parseFloat($("#rsHi", el).value);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo >= hi) return toast("Enter a lower limit that is below the upper limit.", true);
      const u = $("#rsU", el).value, f = BTI.units.factor(pid, u); if (f == null) return toast("Unknown unit.", true);
      const e = { param: pid, profile: $("#rsPr", el).value, lo: lo * f, hi: hi * f, note: $("#rsN", el).value.trim() };
      s.entries = s.entries.filter(x => !(x.param === e.param && x.profile === e.profile)); s.entries.push(e); save(); BTI.audit("refset.addInterval", `${s.name}: ${pid}/${e.profile}`); reflib(el);
    };
    $$("[data-rm]", el).forEach(b => b.onclick = () => { s.entries.splice(+b.dataset.rm, 1); save(); BTI.audit("refset.removeInterval", s.name); reflib(el); });
    const doImport = text => { if (!canCfg()) return deny(); try { const r = R.parseTable(text); r.entries.forEach(e => { s.entries = s.entries.filter(x => !(x.param === e.param && x.profile === e.profile)); s.entries.push(e); }); save(); BTI.audit("refset.import", `${s.name}: ${r.entries.length} imported, ${r.bad.length} skipped`); reflib(el); $("#rsMsg", el).innerHTML = `<b>${r.entries.length}</b> interval(s) imported.${r.bad.length ? " Skipped:<br>" + r.bad.map(esc).join("<br>") : ""}`; } catch (e) { $("#rsMsg", el).textContent = e.message; } };
    $("#rsFile", el).onchange = e => { const f = e.target.files[0]; if (f) f.text().then(doImport); };
    $("#rsPaste", el).onclick = () => { const t = prompt("Paste CSV text (header row first):"); if (t) doImport(t); };
  }
  BTI.registerPage("reflib", "Reference library", reflib);

  /* ================================ FORMULA MANAGER ================================ */
  function formulas(el) {
    const FM = BTI.formulas, lib = FM.library(), on = BTI.integrations.on("formulas");
    const ed = T.fm.edit;
    el.innerHTML = `<div class="card"><div class="card-head"><h2 class="card-title">Formula manager</h2><button class="btn primary sm" id="fmNew" ${canCfg() ? "" : "disabled"}>New formula</button></div>
      <p class="mini">Formulas run in the browser without any AI. Directly measured values and calculated values are labelled separately in results. Edits create a new version; previous versions can be compared and restored. Expressions use parameter ids (e.g. <code>hb</code>, <code>rbc</code>, <code>hct_pct</code>), + − × ÷, <code>min max pow sqrt abs log exp coalesce iff</code>, and the outputs of earlier formulas.</p>
      ${on ? "" : `<div class="alert warn"><b>Automated formulas are switched off</b>No indices are calculated. Switch them on in Administration → Integrations.</div>`}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>On</th><th>Formula</th><th>Expression</th><th>Unit</th><th>Needs</th><th>Valid when</th><th>Source</th><th>Ver.</th><th></th></tr></thead><tbody>${lib.map(f => `<tr class="${f.enabled === false ? "dim" : ""}"><td><input type="checkbox" data-t="${f.id}" ${f.enabled !== false ? "checked" : ""} ${canCfg() ? "" : "disabled"} aria-label="Enable ${esc(f.name)}"></td><td><b>${esc(f.name)}</b><div class="mini">${esc(f.id)}${f.custom ? " · custom" : ""}</div></td><td><code>${esc(f.expr)}</code></td><td>${esc(f.unit || "—")}</td><td class="mini">${(f.requires || []).map(r => esc((BTI.BY_ID[r] || { n: r }).n)).join(", ") || "—"}</td><td class="mini"><code>${esc(f.validity || "—")}</code></td><td class="mini">${esc(f.source || "")}</td><td>v${f.version || 1}<div class="mini">${f.reviewed ? "reviewed " + esc(f.reviewed) : ""}</div></td><td style="white-space:nowrap"><button class="btn sm" data-e="${f.id}">Edit</button> <button class="btn sm" data-h="${f.id}">History (${(f.history || []).length})</button></td></tr>`).join("")}</tbody></table></div></div>
      ${ed ? editForm(ed, lib) : ""}${T.fm.hist ? histCard(lib.find(f => f.id === T.fm.hist)) : ""}
      <div class="card"><h3 class="card-title">Test the formula engine</h3><p class="mini">Enter values in internal units, one per line as <code>id=value</code> (e.g. <code>hb=10.2</code>, <code>rbc=4.1</code>, <code>hct=0.31</code>). All enabled formulas are run on them.</p>
        <textarea id="fmIn" rows="4" style="width:100%" placeholder="hb=10.2&#10;rbc=4.1&#10;hct=0.31">${esc(T.fm.testText || "")}</textarea><button class="btn" id="fmRun">Run</button><div id="fmOut" style="margin-top:8px"></div></div>`;
    $$("[data-t]", el).forEach(c => c.onchange = () => { if (!canCfg()) { c.checked = !c.checked; return deny(); } FM.toggle(c.dataset.t, c.checked); formulas(el); });
    $$("[data-e]", el).forEach(b => b.onclick = () => { T.fm.edit = Object.assign({}, lib.find(f => f.id === b.dataset.e), { isNew: false }); T.fm.hist = null; formulas(el); window.scrollTo({ top: document.body.scrollHeight / 3, behavior: "smooth" }); });
    $$("[data-h]", el).forEach(b => b.onclick = () => { T.fm.hist = T.fm.hist === b.dataset.h ? null : b.dataset.h; T.fm.edit = null; formulas(el); });
    $("#fmNew", el).onclick = () => { if (!canCfg()) return deny(); T.fm.edit = { id: "", name: "", expr: "", unit: "", validity: "", requires: [], source: "", note: "", isNew: true }; T.fm.hist = null; formulas(el); };
    $("#fmRun", el).onclick = () => {
      T.fm.testText = $("#fmIn", el).value; const d = { gender: "", age: NaN };
      T.fm.testText.split(/\n/).forEach(l => { const m = /^\s*([a-z0-9_]+)\s*=\s*(-?[\d.eE+-]+)/i.exec(l); if (!m) return; const p = BTI.BY_ID[m[1]]; if (p) d[p.key] = +m[2]; else if (m[1] === "age") d.age = +m[2]; });
      const out = FM.run(d);
      $("#fmOut", el).innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Formula</th><th>Result</th><th>Status</th></tr></thead><tbody>${out.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.value != null ? fmt(r.value) + " " + esc(r.unit || "") : "—"}</td><td>${esc(r.status)}${r.why ? " — " + esc(r.why) : ""}</td></tr>`).join("")}</tbody></table></div>`;
    };
    if (ed) wireEdit(el, lib);
    const hd = T.fm.hist && lib.find(f => f.id === T.fm.hist); if (hd) $$("[data-r]", el).forEach(b => b.onclick = () => { if (!canCfg()) return deny(); FM.restore(hd.id, +b.dataset.r); toast("Restored as a new version."); formulas(el); });
  }
  function editForm(f, lib) {
    return `<div class="card"><h3 class="card-title">${f.isNew ? "New formula" : "Edit: " + esc(f.name)}</h3>
      <div class="grid g3"><div class="field"><label>ID<input id="feId" value="${esc(f.id)}" ${f.isNew ? "" : "disabled"} placeholder="e.g. myIndex"></label></div><div class="field"><label>Name<input id="feName" value="${esc(f.name)}"></label></div><div class="field"><label>Output unit<input id="feUnit" value="${esc(f.unit || "")}"></label></div></div>
      <div class="field"><label>Expression<input id="feExpr" value="${esc(f.expr)}" style="font-family:monospace" placeholder="hb*10/rbc"></label></div>
      <div class="grid g3"><div class="field"><label>Required inputs (comma-separated ids)<input id="feReq" value="${esc((f.requires || []).join(", "))}"></label></div><div class="field"><label>Validity condition<input id="feVal" value="${esc(f.validity || "")}" style="font-family:monospace" placeholder="rbc>0"></label></div><div class="field"><label>Reference source<input id="feSrc" value="${esc(f.source || "")}"></label></div></div>
      <div class="field"><label>Reason for this change (saved in the version history)<input id="feWhy" placeholder="e.g. laboratory ANC method includes bands"></label></div>
      <div class="row" style="gap:8px"><button class="btn" id="feTest">Validate &amp; test</button><button class="btn primary" id="feSave">Save as new version</button>${f.isNew ? "" : `<button class="btn ghost" id="feReset">Reset to default</button>`}<button class="btn ghost" id="feCancel">Cancel</button></div><div id="feMsg" class="mini" style="margin-top:6px"></div></div>`;
  }
  function wireEdit(el, lib) {
    const read = () => { const f = T.fm.edit; return { id: $("#feId", el).value.trim(), name: $("#feName", el).value.trim(), unit: $("#feUnit", el).value.trim(), expr: $("#feExpr", el).value.trim(), requires: $("#feReq", el).value.split(",").map(s => s.trim()).filter(Boolean), validity: $("#feVal", el).value.trim(), source: $("#feSrc", el).value.trim(), enabled: f.enabled !== false, note: f.note || "" }; };
    const check = f => { const errs = BTI.formulas.validate(f); if (!f.name) errs.push("Name is required."); if (T.fm.edit.isNew && lib.some(x => x.id === f.id)) errs.push("That ID already exists."); const known = new Set(["bands_in_anc", "sexf", "age", "hct_pct"].concat(BTI.PARAMS.map(p => p.id), lib.map(x => x.id))); try { BTI.formulas.variables(f.expr).forEach(v => { if (!known.has(v)) errs.push("Unknown variable: " + v); }); } catch (e) { } return errs; };
    $("#feTest", el).onclick = () => { const f = read(), errs = check(f); $("#feMsg", el).innerHTML = errs.length ? errs.map(e => `<span style="color:var(--low)">✗ ${esc(e)}</span>`).join("<br>") : `<span style="color:var(--ok)">✓ Expression is valid.</span> Variables used: ${BTI.formulas.variables(f.expr).map(esc).join(", ") || "none"}. Use the test box below to try values.`; };
    $("#feSave", el).onclick = () => { if (!canCfg()) return deny(); const f = read(), errs = check(f); if (errs.length) { $("#feMsg", el).innerHTML = errs.map(e => `<span style="color:var(--low)">✗ ${esc(e)}</span>`).join("<br>"); return; } f.reviewed = new Date().toISOString().slice(0, 10); BTI.formulas.save(f, $("#feWhy", el).value.trim()); T.fm.edit = null; toast("Saved. Re-run the analysis to apply."); formulas(el); };
    const r = $("#feReset", el); if (r) r.onclick = () => { if (!canCfg()) return deny(); if (confirm("Reset this formula to its shipped default (history is cleared)?")) { BTI.formulas.reset(T.fm.edit.id); T.fm.edit = null; formulas(el); } };
    $("#feCancel", el).onclick = () => { T.fm.edit = null; formulas(el); };
  }
  function histCard(f) {
    if (!f) return "";
    const rows = [{ v: f.version || 1, ts: null, snap: f, cur: true }].concat((f.history || []).slice().reverse().map((h, i, a) => ({ v: h.snapshot.version, ts: h.ts, snap: h.snapshot, reason: h.reason, role: h.role, idx: (f.history.length - 1 - i) })));
    return `<div class="card"><h3 class="card-title">Version history — ${esc(f.name)}</h3><p class="mini">Compare the expression of each version with the current one. Restoring creates a new version (nothing is deleted).</p><div class="table-wrap"><table class="tbl"><thead><tr><th>Version</th><th>Expression</th><th>Unit</th><th>Validity</th><th>When / who</th><th>Reason</th><th></th></tr></thead><tbody>${rows.map(r => `<tr class="${!r.cur && r.snap.expr !== f.expr ? "chg" : ""}"><td>v${r.v}${r.cur ? " (current)" : ""}</td><td><code>${esc(r.snap.expr)}</code></td><td>${esc(r.snap.unit || "")}</td><td><code>${esc(r.snap.validity || "")}</code></td><td class="mini">${r.ts ? dt(r.ts) + " · " + esc(BTI.ROLES[r.role] || r.role || "") : "now"}</td><td class="mini">${esc(r.reason || "")}</td><td>${r.cur ? "" : `<button class="btn sm" data-r="${r.idx}">Restore</button>`}</td></tr>`).join("")}</tbody></table></div></div>`;
  }
  BTI.registerPage("formulas", "Formula manager", formulas);

  /* ================================ ADMINISTRATION ================================ */
  const TABS = [["integrations", "Integrations"], ["rules", "Interpretation rules"], ["limits", "Critical & delta limits"], ["bands", "Age bands"], ["units", "Unit factors"], ["grades", "Morphology grading"], ["audit", "Audit log"], ["backup", "Backup & restore"], ["access", "Access & data"]];
  function admin(el) {
    el.innerHTML = `<div class="card"><h2 class="card-title">Administration</h2><div class="alert info"><b>Roles are not security</b>Everything here is stored in this browser. The role selector hides or blocks UI actions only; real authentication, per-user permissions, encryption and server-side audit trails need the secured backend/middleware.</div>
      <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${T.ad.tab === k ? "on" : ""}" data-tab="${k}">${l}</button>`).join("")}</div></div><div id="adBody"></div>`;
    $$("[data-tab]", el).forEach(b => b.onclick = () => { T.ad.tab = b.dataset.tab; admin(el); });
    const body = $("#adBody", el); (TAB_FN[T.ad.tab] || TAB_FN.integrations)(body, () => admin(el));
  }
  const TAB_FN = {
    integrations(b, redo) {
      const prof = BTI.settings.opProfile;
      b.innerHTML = `<div class="card"><h3 class="card-title">Operating profile</h3><p class="mini">One click sets the switches below to a ready-made combination. You can still fine-tune each switch afterwards (the profile then counts as “Custom”).</p><div class="row" style="gap:8px;flex-wrap:wrap">${Object.entries(BTI.PROFILES_OP).map(([k, v]) => `<button class="btn ${prof === k ? "primary" : ""}" data-op="${k}" title="${esc(v.d)}" ${canCfg() ? "" : "disabled"}>${esc(v.name)}</button>`).join("")}</div><p class="mini" style="margin-top:8px">${prof && BTI.PROFILES_OP[prof] ? "<b>" + esc(BTI.PROFILES_OP[prof].name) + ":</b> " + esc(BTI.PROFILES_OP[prof].d) : "Custom configuration."}</p></div>
        <div class="card"><h3 class="card-title">Integrations &amp; features</h3><p class="mini">Each switch genuinely stops that feature; the rest keep working (switching AI off does not affect formulas, rules or manual morphology).</p>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Feature</th><th>Control</th><th>What happens when it is off</th></tr></thead><tbody>${BTI.integrations.LIST.map(([k, n, w]) => `<tr><td><b>${esc(n)}</b></td><td>${sw("ig_" + k, BTI.integrations.on(k), BTI.integrations.on(k) ? "ON" : "OFF", !canCfg())}</td><td class="mini">${esc(w)}</td></tr>`).join("")}</tbody></table></div></div>`;
      $$("[data-op]", b).forEach(x => x.onclick = () => { if (!canCfg()) return deny(); BTI.applyProfile(x.dataset.op); if (BTI.ui) BTI.ui.updateAIStatus(); redo(); });
      BTI.integrations.LIST.forEach(([k]) => { const c = $("#ig_" + k, b); c.onchange = () => { if (!canCfg()) { c.checked = !c.checked; return deny(); } BTI.settings.opProfile = "custom"; BTI.settings.integrations[k] = c.checked; BTI.saveSettings(); if (BTI.refs && BTI.refs.invalidate) BTI.refs.invalidate(); BTI.audit("integration." + k, c.checked ? "on" : "off"); BTI.emit("integrations:changed", k); if (BTI.ui) BTI.ui.updateAIStatus(); redo(); }; });
    },
    rules(b, redo) {
      const rules = BTI.interp.all();
      const rv = BTI.store.get("rulesReview", null);
      const rvCard = `<div class="card"><h3 class="card-title">Clinical review of the rules</h3>${rv ? `<div class="alert ok"><b>Reviewed by ${esc(rv.by)} on ${esc(rv.date)}</b>${esc(rv.scope || "")}${rv.note ? " — " + esc(rv.note) : ""}</div>` : `<div class="alert warn"><b>Not clinically reviewed</b>The supplied rule table, the weighted pattern engine and the interpretation rules have not been signed off by a qualified haematology professional. Results are shown with that notice.</div>`}
        <div class="grid g3"><div class="field"><label>Reviewer (name, role)</label><input id="rvBy" ${canCfg() ? "" : "disabled"}></div><div class="field"><label>What was reviewed</label><input id="rvScope" placeholder="e.g. adult CBC patterns v3.0, thresholds and weights" ${canCfg() ? "" : "disabled"}></div><div class="field"><label>Note</label><input id="rvNote" ${canCfg() ? "" : "disabled"}></div></div>
        <div class="row" style="gap:8px"><button class="btn" id="rvSave" ${canCfg() ? "" : "disabled"}>Record review sign-off</button>${rv ? `<button class="btn ghost" id="rvClear" ${canCfg() ? "" : "disabled"}>Withdraw sign-off</button>` : ""}<span class="mini">Sign-off is a record you make; the app cannot verify who you are. Re-record it after any rule or threshold change.</span></div></div>`;
      b.innerHTML = rvCard + `<div class="card"><h3 class="card-title">Automated interpretation rules</h3><p class="mini">Each rule fires from the age/sex-specific reference interval unless you set your own threshold here. Leave a field blank to use the reference limit. Values are in the parameter's internal unit.</p>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>On</th><th>Rule</th><th>Parameter</th><th>Direction</th><th>Custom lower</th><th>Custom upper</th><th></th></tr></thead><tbody>${rules.map(r => `<tr><td><input type="checkbox" data-on="${r.id}" ${r.enabled ? "checked" : ""} ${canCfg() ? "" : "disabled"} aria-label="Enable ${esc(r.label)}"></td><td>${esc(r.label)}</td><td>${r.p ? esc(BTI.BY_ID[r.p].f) + " <span class='mini'>" + esc(BTI.BY_ID[r.p].u) + "</span>" : "composite"}</td><td>${r.dir || "—"}</td>${r.p ? `<td><input type="number" step="any" data-lo="${r.id}" value="${r.lo != null ? r.lo : ""}" style="width:90px" ${canCfg() ? "" : "disabled"}></td><td><input type="number" step="any" data-hi="${r.id}" value="${r.hi != null ? r.hi : ""}" style="width:90px" ${canCfg() ? "" : "disabled"}></td>` : "<td></td><td></td>"}<td><button class="btn sm ghost" data-rs="${r.id}" ${canCfg() ? "" : "disabled"}>Reset</button></td></tr>`).join("")}</tbody></table></div></div>`;
      const rs = $("#rvSave", b); if (rs) rs.onclick = () => { if (!canCfg()) return deny(); const by = $("#rvBy", b).value.trim(); if (!by) return BTI.util.toast("Enter the reviewer's name and role.", true); BTI.store.set("rulesReview", { by, scope: $("#rvScope", b).value.trim(), note: $("#rvNote", b).value.trim(), date: new Date().toISOString().slice(0, 10), version: BTI.VERSION }); BTI.audit("rules.review", by); redo(); };
      const rc = $("#rvClear", b); if (rc) rc.onclick = () => { if (!canCfg()) return deny(); BTI.store.del("rulesReview"); BTI.audit("rules.review.withdrawn", ""); redo(); };
      $$("[data-on]", b).forEach(c => c.onchange = () => { if (!canCfg()) { c.checked = !c.checked; return deny(); } BTI.interp.save(c.dataset.on, { enabled: c.checked }); });
      const num = v => v === "" ? null : parseFloat(v);
      $$("[data-lo]", b).forEach(i => i.onchange = () => { if (!canCfg()) return deny(); BTI.interp.save(i.dataset.lo, { lo: num(i.value) }); });
      $$("[data-hi]", b).forEach(i => i.onchange = () => { if (!canCfg()) return deny(); BTI.interp.save(i.dataset.hi, { hi: num(i.value) }); });
      $$("[data-rs]", b).forEach(x => x.onclick = () => { if (!canCfg()) return deny(); BTI.interp.reset(x.dataset.rs); redo(); });
    },
    limits(b, redo) {
      const c = BTI.settings.config, cr = c.critical, dl = c.deltaPct;
      const L = { hbLow: "Hb critical low (g/dL)", hbHigh: "Hb critical high (g/dL)", wbcLow: "WBC critical low (×10⁹/L)", wbcHigh: "WBC critical high (×10⁹/L)", neuSevere: "Neutrophils severe (×10⁹/L)", neuModerate: "Neutrophils moderate (×10⁹/L)", pltVeryLow: "Platelets very low (×10⁹/L)", pltLow: "Platelets low (×10⁹/L)", pltHigh: "Platelets high (×10⁹/L)" };
      b.innerHTML = `<div class="grid g2"><div class="card"><h3 class="card-title">Critical-result limits</h3><p class="mini">Results beyond these are flagged “Critical — urgent review”. Set them to your laboratory's policy; the defaults are illustrative.</p>${Object.keys(L).map(k => `<div class="field"><label>${L[k]}<input type="number" step="any" data-cr="${k}" value="${cr[k]}" ${canCfg() ? "" : "disabled"}></label></div>`).join("")}</div>
        <div class="card"><h3 class="card-title">Delta-check limits (% change)</h3><p class="mini">A change between consecutive results of the same patient larger than this is flagged for review.</p>${Object.keys(dl).map(k => `<div class="field"><label>${esc((BTI.BY_ID[k] || { f: k }).f)} (±%)<input type="number" step="any" data-dl="${k}" value="${dl[k]}" ${canCfg() ? "" : "disabled"}></label></div>`).join("")}
        <h3 class="card-title" style="margin-top:14px">ANC method</h3>${sw("ancBands", c.ancIncludesBands, "Include band neutrophils in ANC", !canCfg())}</div></div>`;
      const set = (o, k, v) => { if (!canCfg()) return deny(); if (!Number.isFinite(v)) return; o[k] = v; BTI.saveSettings(); BTI.audit("limits.edit", k + "=" + v); };
      $$("[data-cr]", b).forEach(i => i.onchange = () => set(cr, i.dataset.cr, parseFloat(i.value)));
      $$("[data-dl]", b).forEach(i => i.onchange = () => set(dl, i.dataset.dl, parseFloat(i.value)));
      $("#ancBands", b).onchange = e => { if (!canCfg()) { e.target.checked = !e.target.checked; return deny(); } c.ancIncludesBands = e.target.checked; BTI.saveSettings(); BTI.audit("anc.bands", e.target.checked); };
    },
    bands(b, redo) {
      const bands = BTI.refs.bands();
      b.innerHTML = `<div class="card"><h3 class="card-title">Age bands for automatic profile selection</h3><p class="mini">A patient belongs to the first band whose upper limit (in days, exclusive) is above their age; older patients are adults. Changing bands moves who is treated as paediatric or adolescent — align them with the reference set you use.</p>
        <table class="tbl"><thead><tr><th>Profile</th><th>Upper limit (days, exclusive)</th><th>≈</th></tr></thead><tbody>${bands.map((x, i) => `<tr><td>${esc(BTI.PROFILES[x.id] || x.id)}</td><td><input type="number" step="any" data-b="${i}" value="${x.maxDays}" style="width:120px" ${canCfg() ? "" : "disabled"}></td><td class="mini">${x.maxDays < 400 ? Math.round(x.maxDays) + " days" : (x.maxDays / 365.25).toFixed(1) + " years"}</td></tr>`).join("")}</tbody></table>
        <button class="btn ghost" id="bandReset" ${canCfg() ? "" : "disabled"}>Reset to default</button></div>`;
      $$("[data-b]", b).forEach(i => i.onchange = () => { if (!canCfg()) return deny(); const nb = bands.map(x => Object.assign({}, x)); nb[+i.dataset.b].maxDays = parseFloat(i.value); if (nb.some((x, k) => !(x.maxDays > 0) || (k && x.maxDays <= nb[k - 1].maxDays))) return toast("Bands must be positive and increasing.", true); BTI.store.set("ageBands", nb); BTI.audit("ageBands.edit", JSON.stringify(nb.map(x => x.maxDays))); redo(); });
      $("#bandReset", b).onclick = () => { if (!canCfg()) return deny(); BTI.store.del("ageBands"); BTI.audit("ageBands.reset", ""); redo(); };
    },
    units(b, redo) {
      const ov = BTI.store.get("unitFactors", {}), rows = [];
      Object.keys(BTI.units.DEFS).forEach(id => BTI.units.DEFS[id].units.forEach(u => { if (u[1] !== 1 || u[0] !== BTI.units.DEFS[id].internal) rows.push([id, u[0], u[1], ov[id + "|" + u[0]]]); }));
      b.innerHTML = `<div class="card"><h3 class="card-title">Unit conversion factors</h3><p class="mini">Factor = value in the listed unit × factor → internal unit. Edit only if your laboratory uses a different convention (e.g. a different Hb molar basis). Edits are logged.</p>
        <div class="table-wrap" style="max-height:420px;overflow:auto"><table class="tbl"><thead><tr><th>Parameter</th><th>Unit</th><th>→ internal</th><th>Default factor</th><th>Your factor</th></tr></thead><tbody>${rows.map(([id, u, f, o]) => `<tr><td>${esc(BTI.BY_ID[id] ? BTI.BY_ID[id].f : id)}</td><td>${esc(u)}</td><td class="mini">${esc(BTI.units.internal(id))}</td><td>${f}</td><td><input type="number" step="any" data-uf="${id}|${esc(u)}" value="${o != null ? o : ""}" placeholder="default" style="width:110px" ${canCfg() ? "" : "disabled"}></td></tr>`).join("")}</tbody></table></div></div>`;
      $$("[data-uf]", b).forEach(i => i.onchange = () => { if (!canCfg()) return deny(); const o = BTI.store.get("unitFactors", {}), v = parseFloat(i.value); if (Number.isFinite(v) && v > 0) o[i.dataset.uf] = v; else delete o[i.dataset.uf]; BTI.store.set("unitFactors", o); BTI.audit("unitFactor.edit", i.dataset.uf + "=" + i.value); });
    },
    grades(b, redo) {
      const g = BTI.morphGrades();
      b.innerHTML = `<div class="card"><h3 class="card-title">Morphology grading scale</h3><p class="mini">The grade labels offered in Manual morphology. Align them with your laboratory's validated grading criteria. The microscopy protocol of each finding (grade only, count + fields, ICSH schistocyte count, NRBC per 100 WBC, lobe assessment, distribution) is defined in the morphology data and shown with its guidance on the Manual morphology page.</p>
        <div class="field"><label>Grades, lowest to highest (comma-separated; the first is “not seen”)<input id="grList" value="${esc(g.join(", "))}" ${canCfg() ? "" : "disabled"}></label></div><div class="row" style="gap:8px"><button class="btn primary" id="grSave" ${canCfg() ? "" : "disabled"}>Save</button><button class="btn ghost" id="grReset" ${canCfg() ? "" : "disabled"}>Reset to default</button></div></div>`;
      $("#grSave", b).onclick = () => { if (!canCfg()) return deny(); const l = $("#grList", b).value.split(",").map(s => s.trim()).filter(Boolean); if (l.length < 2) return toast("Give at least two grades.", true); BTI.store.set("morphGrades", l); BTI.audit("morphGrades.edit", l.join("|")); toast("Saved."); };
      $("#grReset", b).onclick = () => { if (!canCfg()) return deny(); BTI.store.del("morphGrades"); BTI.audit("morphGrades.reset", ""); redo(); };
    },
    audit(b, redo) {
      const q = T.ad.auditQ.toLowerCase(), log = BTI.store.get("audit", []).slice().reverse().filter(x => !q || (x.action + " " + x.detail).toLowerCase().includes(q));
      b.innerHTML = `<div class="card"><div class="card-head"><h3 class="card-title">Audit log <span class="mini">(${log.length} entries, newest first; stored in this browser)</span></h3><div class="row" style="gap:8px"><input type="search" id="auQ" placeholder="Filter…" value="${esc(T.ad.auditQ)}"><button class="btn sm" id="auX">Export CSV</button></div></div>
        <div class="table-wrap" style="max-height:480px;overflow:auto"><table class="tbl"><thead><tr><th>When</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead><tbody>${log.slice(0, 400).map(x => `<tr><td class="mini">${dt(x.ts)}</td><td>${esc(BTI.ROLES[x.role] || x.role)}</td><td><code>${esc(x.action)}</code></td><td class="mini">${esc(x.detail)}</td></tr>`).join("") || `<tr><td colspan="4" class="mini">No entries.</td></tr>`}</tbody></table></div></div>`;
      $("#auQ", b).onchange = e => { T.ad.auditQ = e.target.value; redo(); };
      $("#auX", b).onclick = () => U().download("audit-log.csv", "time,role,action,detail\n" + log.map(x => [new Date(x.ts).toISOString(), x.role, x.action, x.detail].map(csvCell).join(",")).join("\n"), "text/csv");
    },
    backup(b, redo) {
      b.innerHTML = `<div class="card"><h3 class="card-title">Configuration backup &amp; restore</h3><p class="mini">Exports reference sets, formula collections, interpretation rules, age bands, unit factors, grading criteria, limits and appearance. API keys and patient records are <b>never</b> included.</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" id="bkOut">Download configuration</button><label class="btn">Restore from file…<input type="file" id="bkIn" accept=".json,application/json" hidden></label></div><div id="bkMsg" class="mini" style="margin-top:8px"></div></div>`;
      $("#bkOut", b).onclick = () => { const s = JSON.parse(JSON.stringify(BTI.settings)); delete s.ai.key; if (s.middleware) { delete s.middleware.authValue; } const cfg = { app: "Blood Test Insight", kind: "config", version: BTI.VERSION, exported: new Date().toISOString(), settings: s, refSets: BTI.store.get("refSets", []), formulas: BTI.store.get("formulas", null), ageBands: BTI.store.get("ageBands", null), rulesCfg: BTI.store.get("rulesCfg", {}), unitFactors: BTI.store.get("unitFactors", {}), morphGrades: BTI.store.get("morphGrades", null) }; U().download("blood-test-insight-config.json", JSON.stringify(cfg, null, 2)); BTI.audit("config.export", ""); };
      $("#bkIn", b).onchange = async e => {
        const f = e.target.files[0]; if (!f) return; if (!canCfg()) return deny();
        try { const c = JSON.parse(await f.text()); if (c.kind !== "config" || !c.settings) throw new Error("This is not a Blood Test Insight configuration file."); if (!confirm("Replace the current configuration (reference sets, formulas, rules, limits, appearance) with the file's contents?")) return;
          const cur = BTI.settings; Object.assign(cur, c.settings, { ai: Object.assign({}, c.settings.ai, { key: cur.ai.key }), middleware: Object.assign({}, c.settings.middleware, { authValue: (cur.middleware || {}).authValue }) }); BTI.saveSettings();
          [["refSets", c.refSets], ["formulas", c.formulas], ["ageBands", c.ageBands], ["rulesCfg", c.rulesCfg], ["unitFactors", c.unitFactors], ["morphGrades", c.morphGrades]].forEach(([k, v]) => { if (v == null) BTI.store.del(k); else BTI.store.set(k, v); });
          BTI.refs.invalidate(); BTI.audit("config.import", f.name); $("#bkMsg", b).textContent = "Configuration restored. Reloading…"; setTimeout(() => location.reload(), 700);
        } catch (x) { $("#bkMsg", b).textContent = "Could not restore: " + x.message; }
      };
    },
    access(b, redo) {
      const nrec = BTI.db.all().length;
      b.innerHTML = `<div class="grid g2"><div class="card"><h3 class="card-title">Role (UI level)</h3><select id="roleSel" aria-label="Role">${Object.entries(BTI.ROLES).map(([k, v]) => `<option value="${k}" ${BTI.settings.role === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
        <p class="mini" style="margin-top:6px">Viewer: read-only. Technologist: enter, import, morphology, review, report. Administrator: also configuration and deletion. This only changes what the interface allows in this browser.</p></div>
        <div class="card"><h3 class="card-title">Local data</h3><p class="mini">${nrec} analysis record(s) are stored in this browser. Demonstration use: synthetic data only — do not enter real patient information in a public static deployment.</p>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="dataOut">Export all records (JSON)</button><button class="btn ghost" id="dataDel" ${BTI.can("delete") ? "" : "disabled"}>Delete all records…</button></div></div></div>
        <div class="card"><h3 class="card-title">Interface language</h3><p class="mini">The interface and reports are in English only at present. Multi-language support is on the roadmap and is not implemented.</p></div>`;
      $("#roleSel", b).onchange = e => { BTI.settings.role = e.target.value; BTI.saveSettings(); BTI.audit("role.change", e.target.value); redo(); };
      $("#dataOut", b).onclick = () => { U().download("blood-test-insight-records.json", JSON.stringify({ app: "Blood Test Insight", exported: new Date().toISOString(), records: BTI.db.all() }, null, 2)); BTI.audit("records.export", nrec); };
      $("#dataDel", b).onclick = () => { if (!BTI.can("delete")) return deny(); if (!confirm("Permanently delete ALL analysis records and import batches stored in this browser?")) return; BTI.db._save([]); BTI.store.set("importBatches", []); BTI.audit("records.deleteAll", nrec); redo(); };
    }
  };
  BTI.registerPage("admin", "Administration", admin);
})(typeof window !== "undefined" ? window : globalThis);
