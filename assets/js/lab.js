/* Laboratory tools: favourites, Engine Sandbox, Laboratory Profile Manager, Evidence & Knowledge Centre, offline cache.
   Everything is local bookkeeping. Nothing here validates a formula, range or model; it records who reviewed what, and lets you compare before you activate. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const toast = m => (BTI.toast ? BTI.toast(m) : null);

  /* ---------------- favourites ---------------- */
  BTI.favourites = {
    list: () => BTI.store.get("favourites", []),
    has(k) { return this.list().includes(k); },
    toggle(k) { const l = this.list(), i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else l.push(k); BTI.store.set("favourites", l); return i < 0; }
  };

  /* ---------------- laboratory profiles ---------------- */
  const STORES = ["refSets", "formulas", "ageBands", "rulesCfg", "unitFactors", "morphGrades", "analyzers", "aliases", "qcRules"];
  const SETTING_KEYS = ["refs", "integrations", "limits"];
  BTI.labProfiles = {
    snapshot() {
      const stores = {}; STORES.forEach(k => { stores[k] = BTI.store.get(k, null); });
      const settings = {}; SETTING_KEYS.forEach(k => { if (BTI.settings[k] !== undefined) settings[k] = JSON.parse(JSON.stringify(BTI.settings[k])); });
      return { kind: "labprofile-bundle", software: BTI.VERSION, stores, settings };
    },
    /* Strict check of a bundle before it is saved or applied. Returns { errors, warnings }. */
    validate(b) {
      const errors = [], warnings = [];
      if (!b || typeof b !== "object" || Array.isArray(b)) return { errors: ["Not a laboratory profile bundle."], warnings };
      if (b.kind !== "labprofile-bundle") errors.push("Wrong file kind (expected a laboratory profile bundle).");
      if (!b.stores || typeof b.stores !== "object" || Array.isArray(b.stores)) errors.push("The profile has no configuration section.");
      else Object.keys(b.stores).forEach(k => { if (!STORES.includes(k)) errors.push("Unknown configuration section: " + k.slice(0, 40)); else { const v = b.stores[k]; if (v !== null && typeof v !== "object") errors.push("Section " + k + " has the wrong type."); } });
      if (b.settings !== undefined) { if (!b.settings || typeof b.settings !== "object" || Array.isArray(b.settings)) errors.push("The profile settings section is malformed."); else Object.keys(b.settings).forEach(k => { if (!SETTING_KEYS.includes(k)) errors.push("Unknown setting: " + k.slice(0, 40)); else if (b.settings[k] === null || typeof b.settings[k] !== "object") errors.push("Setting " + k + " has the wrong type."); }); }
      let size = 0; try { size = JSON.stringify(b).length; } catch (e) { errors.push("The profile cannot be read."); }
      if (size > 5e6) errors.push("The profile is larger than 5 MB.");
      if (!b.software) warnings.push("The profile does not say which software version made it.");
      else if (String(b.software).split(".")[0] !== String(BTI.VERSION).split(".")[0]) warnings.push("It was made by version " + b.software + " (this is " + BTI.VERSION + "); check it after applying.");
      return { errors, warnings };
    },
    /* What applying would do, section by section. Sections absent from the bundle are left unchanged. */
    preview(b) {
      const rows = []; const cnt = v => Array.isArray(v) ? v.length + " item(s)" : v && typeof v === "object" ? Object.keys(v).length + " entr(ies)" : "empty";
      STORES.forEach(k => { if (!b.stores || b.stores[k] === undefined) return; const cur = BTI.store.get(k, null), nw = b.stores[k]; rows.push({ section: k, now: cnt(cur), next: nw === null ? "cleared (reset to built-in)" : cnt(nw), change: JSON.stringify(cur) !== JSON.stringify(nw) }); });
      SETTING_KEYS.forEach(k => { if (b.settings && b.settings[k] !== undefined) rows.push({ section: "settings." + k, now: "current", next: "replaced", change: JSON.stringify(BTI.settings[k]) !== JSON.stringify(b.settings[k]) }); });
      return rows;
    },
    apply(b, label) {
      const v = this.validate(b); if (v.errors.length) throw new Error(v.errors[0]);
      BTI.store.set("labProfileBackup", { at: new Date().toISOString(), before: label || "profile apply", bundle: this.snapshot() }); /* automatic restore point */
      STORES.forEach(k => { const x = b.stores[k]; if (x === undefined) return; if (x === null) BTI.store.del(k); else BTI.store.set(k, x); });
      SETTING_KEYS.forEach(k => { if (b.settings && b.settings[k] !== undefined) BTI.settings[k] = JSON.parse(JSON.stringify(b.settings[k])); });
      BTI.saveSettings(); if (BTI.refs && BTI.refs.invalidate) BTI.refs.invalidate();
    },
    backup: () => BTI.store.get("labProfileBackup", null),
    rollback() { const bk = this.backup(); if (!bk) throw new Error("There is no restore point."); const cur = this.snapshot(); this.apply(bk.bundle, "rollback"); BTI.store.set("labProfileBackup", { at: new Date().toISOString(), before: "rollback (undo available)", bundle: cur }); },
    list: () => BTI.store.get("labProfiles", []),
    save(name, note) {
      const l = this.list(), p = { id: "lp" + Date.now().toString(36), name: String(name).trim(), note: note || "", created: new Date().toISOString(), by: BTI.settings.role || "", bundle: this.snapshot() };
      if (!p.name) throw new Error("Give the profile a name."); l.push(p); BTI.store.set("labProfiles", l); BTI.audit("labprofile.save", p.name); return p;
    },
    update(id) { const l = this.list(), p = l.find(x => x.id === id); if (!p) return; p.bundle = this.snapshot(); p.updated = new Date().toISOString(); BTI.store.set("labProfiles", l); BTI.audit("labprofile.update", p.name); },
    remove(id) { const l = this.list(), p = l.find(x => x.id === id); BTI.store.set("labProfiles", l.filter(x => x.id !== id)); if (p) BTI.audit("labprofile.delete", p.name); }
  };

  function profilesPage(el) {
    const l = BTI.labProfiles.list(), act = BTI.store.get("labProfileActive", ""), can = BTI.can("config");
    el.innerHTML = `<div class="card"><h2 class="card-title">Laboratory profiles</h2><p class="mini">A profile is a named bundle of one laboratory's settings: reference sets and ranges, units, formula library, interpretation rules, analyser mappings, aliases, QC rules, age bands, morphology grading and engine switches. Patient records and API keys are never included. Applying a profile replaces the current configuration (it reloads the page). Imported profiles are never activated automatically.</p>
      ${can ? "" : '<div class="alert warn"><b>View only</b>Applying or saving profiles needs the administrator role.</div>'}
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="mini">Name<input id="lpName" placeholder="e.g. Main lab, Sysmex XN"></label><label class="mini">Note<input id="lpNote" placeholder="what is different about it" style="min-width:240px"></label><button class="btn primary" id="lpSave" ${can ? "" : "disabled"}>Save current configuration as profile</button><label class="btn">Import profile…<input type="file" id="lpIn" accept=".json" hidden></label>${BTI.labProfiles.backup() ? `<button class="btn" id="lpUndo" ${can ? "" : "disabled"}>Restore previous configuration (${esc(BTI.labProfiles.backup().at.slice(0, 16).replace("T", " "))})</button>` : ""}</div><div class="mini" id="lpMsg" style="margin-top:6px"></div></div>
    <div class="card"><h3 class="card-title">Saved profiles</h3>${l.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Note</th><th>Saved</th><th>Contains</th><th></th></tr></thead><tbody>${l.map(p => { const s = p.bundle.stores || {}; const n = k => Array.isArray(s[k]) ? s[k].length : s[k] ? Object.keys(s[k]).length : 0; return `<tr><td><b>${esc(p.name)}</b>${p.id === act ? ' <span class="tag s-ok">last applied</span>' : ""}</td><td>${esc(p.note)}</td><td>${esc((p.updated || p.created || "").slice(0, 10))}</td><td class="mini">${n("refSets")} ref sets · ${n("formulas")} formula edits · ${n("analyzers")} analysers · ${n("aliases")} aliases</td><td class="row" style="gap:4px"><button class="btn sm" data-lp="apply|${p.id}" ${can ? "" : "disabled"}>Apply</button><button class="btn sm ghost" data-lp="upd|${p.id}" ${can ? "" : "disabled"}>Update from current</button><button class="btn sm ghost" data-lp="exp|${p.id}">Export</button><button class="btn sm ghost" data-lp="del|${p.id}" ${can ? "" : "disabled"}>Delete</button></td></tr>`; }).join("")}</tbody></table></div>` : '<p class="mini">No profiles saved yet.</p>'}</div>`;
    const msg = t => { $("#lpMsg", el).textContent = t; };
    $("#lpSave", el).onclick = () => { try { BTI.labProfiles.save($("#lpName", el).value, $("#lpNote", el).value); profilesPage(el); } catch (e) { msg(e.message); } };
    const un = $("#lpUndo", el); if (un) un.onclick = () => { if (!BTI.can("config") || !confirm("Restore the configuration saved before the last change? (You can undo this too.)")) return; try { BTI.labProfiles.rollback(); BTI.audit("labprofile.rollback", ""); msg("Restored. Reloading…"); setTimeout(() => location.reload(), 600); } catch (e) { msg(e.message); } };
    $("#lpIn", el).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const j = JSON.parse(await f.text()); if (j.kind !== "labprofile" || !j.profile || !j.profile.bundle) throw new Error("Not a laboratory profile file."); const vv = BTI.labProfiles.validate(j.profile.bundle); if (vv.errors.length) throw new Error(vv.errors.slice(0, 3).join(" ")); const l2 = BTI.labProfiles.list(); l2.push(Object.assign({}, j.profile, { id: "lp" + Date.now().toString(36), note: (j.profile.note || "") + " (imported, not applied)" })); BTI.store.set("labProfiles", l2); BTI.audit("labprofile.import", j.profile.name); profilesPage(el); } catch (x) { msg("Could not import: " + x.message); } };
    el.querySelectorAll("[data-lp]").forEach(b => b.onclick = () => {
      const [a, id] = b.dataset.lp.split("|"), p = BTI.labProfiles.list().find(x => x.id === id); if (!p) return;
      if (a === "apply") { if (!BTI.can("config")) return; const vv = BTI.labProfiles.validate(p.bundle); if (vv.errors.length) { msg("Cannot apply: " + vv.errors[0]); return; } const pv = BTI.labProfiles.preview(p.bundle), ch = pv.filter(r => r.change); if (!confirm(`Apply "${p.name}"?\n\n${ch.length ? ch.map(r => "• " + r.section + ": " + r.now + " → " + r.next).join("\n") : "No section would change."}\n\nSections not in the profile stay as they are. Patient records are not changed. A restore point is saved so you can undo this.${vv.warnings.length ? "\n\nWarning: " + vv.warnings.join(" ") : ""}`)) return; BTI.labProfiles.apply(p.bundle, "apply " + p.name); BTI.store.set("labProfileActive", id); BTI.audit("labprofile.apply", p.name); msg("Applied. Reloading…"); setTimeout(() => location.reload(), 600); }
      else if (a === "upd") { if (confirm(`Overwrite "${p.name}" with the current configuration?`)) { BTI.labProfiles.update(id); profilesPage(el); } }
      else if (a === "exp") BTI.util.download("labprofile_" + p.name.replace(/\W+/g, "_") + ".json", JSON.stringify({ kind: "labprofile", exported: new Date().toISOString(), software: BTI.VERSION, profile: p }, null, 1), "application/json");
      else if (a === "del") { if (confirm(`Delete profile "${p.name}"?`)) { BTI.labProfiles.remove(id); profilesPage(el); } }
    });
  }

  /* ---------------- sandbox ---------------- */
  BTI.sandbox = {
    parseCases(text) {
      return String(text || "").split(/\n+/).map(l => l.trim()).filter(Boolean).map((l, i) => {
        const m = l.match(/^([^:=]+):\s*(.*)$/), name = m ? m[1].trim() : "case " + (i + 1), body = m ? m[2] : l, vars = {};
        body.split(/[,;]\s*/).forEach(kv => { const x = kv.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(-?[\d.]+(?:e-?\d+)?)\s*$/i); if (x) vars[x[1]] = parseFloat(x[2]); });
        return { name, vars };
      });
    },
    evalFormula(expr, validity, vars) {
      try { const v = BTI.formulas.evaluate(expr, vars); let ok = true; if (validity) { const r = BTI.formulas.evaluate(validity, vars); ok = !(r === 0 || r === false); if (Number.isNaN(r)) ok = null; } return { v, ok, err: "" }; } catch (e) { return { v: NaN, ok: null, err: e.message }; }
    },
    compareFormula(oldF, newExpr, cases) {
      return cases.map(c => { const a = this.evalFormula(oldF.expr, oldF.validity, c.vars), b = this.evalFormula(newExpr, oldF.validity, c.vars); const same = (Number.isNaN(a.v) && Number.isNaN(b.v)) || Math.abs(a.v - b.v) < 1e-9; return { name: c.name, old: a, now: b, changed: !same }; });
    },
    flag(v, lo, hi) { return v == null || isNaN(v) ? "—" : v < lo ? "L" : v > hi ? "H" : "N"; },
    compareRange(oldR, newR, values) { return values.map(v => { const a = this.flag(v, oldR[0], oldR[1]), b = this.flag(v, newR[0], newR[1]); return { v, old: a, now: b, changed: a !== b }; }); }
  };
  const SB = { fid: "mentzer", expr: null, cases: "typical: mcv=68, rbc=5.2, hb=10.5\nthalassaemia-like: mcv=62, rbc=6.1, hb=10.8\nnormal: mcv=88, rbc=4.7, hb=14.2\nmissing RBC: mcv=70, hb=11", pid: "hb", sex: "F", age: 30, lo: "", hi: "", vals: "" };
  function sandboxPage(el) {
    const lib = BTI.formulas.library(), f = lib.find(x => x.id === SB.fid) || lib[0]; if (SB.expr == null) SB.expr = f.expr;
    const params = BTI.PARAMS.filter(p => p.id), p = BTI.BY_ID[SB.pid] || params[0];
    let cur = null; try { cur = BTI.refs.lookup(p, SB.sex, +SB.age); } catch (e) { }
    const curR = cur && cur.range ? cur.range : null;
    const cases = BTI.sandbox.parseCases(SB.cases), cmp = BTI.sandbox.compareFormula(f, SB.expr, cases), errs = BTI.formulas.validate({ id: f.id, expr: SB.expr, validity: f.validity });
    const lo = SB.lo === "" ? (curR ? curR[0] : NaN) : +SB.lo, hi = SB.hi === "" ? (curR ? curR[1] : NaN) : +SB.hi;
    const vals = String(SB.vals || "").split(/[,\s]+/).filter(Boolean).map(Number).filter(x => !isNaN(x));
    const rc = curR && !isNaN(lo) && !isNaN(hi) ? BTI.sandbox.compareRange(curR, [lo, hi], vals) : [];
    const fmt = x => (typeof x === "number" && isFinite(x) ? +x.toFixed(4) : "—");
    el.innerHTML = `<div class="card"><h2 class="card-title">Engine Sandbox</h2><p class="mini">Try a changed formula or reference interval on example cases and see old and new results side by side before anything is activated. Nothing here changes your data. Example cases are synthetic.</p></div>
    <div class="card"><h3 class="card-title">Formula</h3><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="mini">Start from<select id="sbF">${lib.map(x => `<option value="${esc(x.id)}" ${x.id === f.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label><label class="mini" style="flex:1;min-width:260px">Candidate expression<input id="sbE" value="${esc(SB.expr)}" style="width:100%;font-family:monospace"></label></div>
      <p class="mini">Current: <code>${esc(f.expr)}</code>${f.validity ? ` · valid when <code>${esc(f.validity)}</code>` : ""} · v${esc(f.version || 1)}</p>
      ${errs.length ? `<div class="alert crit"><b>Candidate is not valid</b>${esc(errs.join(" "))}</div>` : ""}
      <label class="mini">Cases (one per line: <code>name: key=value, key=value</code>)<textarea id="sbC" rows="5" style="width:100%;font-family:monospace">${esc(SB.cases)}</textarea></label>
      <div class="table-wrap"><table><thead><tr><th>Case</th><th>Current</th><th>Candidate</th><th>Valid now / candidate</th><th>Changed</th></tr></thead><tbody>${cmp.map(r => `<tr><td>${esc(r.name)}</td><td>${r.old.err ? "error" : fmt(r.old.v)}</td><td>${r.now.err ? esc(r.now.err) : fmt(r.now.v)}</td><td>${r.old.ok == null ? "missing" : r.old.ok ? "yes" : "no"} / ${r.now.ok == null ? "missing" : r.now.ok ? "yes" : "no"}</td><td>${r.changed ? '<span class="tag s-mild">changed</span>' : "same"}</td></tr>`).join("")}</tbody></table></div>
      <p class="mini">${cmp.filter(r => r.changed).length} of ${cmp.length} cases change. Missing inputs show as "—".</p>
      <div class="row" style="gap:8px"><button class="btn primary" id="sbAct" ${errs.length || !BTI.can("config") || SB.expr === f.expr ? "disabled" : ""}>Activate candidate (administrator)</button><span class="mini">Saves a new version in the Formula manager with this comparison recorded; the previous version stays in its history and can be restored.</span></div></div>
    <div class="card"><h3 class="card-title">Reference interval</h3><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="mini">Test<select id="sbP">${params.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? "selected" : ""}>${esc(x.name || x.id)}</option>`).join("")}</select></label><label class="mini">Sex<select id="sbS"><option ${SB.sex === "F" ? "selected" : ""}>F</option><option ${SB.sex === "M" ? "selected" : ""}>M</option></select></label><label class="mini">Age (years)<input id="sbA" type="number" min="0" max="120" value="${esc(SB.age)}" style="width:80px"></label>
      <label class="mini">Candidate low<input id="sbLo" type="number" step="any" value="${SB.lo === "" ? "" : esc(SB.lo)}" placeholder="${curR ? curR[0] : ""}" style="width:90px"></label><label class="mini">Candidate high<input id="sbHi" type="number" step="any" value="${SB.hi === "" ? "" : esc(SB.hi)}" placeholder="${curR ? curR[1] : ""}" style="width:90px"></label></div>
      <p class="mini">${curR ? `Current interval for these inputs: <b>${curR[0]} – ${curR[1]}</b> (${esc(cur.source || "")})` : "No current interval is selected for these inputs (reference profile not set, or none available). Enter candidate limits; the comparison needs a current interval."}</p>
      <label class="mini">Values to test (comma or space separated)<input id="sbV" value="${esc(SB.vals)}" style="width:100%" placeholder="e.g. 11.5 12 12.5 13 15.6"></label>
      ${rc.length ? `<div class="table-wrap"><table><thead><tr><th>Value</th><th>Current flag</th><th>Candidate flag</th><th>Changed</th></tr></thead><tbody>${rc.map(r => `<tr><td>${r.v}</td><td>${r.old}</td><td>${r.now}</td><td>${r.changed ? '<span class="tag s-mild">changed</span>' : "same"}</td></tr>`).join("")}</tbody></table></div><p class="mini">${rc.filter(r => r.changed).length} of ${rc.length} values change flag. To use the new interval, add it in Reference library as a reference set with its source and validation status.</p>` : ""}</div>`;
    const rer = () => sandboxPage(el);
    $("#sbF", el).onchange = e => { SB.fid = e.target.value; SB.expr = null; rer(); };
    $("#sbE", el).onchange = e => { SB.expr = e.target.value; rer(); };
    $("#sbC", el).onchange = e => { SB.cases = e.target.value; rer(); };
    $("#sbP", el).onchange = e => { SB.pid = e.target.value; SB.lo = ""; SB.hi = ""; rer(); };
    $("#sbS", el).onchange = e => { SB.sex = e.target.value; rer(); };
    $("#sbA", el).onchange = e => { SB.age = e.target.value; rer(); };
    $("#sbLo", el).onchange = e => { SB.lo = e.target.value; rer(); }; $("#sbHi", el).onchange = e => { SB.hi = e.target.value; rer(); };
    $("#sbV", el).onchange = e => { SB.vals = e.target.value; rer(); };
    $("#sbAct", el).onclick = () => { if (!confirm("Activate this formula as a new version?")) return; BTI.formulas.save(Object.assign({}, f, { expr: SB.expr }), `sandbox: ${cmp.filter(r => r.changed).length}/${cmp.length} example cases changed`); SB.expr = null; toast("New formula version saved."); rer(); };
  }

  /* ---------------- evidence & knowledge centre ---------------- */
  const STATUS = ["not reviewed", "in review", "approved", "retired"];
  BTI.evidence = {
    all: () => BTI.store.get("evidence", {}),
    get(key) { return Object.assign({ status: "not reviewed", reviewer: "", reviewedAt: "", validation: "", limitations: "" }, this.all()[key] || {}); },
    set(key, patch) { const a = this.all(); a[key] = Object.assign(this.get(key), patch); BTI.store.set("evidence", a); BTI.audit("evidence." + (patch.status || "edit"), key + (patch.status ? " → " + patch.status : "")); },
    items() {
      const out = [];
      try { BTI.formulas.library().forEach(f => out.push({ key: "formula:" + f.id, type: "Formula", name: f.name, version: "v" + (f.version || 1), source: f.source || "", extra: f.enabled === false ? "disabled" : "" })); } catch (e) { }
      try { const ir = BTI.refs.internalSet(); out.push({ key: "refset:internal", type: "Reference set", name: ir.name || "Internal reference library", version: ir.version || "", source: ir.source || "", extra: "illustrative, not validated" }); BTI.refs.userSets().forEach(s => out.push({ key: "refset:" + s.id, type: "Reference set", name: s.name, version: s.version || "", source: s.source || "", extra: s.validated === "yes" ? "marked laboratory-validated" : "not marked validated" })); } catch (e) { }
      out.push({ key: "rules:internal", type: "Rule set", name: "Interpretation and pattern rules", version: BTI.VERSION, source: "Internal rules with per-rule citations", extra: (BTI.store.get("rulesReview", null) || {}).by ? "review sign-off recorded" : "no sign-off" });
      BTI.store.get("modelVersions", []).forEach(m => out.push({ key: "model:ml:" + (m.n || m.version || m.ts), type: "ML model", name: "Numeric model " + (m.label || m.algo || ""), version: "v" + (m.n || m.version || ""), source: "trained in this browser", extra: m.approved ? "approved in ML page" : "candidate" }));
      BTI.store.get("imageModels", []).forEach((m, i) => out.push({ key: "model:img:" + i, type: "Image model", name: m.name || m.model || "Image model", version: m.version || "", source: m.url || "model server", extra: "stated: " + (m.status || "unknown") }));
      return out;
    },
    refs: () => BTI.store.get("knowledge", [])
  };
  const EV = { tab: "items", filter: "all", q: "" };
  function evidencePage(el) {
    const items = BTI.evidence.items().filter(x => (EV.filter === "all" || x.type === EV.filter) && (!EV.q || (x.name + " " + x.source).toLowerCase().includes(EV.q.toLowerCase())));
    const recs = BTI.evidence.all(), approved = BTI.evidence.items().filter(x => BTI.evidence.get(x.key).status === "approved").length, total = BTI.evidence.items().length, kn = BTI.evidence.refs(), adm = BTI.can("config"), canE = BTI.can("enter");
    const types = ["all"].concat(Array.from(new Set(BTI.evidence.items().map(x => x.type))));
    el.innerHTML = `<div class="card"><h2 class="card-title">Evidence &amp; Knowledge Centre</h2><p class="mini">One place to record, for every formula, reference set, rule set and model: its source, validation status, who reviewed it and when, and its known limitations. Approval is a record that a named person reviewed it; this software does not validate anything itself. ${approved} of ${total} items are marked approved.</p>
      <div class="row" style="gap:6px"><button class="btn sm ${EV.tab === "items" ? "primary" : ""}" data-t="items">Evidence register</button><button class="btn sm ${EV.tab === "lib" ? "primary" : ""}" data-t="lib">Knowledge library (${kn.length})</button></div></div>
    ${EV.tab === "items" ? `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="mini">Type<select id="evT">${types.map(t => `<option ${t === EV.filter ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label class="mini">Search<input id="evQ" value="${esc(EV.q)}"></label><button class="btn sm" id="evCsv">Export CSV</button></div>
      <div class="table-wrap"><table><thead><tr><th>Type</th><th>Item</th><th>Version</th><th>Source</th><th>Status</th><th>Reviewer</th><th>Last reviewed</th><th>Validation note</th><th>Known limitations</th></tr></thead><tbody>${items.map(x => { const r = BTI.evidence.get(x.key); return `<tr><td>${esc(x.type)}</td><td><b>${esc(x.name)}</b><div class="mini">${esc(x.extra)}</div></td><td>${esc(x.version)}</td><td class="mini">${esc(x.source)}</td>
        <td><select data-ev="${esc(x.key)}|status" ${canE ? "" : "disabled"}>${STATUS.map(s => `<option ${r.status === s ? "selected" : ""} ${s === "approved" && !adm ? "disabled" : ""}>${s}</option>`).join("")}</select></td>
        <td><input data-ev="${esc(x.key)}|reviewer" value="${esc(r.reviewer)}" style="width:110px" ${canE ? "" : "disabled"}></td><td>${esc(r.reviewedAt)}</td>
        <td><input data-ev="${esc(x.key)}|validation" value="${esc(r.validation)}" style="width:170px" ${canE ? "" : "disabled"}></td><td><input data-ev="${esc(x.key)}|limitations" value="${esc(r.limitations)}" style="width:200px" ${canE ? "" : "disabled"}></td></tr>`; }).join("") || '<tr><td colspan="9" class="mini">Nothing matches.</td></tr>'}</tbody></table></div>
      <p class="mini">Setting a status needs a reviewer name; "approved" needs the administrator role. Every change is written to the audit log.</p></div>`
    : `<div class="card"><h3 class="card-title">Knowledge library</h3><p class="mini">Guidelines, papers, SOPs, manuals and textbooks your laboratory relies on. The AI is told only what you pass it; it does not read this library.</p>
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:end"><label class="mini">Title<input id="kT" style="min-width:220px"></label><label class="mini">Type<select id="kY"><option>Guideline</option><option>Paper</option><option>SOP</option><option>Analyser manual</option><option>Textbook</option><option>Other</option></select></label><label class="mini">Citation<input id="kC" style="min-width:220px"></label><label class="mini">URL<input id="kU"></label><label class="mini">Version<input id="kV" style="width:70px"></label><label class="mini">Published<input id="kD" type="date"></label><label class="mini">Next review<input id="kR" type="date"></label><button class="btn primary" id="kAdd" ${canE ? "" : "disabled"}>Add</button></div>
      <div class="table-wrap"><table><thead><tr><th>Title</th><th>Type</th><th>Citation</th><th>Version</th><th>Published</th><th>Next review</th><th>Status</th><th></th></tr></thead><tbody>${kn.map((k, i) => `<tr><td>${k.url ? `<a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(k.title)}</a>` : esc(k.title)}</td><td>${esc(k.type)}</td><td class="mini">${esc(k.citation)}</td><td>${esc(k.version)}</td><td>${esc(k.date)}</td><td>${esc(k.review)}${k.review && k.review < new Date().toISOString().slice(0, 10) ? ' <span class="tag s-mild">overdue</span>' : ""}</td><td><select data-ks="${i}" ${adm ? "" : "disabled"}>${STATUS.map(s => `<option ${k.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td><td><button class="btn sm ghost" data-kd="${i}" ${canE ? "" : "disabled"}>Remove</button></td></tr>`).join("") || '<tr><td colspan="8" class="mini">No references yet.</td></tr>'}</tbody></table></div></div>`}`;
    el.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { EV.tab = b.dataset.t; evidencePage(el); });
    const evT = $("#evT", el); if (evT) { evT.onchange = () => { EV.filter = evT.value; evidencePage(el); }; $("#evQ", el).onchange = e => { EV.q = e.target.value; evidencePage(el); };
      $("#evCsv", el).onclick = () => { const rows = [["type", "item", "version", "source", "status", "reviewer", "last_reviewed", "validation_note", "known_limitations"]].concat(BTI.evidence.items().map(x => { const r = BTI.evidence.get(x.key); return [x.type, x.name, x.version, x.source, r.status, r.reviewer, r.reviewedAt, r.validation, r.limitations]; })); BTI.util.download("evidence_register.csv", rows.map(r => r.map(c => '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"').join(",")).join("\n"), "text/csv"); }; }
    el.querySelectorAll("[data-ev]").forEach(i => i.onchange = () => {
      const [key, f] = i.dataset.ev.split("|"), cur = BTI.evidence.get(key);
      if (f === "status") { const reviewer = cur.reviewer || (prompt("Reviewer name for this status change:") || "").trim(); if (!reviewer) { evidencePage(el); return; } BTI.evidence.set(key, { status: i.value, reviewer, reviewedAt: new Date().toISOString().slice(0, 10) }); }
      else BTI.evidence.set(key, { [f]: i.value });
      evidencePage(el);
    });
    const ka = $("#kAdd", el); if (ka) ka.onclick = () => { const t = $("#kT", el).value.trim(); if (!t) return; const l = BTI.evidence.refs(); l.push({ title: t, type: $("#kY", el).value, citation: $("#kC", el).value, url: /^https?:\/\//i.test($("#kU", el).value) ? $("#kU", el).value : "", version: $("#kV", el).value, date: $("#kD", el).value, review: $("#kR", el).value, status: "not reviewed" }); BTI.store.set("knowledge", l); BTI.audit("knowledge.add", t); evidencePage(el); };
    el.querySelectorAll("[data-kd]").forEach(b => b.onclick = () => { const l = BTI.evidence.refs(); const [x] = l.splice(+b.dataset.kd, 1); BTI.store.set("knowledge", l); BTI.audit("knowledge.remove", x && x.title); evidencePage(el); });
    el.querySelectorAll("[data-ks]").forEach(s => s.onchange = () => { const l = BTI.evidence.refs(); l[+s.dataset.ks].status = s.value; BTI.store.set("knowledge", l); BTI.audit("knowledge.status", l[+s.dataset.ks].title + " → " + s.value); });
  }

  /* ---------------- offline cache (only when served over http/https) ---------------- */
  try { if (typeof navigator !== "undefined" && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => { }); } catch (e) { }

  if (typeof document !== "undefined" && BTI.registerPage) {
    BTI.registerPage("sandbox", "Engine Sandbox", sandboxPage);
    BTI.registerPage("labprofiles", "Laboratory profiles", profilesPage);
    BTI.registerPage("evidence", "Evidence & Knowledge", evidencePage);
  }
})(typeof window !== "undefined" ? window : globalThis);
