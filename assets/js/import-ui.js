/* Batch import page: upload → extraction → validation → preview/edit → confirmation → import (history + rollback). */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI, $ = (s, r) => (r || document).querySelector(s);
  const S = { recs: [], errors: [], policy: "ask", busy: false, done: 0, total: 0, open: {}, nextId: 1 };
  const dt = ts => new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const ACCEPT = ".xls,.astm,.ast,.zip,.pdf,.xlsx,.csv,.tsv,.txt,.json,.xml,.hl7,.docx,.jpg,.jpeg,.png,.webp";
  let ctx = null;

  function revalidate() {
    const existing = BTI.db.all(); ctx = { policy: S.policy, existing, batchHashes: new Set() };
    /* batch-level patient conflicts: same ID with different name/sex inside this batch */
    S.recs.forEach(r => { r.batchConflict = null; });
    const seen = {}; S.recs.forEach(r => { const p = r.patient; if (!p.id) return; const s = seen[p.id]; if (!s) seen[p.id] = r; else { const nameDiff = p.name && s.patient.name && p.name.toLowerCase() !== s.patient.name.toLowerCase(), sexDiff = p.gender && s.patient.gender && p.gender !== s.patient.gender; if (nameDiff || sexDiff) { r.batchConflict = `ID ${p.id} appears in “${s.file}” with a different ${nameDiff ? "name" : "sex"}.`; } } });
    S.recs.forEach(r => { BTI.importer.validate(r, ctx); if (r.batchConflict && !r.matchConfirmed) r.errors.push(r.batchConflict + " Confirm it is the same patient or change the ID."); if (r.include === undefined) r.include = !r.errors.length && !r.duplicate; if (r.errors.length) r.include = false; });
  }
  async function processFiles(files) {
    if (S.busy) return; files = Array.from(files); if (!files.length) return;
    S.busy = true; S.done = 0; S.total = files.length; render();
    for (const f of files) {
      try {
        const recs = await BTI.importer.parseFile(f, p => { const b = $("#impBar"); if (b) b.style.width = Math.round((S.done + p) / S.total * 100) + "%"; });
        if (!recs.length) S.errors.push({ file: f.name, msg: "No laboratory results or patient information could be found in this file." });
        recs.forEach(r => { r.uid = S.nextId++; S.recs.push(r); });
      } catch (e) { S.errors.push({ file: f.name, msg: String(e.message || e) }); }
      S.done++; const b = $("#impBar"); if (b) b.style.width = Math.round(S.done / S.total * 100) + "%"; const t = $("#impProg"); if (t) t.textContent = `${S.done} / ${S.total} files`;
      await new Promise(r => setTimeout(r, 0));
    }
    S.busy = false; revalidate(); render();
  }

  const flagHTML = fl => fl.map(f => `<div class="mini" style="color:${f.t === "err" ? "var(--crit)" : "var(--warn)"}">${f.t === "err" ? "✖" : "⚠"} ${esc(f.m)}</div>`).join("");
  function recCard(r) {
    const p = r.patient, open = S.open[r.uid], ready = !r.errors.length, inc = ready && r.include;
    const unitSel = row => { const q = BTI.BY_ID[row.id], L = BTI.units.list(q.id); return `<select data-ru="${r.uid}|${r.rows.indexOf(row)}">${row.unitLabel ? "" : `<option value="">choose…</option>`}${L.map(u => `<option ${u === row.unitLabel ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>`; };
    const rows = r.rows.map((row, i) => { const q = BTI.BY_ID[row.id]; return `<tr class="${row.excluded ? "excl" : ""}"><td><select data-rp="${r.uid}|${i}">${BTI.PARAMS.map(x => `<option value="${x.id}" ${x.id === row.id ? "selected" : ""}>${esc(x.f)}</option>`).join("")}</select><div class="mini">as written: ${esc(row.rawName)}</div></td><td><input type="number" step="any" data-rv="${r.uid}|${i}" value="${Number.isFinite(row.raw) ? row.raw : ""}" style="width:90px"></td><td>${unitSel(row)}<div class="mini">${row.unitStr && !row.unitLabel ? "read: " + esc(row.unitStr) : ""}</div></td><td class="mini">${row.value != null ? fmt(row.value) + " " + esc(q.u) : "—"}</td><td><span class="pill ${row.confLevel === "high" ? "ok" : row.confLevel === "medium" ? "mute" : "warn"}" title="confidence ${row.conf}">${esc(row.confLevel || "—")}</span>${row.confLevel === "low" ? `<label class="mini"><input type="checkbox" data-rver="${r.uid}|${i}" ${row.verified ? "checked" : ""}> verified</label>` : ""}</td><td>${flagHTML(row.flags)}</td><td><label class="mini"><input type="checkbox" data-rx="${r.uid}|${i}" ${row.excluded ? "checked" : ""}> drop</label></td></tr>`; }).join("");
    return `<div class="card imp-card ${ready ? "" : "has-err"}" data-uid="${r.uid}"><div class="card-head"><div class="row" style="gap:10px"><input type="checkbox" data-rinc="${r.uid}" ${inc ? "checked" : ""} ${ready ? "" : "disabled"} aria-label="Include in import"><b>${esc(p.id || "(no ID)")}</b><span class="mini">${esc(p.name || "")} · ${esc(r.file)}</span> <span class="pill mute">${esc(r.source)}</span>${r.ocr ? ` <span class="pill warn">OCR — verify</span>` : ""}${r.duplicate ? ` <span class="pill warn">duplicate</span>` : ""}${r.match ? ` <span class="pill ${r.match.conflict ? "warn" : "ok"}">${r.match.conflict ? "possible different patient" : "matches existing patient (" + r.match.count + " on file)"}</span>` : ""}</div><div class="row"><span class="mini">${r.rows.length} result(s)</span><button class="btn sm ghost" data-ropenrec="${r.uid}">${open ? "Hide" : "Review"}</button><button class="btn sm ghost" data-rdrop="${r.uid}">Remove</button></div></div>
      ${r.errors.length ? `<div class="alert crit" style="margin:8px 0"><b>Needs attention before import</b><ul style="margin:4px 0 0;padding-left:18px">${r.errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}${r.warns.length ? `<div class="alert warn" style="margin:8px 0"><ul style="margin:0;padding-left:18px">${r.warns.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}
      ${open ? `<div class="grid g4" style="margin-top:8px"><div class="field"><label>Patient ID</label><div class="row" style="flex-wrap:nowrap"><input data-rpf="${r.uid}|id" value="${esc(p.id || "")}"><button class="btn sm" data-rgen="${r.uid}" title="Generate an import ID">Gen.</button></div></div><div class="field"><label>Name</label><input data-rpf="${r.uid}|name" value="${esc(p.name || "")}"></div>
        <div class="field"><label>Age</label><div class="row" style="flex-wrap:nowrap"><input type="number" step="any" data-rpf="${r.uid}|age_value" value="${p.age_value != null ? p.age_value : ""}"><select data-rpf="${r.uid}|age_unit">${["years", "months", "days"].map(u => `<option ${(p.age_unit || "years") === u ? "selected" : ""}>${u}</option>`).join("")}</select></div></div><div class="field"><label>Sex</label><select data-rpf="${r.uid}|gender"><option value=""></option><option value="M" ${p.gender === "M" ? "selected" : ""}>Male</option><option value="F" ${p.gender === "F" ? "selected" : ""}>Female</option></select></div>
        <div class="field"><label>Sample date</label><input type="date" data-rpf="${r.uid}|sample_date" value="${esc(p.sample_date || "")}"></div><div class="field"><label>Laboratory</label><input data-rpf="${r.uid}|laboratory" value="${esc(p.laboratory || "")}"></div>
        ${r.match && r.match.conflict ? `<div class="field" style="grid-column:span 2"><label class="row"><input type="checkbox" data-rconf="${r.uid}" ${r.matchConfirmed ? "checked" : ""}> I confirm this is the same patient as the one on file (${esc(r.match.why)})</label></div>` : ""}
        ${r.batchConflict ? `<div class="field" style="grid-column:span 2"><label class="row"><input type="checkbox" data-rconf="${r.uid}" ${r.matchConfirmed ? "checked" : ""}> I confirm both files are the same patient</label></div>` : ""}</div>
        <div style="overflow:auto;margin-top:8px"><table><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Standard unit</th><th>Confidence</th><th>Checks</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
        ${r.unrecognised.length ? `<details style="margin-top:6px"><summary class="mini">${r.unrecognised.length} unrecognised line(s)</summary><ul class="mini">${r.unrecognised.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
        <div class="row" style="margin-top:8px"><button class="btn sm" data-rstd="${r.uid}">Use standard units where not stated</button></div>` : ""}</div>`;
  }
  function exportRows() {
    const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`, out = [["file", "patient_id", "name", "sex", "age", "age_unit", "sample_date", "parameter", "written_as", "value", "unit", "standard_value", "standard_unit", "checks"].join(",")];
    S.recs.forEach(r => r.rows.forEach(row => out.push([r.file, r.patient.id, r.patient.name, r.patient.gender, r.patient.age_value, r.patient.age_unit, r.patient.sample_date, BTI.BY_ID[row.id].n, row.rawName, row.raw, row.unitLabel || row.unitStr, row.value, BTI.units.internal(row.id), row.flags.map(f => f.m).join(" | ")].map(q).join(","))));
    return out.join("\n");
  }
  function doImport() {
    const sel = S.recs.filter(r => r.include && !r.errors.length); if (!sel.length) return BTI.util.toast("Nothing selected to import.", true);
    const batchId = BTI.db.uid("b"), list = BTI.db.all(), ids = [];
    sel.forEach(r => {
      const data = BTI.importer.recordData(r), full = BTI.runFull(data, {});
      const rec = BTI.db.fromAnalysis({ data: full.data, ts: Date.now() + ids.length, full }, { source: "import:" + r.source, batchId }); rec.importFile = r.file; rec.ocr = !!r.ocr; list.push(rec); ids.push(rec.id);
    });
    BTI.db._save(list); BTI.db.saveBatch({ id: batchId, name: sel.length === 1 ? sel[0].file : `${new Set(sel.map(r => r.file)).size} file(s)`, ts: Date.now(), count: ids.length, recordIds: ids, files: Array.from(new Set(sel.map(r => r.file))) });
    BTI.audit("import.batch", `${batchId}: ${ids.length} record(s) from ${new Set(sel.map(r => r.file)).size} file(s)`);
    S.recs = S.recs.filter(r => !sel.includes(r)); BTI.util.toast(`${ids.length} record(s) imported. They are now in Patients & records and available for analysis and comparison.`); revalidate(); render();
  }

  function render(el) {
    el = el || $("#import"); if (!el) return;
    const ready = S.recs.filter(r => !r.errors.length), warn = S.recs.filter(r => r.warns.length), err = S.recs.filter(r => r.errors.length), dup = S.recs.filter(r => r.duplicate);
    const batches = BTI.db.batches().slice().reverse();
    el.innerHTML = `<div class="page-head"><div><h2>Batch import</h2><p class="sub">Import many laboratory reports at once. Results are extracted, matched to parameters and units, validated and shown for your confirmation — nothing is imported silently and different patients are never merged without your confirmation.</p></div></div>
      <div class="card"><div class="drop-zone" id="impDrop" tabindex="0" role="button" aria-label="Choose files to import"><b>Drop files here</b> or <u>browse</u><small>PDF · XLSX · CSV · TXT · JSON · XML · HL7 · DOCX · JPG/PNG (scans use OCR) — 10, 50 or 100 files at a time</small><input type="file" id="impFile" multiple accept="${ACCEPT}" hidden></div>
        <div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap;align-items:center"><label class="btn sm">Choose a folder…<input type="file" id="impFolder" webkitdirectory multiple hidden></label><span class="mini">Sub-folders are included. Only supported file types are read (up to 200 files, 80 MB, per batch).</span></div><div id="impFolderMsg" class="mini${S.fnWarn ? " warn-text" : ""}">${esc(S.fnote || "")}</div>
        <div class="row" style="margin-top:10px"><label class="mini">When a unit is not stated:&nbsp;<select id="impPolicy"><option value="ask" ${S.policy === "ask" ? "selected" : ""}>ask me (nothing is assumed)</option><option value="assume" ${S.policy === "assume" ? "selected" : ""}>use the standard unit and flag it</option></select></label>
        ${S.busy ? `<div class="meter-wrap" style="flex:1"><div class="meter"><i id="impBar" style="width:${Math.round(S.done / Math.max(1, S.total) * 100)}%"></i></div><span class="mini" id="impProg">${S.done} / ${S.total} files</span></div>` : ""}</div>
        <p class="mini" style="margin:8px 0 0">Spreadsheet, CSV, JSON, XML and Word files are read in your browser. PDF text and OCR (scans, photos) load PDF.js / Tesseract from a CDN when first used, need an internet connection, and are less reliable — every OCR value is marked for checking.</p></div>
      ${S.errors.length ? `<div class="card"><div class="card-head"><h3 class="card-title">Error report (${S.errors.length})</h3><button class="btn sm ghost" data-impclr="errors">Dismiss</button></div><ul class="mini">${S.errors.map(e => `<li><b>${esc(e.file)}</b> — ${esc(e.msg)}</li>`).join("")}</ul></div>` : ""}
      ${S.recs.length ? `<div class="stats-row"><div class="stat"><b>${S.recs.length}</b><span>records extracted</span></div><div class="stat"><b>${ready.length}</b><span>ready</span></div><div class="stat"><b>${err.length}</b><span>need attention</span></div><div class="stat"><b>${warn.length}</b><span>with warnings</span></div><div class="stat"><b>${dup.length}</b><span>duplicates</span></div></div>
      <div class="sticky-actions"><button class="btn primary" data-impgo ${S.recs.some(r => r.include && !r.errors.length) ? "" : "disabled"}>Import ${S.recs.filter(r => r.include && !r.errors.length).length} selected</button><button class="btn" data-impall>Select all ready</button><button class="btn" data-impstdall>Standard units where not stated (all)</button><button class="btn" data-impexp="csv">Export extracted CSV</button><button class="btn" data-impexp="json">JSON</button><button class="btn ghost" data-impclr="all">Clear</button></div>
      ${S.recs.map(recCard).join("")}` : (S.busy ? "" : `<div class="card empty"><h3>No files yet</h3><p>Drop reports above. Try the synthetic sample files from the README to see how extraction and validation work.</p><button class="btn sm" data-impsample>Load a synthetic sample batch</button></div>`)}
      <div class="card"><h3 class="card-title">Import history</h3>${batches.length ? `<table><thead><tr><th>When</th><th>Batch</th><th>Records</th><th></th></tr></thead><tbody>${batches.map(b => `<tr><td class="mini">${dt(b.ts)}</td><td>${esc(b.name)}<div class="mini">${esc((b.files || []).slice(0, 4).join(", "))}${(b.files || []).length > 4 ? " …" : ""}</div></td><td>${b.count}${b.rolledBack ? ` <span class="pill warn">rolled back</span>` : ""}</td><td>${b.rolledBack || !BTI.can("delete") ? "" : `<button class="btn sm ghost" data-impback="${b.id}">Roll back</button>`}</td></tr>`).join("")}</tbody></table>` : `<p class="mini">No imports yet. Each batch can be rolled back as a whole.</p>`}</div>`;
    const dz = $("#impDrop", el), fi = $("#impFile", el);
    if (dz) { dz.onclick = () => fi.click(); dz.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } }; ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("over"); })); ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("over"); })); dz.addEventListener("drop", async e => { const f = await filesFromDrop(e.dataTransfer); if (f.found != null) folderNote(el, f); processFiles(f); });
      const fo = $("#impFolder", el); if (fo) fo.onchange = () => { const f = onlySupported(Array.from(fo.files)); folderNote(el, f); processFiles(f); fo.value = ""; }; fi.onchange = () => { processFiles(fi.files); fi.value = ""; }; }
  }
  const SUP = /\.(pdf|xlsx|xls|csv|txt|json|xml|hl7|astm|docx|zip|jpe?g|png|webp|tiff?)$/i;
  const MAXF = 200;
  const onlySupported = a => { const all = a.filter(f => SUP.test(f.name)); const out = all.slice(0, MAXF); out.found = all.length; out.skipped = a.length - all.length; return out; };
  const folderNote = (el, f) => { S.fnWarn = f.found > f.length; const m = document.getElementById("impFolderMsg"); const txt = `${f.found != null ? f.found : f.length} supported file(s) found, ${f.length} read` + (f.found > f.length ? `; ${f.found - f.length} NOT read because the limit is ${MAXF} files per batch — import the rest in a second batch` : "") + (f.skipped ? `; ${f.skipped} unsupported file(s) ignored` : "") + "."; S.fnote = txt; if (m) { m.textContent = txt; m.className = "mini" + (f.found > f.length ? " warn-text" : ""); } if (f.found > f.length && BTI.toast) BTI.toast(txt); };
  /* a dropped folder arrives as a directory entry; walk it (sub-folders included) */
  async function filesFromDrop(dt) {
    const items = dt.items ? Array.from(dt.items) : [];
    if (!items.length || !items[0].webkitGetAsEntry) return Array.from(dt.files);
    const entries = items.map(i => i.webkitGetAsEntry()).filter(Boolean), out = []; out.found = 0; out.skipped = 0;
    const readAll = r => new Promise(res => { const all = []; const next = () => r.readEntries(b => { if (!b.length) res(all); else { all.push(...b); next(); } }, () => res(all)); next(); });
    async function walk(en) {
      if (en.isFile) await new Promise(res => en.file(f => { if (SUP.test(f.name)) { out.found++; if (out.length < MAXF) out.push(f); } else out.skipped++; res(); }, res));
      else if (en.isDirectory) for (const c of await readAll(en.createReader())) await walk(c);
    }
    for (const en of entries) await walk(en);
    return out;
  }
  const find = uid => S.recs.find(r => String(r.uid) === String(uid));
  const rowOf = key => { const [u, i] = key.split("|"); const r = find(u); return r ? { r, row: r.rows[+i], i: +i } : {}; };
  function wire(el) {
    el.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.ropenrec) { S.open[d.ropenrec] = !S.open[d.ropenrec]; render(el); }
      else if (d.rdrop) { S.recs = S.recs.filter(r => String(r.uid) !== d.rdrop); revalidate(); render(el); }
      else if (d.rgen) { const r = find(d.rgen); r.patient.id = "IMP-" + Date.now().toString(36).toUpperCase().slice(-6) + "-" + r.uid; revalidate(); render(el); }
      else if (d.rstd) { const r = find(d.rstd); r.rows.forEach(w => { if (!w.unitStr && !w.chosenUnit) w.chosenUnit = BTI.units.internal(w.id); }); revalidate(); render(el); }
      else if (d.impstdall !== undefined) { S.recs.forEach(r => r.rows.forEach(w => { if (!w.unitStr && !w.chosenUnit) w.chosenUnit = BTI.units.internal(w.id); })); revalidate(); render(el); }
      else if (d.impall !== undefined) { S.recs.forEach(r => { r.include = !r.errors.length; }); render(el); }
      else if (d.impgo !== undefined) doImport();
      else if (d.impexp) BTI.util.download("extracted-results." + d.impexp, d.impexp === "csv" ? exportRows() : JSON.stringify(S.recs.map(r => ({ file: r.file, source: r.source, patient: r.patient, results: r.rows.map(w => ({ parameter: BTI.BY_ID[w.id].n, written_as: w.rawName, value: w.raw, unit: w.unitLabel || w.unitStr, standard_value: w.value, flags: w.flags.map(f => f.m) })), errors: r.errors, warnings: r.warns })), null, 2), d.impexp === "csv" ? "text/csv" : "application/json");
      else if (d.impclr) { if (d.impclr === "errors") S.errors = []; else { S.recs = []; S.errors = []; } render(el); }
      else if (d.impback) { if (confirm("Roll back this import? Its records will be removed from Patients & records.")) { const n = BTI.db.rollback(d.impback); BTI.util.toast(n + " record(s) removed."); revalidate(); render(el); } }
      else if (d.impsample) loadSamples();
    });
    el.addEventListener("change", e => {
      const t = e.target, d = t.dataset;
      if (t.id === "impPolicy") { S.policy = t.value; revalidate(); render(el); }
      else if (d.rinc) { const r = find(d.rinc); r.include = t.checked; render(el); }
      else if (d.rpf) { const [u, k] = d.rpf.split("|"), r = find(u); r.patient[k] = (k === "age_value") ? (t.value === "" ? null : parseFloat(t.value)) : t.value.trim(); revalidate(); render(el); }
      else if (d.rv) { const { r, row } = rowOf(d.rv); row.raw = t.value === "" ? NaN : parseFloat(t.value); revalidate(); render(el); }
      else if (d.ru) { const { r, row } = rowOf(d.ru); row.chosenUnit = t.value || undefined; if (t.value) row.unitStr = ""; revalidate(); render(el); }
      else if (d.rp) { const { r, row } = rowOf(d.rp); row.id = t.value; row.chosenUnit = undefined; row.unitStr = row.unitStr && BTI.units.recognise(t.value, row.unitStr) ? row.unitStr : ""; row.inferred = undefined; revalidate(); render(el); }
      else if (d.rver) { const { row } = rowOf(d.rver); row.verified = t.checked; revalidate(); render(el); }
      else if (d.rx) { const { r, row } = rowOf(d.rx); row.excluded = t.checked; if (t.checked) r.rows.splice(r.rows.indexOf(row), 1); revalidate(); render(el); }
      else if (d.rconf) { const r = find(d.rconf); r.matchConfirmed = t.checked; revalidate(); render(el); }
    });
  }

  /* synthetic demo files (not real patients) */
  function loadSamples() {
    const mk = (name, text, type) => new File([text], name, { type: type || "text/plain" });
    processFiles([
      mk("synthetic_report_A.txt", "Laboratory: Demo Lab\nPatient Name: Alex Example   Age/Sex: 34 Y / F\nPatient ID: DEMO-001   Collected: 05/04/2026\nHaemoglobin (Hb)  9.1  g/dL\nTotal WBC count  6.8  x10^9/L\nPlatelet Count  480  10^3/uL\nMCV  66  fL\nMCH  20.5  pg\nRDW-CV  17.2 %\nRBC 4.2 x10^12/L\nHCT 28 %\n"),
      mk("synthetic_batch.csv", "Patient ID,Name,Age,Sex,Date,Hb (g/L),WBC,PLT,MCV (fL)\nDEMO-002,Sam Sample,62 y,M,2026-03-02,91,3.6,118,107\nDEMO-003,Kit Test,5 months,F,2026-03-04,9.8,11,350,78\n"),
      mk("synthetic_json.json", JSON.stringify([{ patient_id: "DEMO-004", sex: "M", age: 55, results: [{ test: "Hb", value: 126, unit: "g/L" }, { test: "WBC", value: 16.4, unit: "x10^9/L" }, { test: "Neutrophils", value: 12.9, unit: "x10^9/L" }] }]), "application/json")
    ]);
  }

  BTI.registerPage("import", "Batch import", el => { if (!el._w) { wire(el); el._w = true; } revalidate(); render(el); }, { gate: "autoImport" });
})(typeof window !== "undefined" ? window : globalThis);
