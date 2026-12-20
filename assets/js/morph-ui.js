/* Manual morphology page — independent human assessment (never written to by AI).
   Select a finding → schematic teaching picture (enlargeable) + description + distinguishing features + mimics →
   record presence, counts, fields examined, grading, per-finding protocol; summary report; learning atlas & quiz. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI;
  const KEY = "morphDraft", IMGKEY = "morphImages";
  const st = { sel: "target", filter: "", group: "All", tab: "record", quiz: null, score: { n: 0, ok: 0 }, atlasGroup: "All", atlasQ: "" };
  const load = () => BTI.store.get(KEY, { rec: {}, meta: { observer: "", slide: "", date: "" } });
  let D = load();
  const save = () => { BTI.store.set(KEY, D); };
  const imgs = () => BTI.store.get(IMGKEY, {});
  const $ = (s, r) => (r || document).querySelector(s);
  const svgUri = id => "data:image/svg+xml;utf8," + encodeURIComponent(BTI.morphSvg(id));

  /* ---------- public data accessors (used by the analysis, comparison and reports) ---------- */
  BTI.getMorphRecord = function () { const out = {}; Object.keys(D.rec).forEach(k => { if (D.rec[k] && D.rec[k].status) out[k] = D.rec[k]; }); return Object.keys(out).length ? out : null; };
  BTI.getMorphMeta = () => D.meta;
  BTI.setMorphRecord = (rec, meta) => { D = { rec: rec || {}, meta: meta || D.meta }; save(); };

  const GRADE_LABEL = g => g || "";
  function derived(id, r) {
    const m = BTI.MORPH_BY_ID[id], P = BTI.MORPH_PROTOCOLS[m.protocol], out = {}, msgs = [];
    const n = x => (x === "" || x == null || !Number.isFinite(+x) ? null : +x);
    const ob = n(r.observed), fl = n(r.fields), po = n(r.positive), co = n(r.counted != null && r.counted !== "" ? r.counted : (P.defaultCounted || null));
    if (ob != null && ob < 0) msgs.push("Cells observed cannot be negative.");
    if (ob != null && fl != null && fl > 0) out.perField = ob / fl;
    if (po != null && fl != null && fl > 0) { out.posPct = po / fl * 100; if (po > fl) msgs.push("Positive fields cannot exceed fields examined."); }
    if (ob != null && co != null && co > 0) { out.pct = ob / co * 100; if (ob > co) msgs.push("Cells observed exceeds the number counted."); }
    if (m.protocol === "schisto" && co != null && P.minCounted && co < P.minCounted) msgs.push(`ICSH-based approach: count at least ${P.minCounted.toLocaleString()} red cells; ${co} counted so far — treat the percentage as provisional.`);
    if (m.protocol === "nrbc" && ob != null && co != null && co > 0) { out.per100 = ob / co * 100; }
    return { out, msgs };
  }
  function describe(id, r) {
    const m = BTI.MORPH_BY_ID[id]; if (!r || !r.status) return null;
    if (r.status === "absent") return `${m.label}: Not identified.`;
    if (r.status === "unsure") return `${m.label}: Equivocal — needs review.`;
    const { out } = derived(id, r), bits = [];
    if (r.grade && r.grade !== "Not seen") bits.push(r.grade.toLowerCase());
    if (r.observed !== "" && r.observed != null) bits.push(`${r.observed} observed`);
    if (r.fields) bits.push(`${r.fields} fields`);
    if (out.perField != null) bits.push(`${(Math.round(out.perField * 100) / 100)} per field`);
    if (out.posPct != null) bits.push(`${Math.round(out.posPct)}% of fields positive`);
    if (out.pct != null) bits.push(`${(Math.round(out.pct * 100) / 100)}% of ${r.counted ? r.counted : "counted"} cells`);
    if (out.per100 != null) bits.push(`${(Math.round(out.per100 * 10) / 10)} per 100 WBC`);
    if (r.distribution) bits.push(r.distribution);
    if (r.notes) bits.push("“" + r.notes + "”");
    return `${m.label}: Present${bits.length ? ", " + bits.join(", ") : ""}.`;
  }
  BTI.morphText = rec => { rec = rec || BTI.getMorphRecord() || {}; return Object.keys(rec).map(id => BTI.MORPH_BY_ID[id] && describe(id, rec[id])).filter(Boolean).join(" "); };
  BTI.morphLines = rec => { rec = rec || BTI.getMorphRecord() || {}; return BTI.MORPH.filter(m => rec[m.id] && rec[m.id].status).map(m => describe(m.id, rec[m.id])).filter(Boolean); };
  /* draft report: built ONLY from entered observations; categories not assessed are listed as not assessed, never as normal */
  BTI.morphDraftReport = function (rec) {
    rec = rec || BTI.getMorphRecord() || {}; const meta = D.meta || {};
    const groups = {}; BTI.MORPH.forEach(m => { (groups[m.group] = groups[m.group] || []).push(m); });
    const out = ["PERIPHERAL BLOOD FILM — DRAFT REPORT (requires human verification)"];
    if (meta.slide || meta.observer) out.push([meta.slide ? "Film: " + meta.slide : "", meta.observer ? "Observer: " + meta.observer : ""].filter(Boolean).join(" · "));
    out.push("");
    Object.keys(groups).forEach(g => {
      const ents = groups[g].filter(m => rec[m.id] && rec[m.id].status);
      out.push(g + ":");
      if (!ents.length) out.push("  Not assessed.");
      else ents.forEach(m => { const l = BTI.morphLines({ [m.id]: rec[m.id] })[0]; if (l) out.push("  - " + l); });
    });
    if (rec.notes || meta.notes) out.push("", "Notes: " + (rec.notes || meta.notes));
    out.push("", "Comment: Findings should be correlated with the full blood count and clinical information. Counts and grading follow the laboratory's own validated procedure.", "Draft only — not an issued laboratory report.");
    return out.join("\n");
  };
  BTI.morphSummaryHTML = rec => { const L = BTI.morphLines(rec); if (!L.length) return ""; const meta = D.meta; return `<ul style="margin:0;padding-left:18px">${L.map(x => `<li>${esc(x)}</li>`).join("")}</ul><p class="mini" style="margin:8px 0 0">${meta.observer ? "Observer: " + esc(meta.observer) + " · " : ""}${meta.slide ? "Film: " + esc(meta.slide) + " · " : ""}All entries are the observer's own manual observations.</p>`; };

  /* ---------- rendering ---------- */
  function render(el) {
    D = load();
    el.innerHTML = `<div class="page-head"><div><h2>Manual morphology</h2><p class="sub">Independent human assessment of the blood film. Pictures are <b>schematic teaching illustrations</b> (not microscopy and not your patient's cells). This record is kept separate from AI morphology and is never overwritten by it.</p></div>
      <div class="row"><button class="btn sm" data-m="draft">Draft report</button><button class="btn sm" data-m="copy">Copy morphology record</button><button class="btn sm primary" data-m="apply">Apply to current analysis</button></div></div>
      <div class="tabs" id="mTabs"><button data-mt="record" class="${st.tab === "record" ? "on" : ""}">Record findings</button><button data-mt="learn" class="${st.tab === "learn" ? "on" : ""}">Atlas &amp; quiz</button></div>
      <div id="mBody"></div>`;
    draw(el);
    if (!el._wired) { wire(el); el._wired = true; }
  }
  function draw(el) {
    el = el || $("#morph"); if (!el) return;
    el.querySelectorAll("#mTabs button").forEach(b => b.classList.toggle("on", b.dataset.mt === st.tab));
    if (st.tab === "learn") { $("#mBody", el).innerHTML = learnHTML(); return; }
    $("#mBody", el).innerHTML = `<div class="card"><div class="grid g3"><div class="field"><label>Observer</label><input data-meta="observer" value="${esc(D.meta.observer)}" placeholder="initials / name"></div><div class="field"><label>Film / slide ID</label><input data-meta="slide" value="${esc(D.meta.slide)}"></div><div class="field"><label>Date assessed</label><input type="date" data-meta="date" value="${esc(D.meta.date)}"></div></div><p class="mini" style="margin:8px 0 0">Draft autosaves in this browser. Link it to a patient with <b>Apply to current analysis</b>.</p></div>
      <div class="morph-layout"><div class="morph-list card" id="mList"></div><div id="mDetail"></div></div>
      <div class="card" id="mSummary"></div>`;
    drawList(); drawDetail(); drawSummary();
  }
  const statusOf = id => (D.rec[id] || {}).status || "";
  function drawList() {
    const host = $("#mList"); if (!host) return; const q = st.filter.toLowerCase();
    const groups = ["All"].concat(BTI.MORPH_GROUPS);
    let h = `<input type="search" id="mSearch" placeholder="Search findings…" value="${esc(st.filter)}" style="margin-bottom:8px"><div class="chips" style="margin-bottom:8px">${groups.map(g => `<span class="chip ${st.group === g ? "on" : ""}" data-mg="${esc(g)}">${esc(g)}</span>`).join("")}</div>`;
    BTI.MORPH_GROUPS.filter(g => st.group === "All" || st.group === g).forEach(g => {
      const items = BTI.MORPH.filter(m => m.group === g && (!q || (m.label + " " + m.sub).toLowerCase().includes(q)));
      if (!items.length) return; h += `<h4 class="m-grp">${esc(g)}</h4>`;
      let sub = ""; items.forEach(m => {
        if (m.sub !== sub) { sub = m.sub; h += `<div class="m-sub">${esc(sub)}</div>`; }
        const s = statusOf(m.id);
        h += `<button class="m-item ${st.sel === m.id ? "sel" : ""}" data-msel="${m.id}"><span class="m-thumb">${BTI.morphSvg(m.id)}</span><span class="m-name">${esc(m.label)}${m.urgent ? ' <em class="urg" title="Needs urgent expert confirmation">urgent</em>' : ""}</span><span class="m-st ${s}">${s === "present" ? "Present" : s === "absent" ? "Not identified" : s === "unsure" ? "Equivocal" : ""}</span></button>`;
      });
    });
    const sc = host.scrollTop; host.innerHTML = h; host.scrollTop = sc;
    const si = $("#mSearch"); if (si && document.activeElement && document.activeElement.id === "mSearch") si.focus();
  }
  function drawDetail() {
    const host = $("#mDetail"); if (!host) return; const m = BTI.MORPH_BY_ID[st.sel]; if (!m) { host.innerHTML = ""; return; }
    const r = D.rec[m.id] || {}, P = BTI.MORPH_PROTOCOLS[m.protocol], grades = BTI.morphGrades(), my = (imgs()[m.id] || []);
    const fld = (k, label, type, ph) => `<div class="field"><label>${label}</label><input data-mf="${k}" type="${type || "number"}" ${type === "text" ? "" : 'min="0" step="any"'} value="${esc(r[k] == null ? (k === "counted" && P.defaultCounted ? P.defaultCounted : "") : r[k])}" placeholder="${esc(ph || "")}"></div>`;
    const F = P.fields.map(k => k === "grade" ? `<div class="field"><label>Grade</label><select data-mf="grade"><option value=""></option>${grades.map(g => `<option ${r.grade === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>`
      : k === "observed" ? fld("observed", m.protocol === "nrbc" ? "NRBC counted" : m.protocol === "schisto" ? "Schistocytes counted" : "Cells observed")
        : k === "fields" ? fld("fields", "Fields examined") : k === "positive" ? fld("positive", "Positive fields")
          : k === "counted" ? fld("counted", m.protocol === "nrbc" ? "WBC counted (default 100)" : m.protocol === "schisto" ? "Red cells counted" : "Total cells assessed (optional)")
            : k === "distribution" ? `<div class="field"><label>Distribution</label><select data-mf="distribution"><option value=""></option>${["Evenly distributed", "At film edges only", "Small clumps", "Large clumps", "Irregular / uneven"].map(g => `<option ${r.distribution === g ? "selected" : ""}>${g}</option>`).join("")}</select></div>` : "").join("");
    host.innerHTML = `<div class="card m-detail"><div class="m-hero"><button class="m-big" data-mzoom="${m.id}" title="Enlarge" aria-label="Click to enlarge · schematic illustration of ${esc(m.label)}">${BTI.morphSvg(m.id)}<span class="mini">Click to enlarge · schematic illustration</span></button>
      <div><h3 style="margin:0 0 4px">${esc(m.label)}</h3><div class="mini">${esc(m.group)} · ${esc(m.sub)}</div>${m.urgent ? `<div class="alert crit" style="margin:8px 0"><b>Needs urgent expert confirmation</b>Suspected findings of this type need prompt review by an experienced observer.</div>` : ""}<p>${esc(m.desc)}</p>
      <h4>Distinguishing features</h4><ul>${m.features.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h4>Common mimics</h4><ul>${m.mimics.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>
      <div class="m-rec"><h4>Your observation</h4><div class="seg" role="group" aria-label="Status">${[["present", "Present"], ["absent", "Not identified"], ["unsure", "Equivocal"], ["", "Not assessed"]].map(([v, l]) => `<button data-mstatus="${v}" class="${(r.status || "") === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <p class="mini" style="margin:8px 0">Protocol: <b>${esc(P.label)}</b> — ${esc(P.hint)}</p>
      <div class="grid g3" ${r.status === "present" || r.status === "unsure" ? "" : 'style="filter:saturate(.35)"'}>${F}</div>
      <div class="field"><label>Free-text observation</label><input data-mf="notes" type="text" value="${esc(r.notes || "")}" placeholder="e.g. thin area, 100× oil"></div>
      <div id="mDerived" class="mini"></div></div>
      <details style="margin-top:12px"><summary class="mini">Your own reference images (${my.length})</summary><p class="mini">Attach <b>properly licensed or self-acquired</b> microscopy images for this finding, with source, attribution and quality notes. They stay in this browser.</p>
      <div class="img-grid">${my.map((i, ix) => `<div class="img-card"><img src="${i.dataUrl}" alt="" data-mimgzoom="${m.id}|${ix}"><div class="meta"><div class="mini"><b>${esc(i.source || "source not given")}</b></div><div class="mini">${esc(i.attribution || "")}${i.license ? " · " + esc(i.license) : ""}</div><div class="mini">${esc(i.quality || "")}</div><button class="btn sm ghost" data-mimgdel="${m.id}|${ix}">Remove</button></div></div>`).join("")}</div>
      <div class="grid g4" style="margin-top:8px"><div class="field"><label>Source</label><input id="mi_source" placeholder="e.g. own slide, 100× oil"></div><div class="field"><label>Attribution</label><input id="mi_attr" placeholder="photographer / institution"></div><div class="field"><label>Licence</label><input id="mi_lic" placeholder="e.g. CC BY 4.0, own work"></div><div class="field"><label>Quality note</label><input id="mi_q" placeholder="stain, focus, magnification"></div></div>
      <label class="btn sm" style="margin-top:6px">Add image<input type="file" id="mi_file" accept="image/*" hidden></label></details></div>`;
    if (BTI.gallery) { const g = document.createElement("div"); g.dataset.mreal = m.id; g.className = "m-real"; host.querySelector(".m-detail").appendChild(g); BTI.gallery.strip(host, m.id); }
    drawDerived();
  }
  function drawDerived() {
    const h = $("#mDerived"); if (!h) return; const id = st.sel, r = D.rec[id] || {}; if (!r.status || r.status === "absent") { h.innerHTML = ""; return; }
    const { out, msgs } = derived(id, r), b = [];
    if (out.perField != null) b.push(`Observed cells per field: <b>${fmt(out.perField)}</b> <span>(illustrative — depends on your method and field size)</span>`);
    if (out.posPct != null) b.push(`Positive fields: <b>${fmt(out.posPct)}%</b>`);
    if (out.pct != null) b.push(`Of cells assessed: <b>${fmt(out.pct)}%</b>`);
    if (out.per100 != null) b.push(`NRBC per 100 WBC: <b>${fmt(out.per100)}</b> — the white-cell count is corrected automatically when this record is applied`);
    h.innerHTML = b.map(x => `<div>${x}</div>`).join("") + msgs.map(x => `<div style="color:var(--warn)">⚠ ${esc(x)}</div>`).join("");
  }
  function drawSummary() {
    const h = $("#mSummary"); if (!h) return; const L = BTI.morphLines();
    h.innerHTML = `<div class="card-head"><h3 class="card-title">Morphology summary</h3><span class="mini">${L.length} finding(s) recorded</span></div>${L.length ? `<ul style="margin:0;padding-left:18px">${L.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="mini">Nothing recorded yet. Mark each finding Present, Not identified or Equivocal. Unassessed findings are left out of the report.</p>`}
      <p class="mini" style="margin:8px 0 0">The summary is built only from your entries. <button class="btn sm ghost" data-m="clear">Clear record</button></p>`;
  }

  /* ---------- atlas + quiz ---------- */
  function learnHTML() {
    const q = st.atlasQ.toLowerCase(), list = BTI.MORPH.filter(m => (st.atlasGroup === "All" || m.group === st.atlasGroup) && (!q || JSON.stringify([m.label, m.desc, m.features, m.mimics]).toLowerCase().includes(q)));
    const quiz = st.quiz;
    let qh = "";
    if (quiz) {
      const m = BTI.MORPH_BY_ID[quiz.id];
      qh = `<div class="card"><div class="card-head"><h3 class="card-title">Quiz</h3><span class="mini">Score ${st.score.ok} / ${st.score.n}</span></div><div class="quiz"><div class="quiz-pic">${BTI.morphSvg(quiz.id)}</div><div><p><b>Which finding does this schematic show?</b></p>${quiz.opts.map(o => `<button class="btn ${quiz.answer ? (o === quiz.id ? "primary" : (o === quiz.answer ? "danger" : "")) : ""}" style="display:block;margin:6px 0;width:100%;text-align:left" data-qans="${o}" ${quiz.answer ? "disabled" : ""}>${esc(BTI.MORPH_BY_ID[o].label)}</button>`).join("")}${quiz.answer ? `<div class="alert ${quiz.answer === quiz.id ? "ok" : "warn"}"><b>${quiz.answer === quiz.id ? "Correct" : "Not quite — it was " + esc(m.label)}</b>${esc(m.desc)} <i>Look for: ${m.features.map(esc).join("; ")}. Mimics: ${m.mimics.map(esc).join("; ")}.</i></div><button class="btn primary" data-qnext>Next question</button>` : ""}</div></div></div>`;
    }
    return `<div class="card"><div class="row"><button class="btn primary" data-qstart>${quiz ? "New question" : "Start quiz"}</button><span class="mini">Pictures are schematic. Use your laboratory's licensed atlas for real microscopy.</span></div></div>${qh}
      <div class="card"><div class="row" style="margin-bottom:8px"><input type="search" id="atlasQ" placeholder="Search the atlas…" value="${esc(st.atlasQ)}" style="max-width:280px"><div class="chips">${["All"].concat(BTI.MORPH_GROUPS).map(g => `<span class="chip ${st.atlasGroup === g ? "on" : ""}" data-ag="${esc(g)}">${esc(g)}</span>`).join("")}</div></div>
      <div class="atlas">${list.map(m => `<div class="atlas-card"><button data-mzoom="${m.id}" aria-label="Enlarge ${esc(m.label)}">${BTI.morphSvg(m.id)}</button><div><b>${esc(m.label)}</b><div class="mini">${esc(m.group)} · ${esc(m.sub)}</div><p class="mini">${esc(m.desc)}</p><p class="mini"><b>Features:</b> ${m.features.map(esc).join("; ")}<br><b>Mimics:</b> ${m.mimics.map(esc).join("; ")}</p></div></div>`).join("")}</div></div>`;
  }
  function newQuiz() {
    const all = BTI.MORPH.filter(m => m.id !== "normocytes"), t = all[Math.floor(Math.random() * all.length)], same = all.filter(m => m.group === t.group && m.id !== t.id);
    const opts = [t.id]; while (opts.length < 4 && same.length > opts.length - 1) { const c = same[Math.floor(Math.random() * same.length)].id; if (!opts.includes(c)) opts.push(c); }
    st.quiz = { id: t.id, opts: opts.sort(() => Math.random() - 0.5), answer: null };
  }

  /* ---------- events ---------- */
  function wire(el) {
    let t = null; const persist = () => { clearTimeout(t); t = setTimeout(save, 300); };
    el.addEventListener("click", e => {
      const b = e.target.closest("button,.chip,[data-mzoom]"); if (!b) return;
      if (b.dataset.mt) { st.tab = b.dataset.mt; draw(el); }
      else if (b.dataset.msel) { st.sel = b.dataset.msel; drawList(); drawDetail(); if (window.innerWidth < 900) $("#mDetail").scrollIntoView({ behavior: "smooth" }); }
      else if (b.dataset.mg) { st.group = b.dataset.mg; drawList(); }
      else if (b.dataset.ag) { st.atlasGroup = b.dataset.ag; draw(el); }
      else if (b.dataset.mstatus !== undefined) { const r = D.rec[st.sel] = D.rec[st.sel] || {}; r.status = b.dataset.mstatus; if (!r.status) delete D.rec[st.sel]; save(); drawList(); drawDetail(); drawSummary(); }
      else if (b.dataset.mzoom) { const m = BTI.MORPH_BY_ID[b.dataset.mzoom]; $("#lbImg").src = svgUri(m.id); $("#lbCap").textContent = m.label + " — schematic teaching illustration (not microscopy, not the patient's cells)"; $("#lightbox").hidden = false; }
      else if (b.dataset.mimgzoom) { const [id, ix] = b.dataset.mimgzoom.split("|"), i = imgs()[id][+ix]; $("#lbImg").src = i.dataUrl; $("#lbCap").textContent = [i.source, i.attribution, i.license, i.quality].filter(Boolean).join(" · "); $("#lightbox").hidden = false; }
      else if (b.dataset.mimgdel) { const [id, ix] = b.dataset.mimgdel.split("|"), all = imgs(); all[id].splice(+ix, 1); BTI.store.set(IMGKEY, all); drawDetail(); }
      else if (b.dataset.qstart !== undefined || b.dataset.qnext !== undefined) { newQuiz(); draw(el); }
      else if (b.dataset.qans) { if (!st.quiz.answer) { st.quiz.answer = b.dataset.qans; st.score.n++; if (b.dataset.qans === st.quiz.id) st.score.ok++; draw(el); } }
      else if (b.dataset.m === "draft") { const t = BTI.morphDraftReport(); BTI.util.download("morphology-draft-" + Date.now() + ".txt", t, "text/plain"); navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); BTI.util.toast("Draft report downloaded (and copied)."); }
      else if (b.dataset.m === "copy") { const L = BTI.morphLines(); if (!L.length) return BTI.util.toast("Nothing recorded yet.", true); const txt = "Manual morphology" + (D.meta.slide ? " — film " + D.meta.slide : "") + (D.meta.observer ? " (observer " + D.meta.observer + ")" : "") + "\n" + L.map(x => "- " + x).join("\n"); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => BTI.util.toast("Morphology record copied."), () => BTI.util.toast("Copy failed.", true)); }
      else if (b.dataset.m === "apply") { const cur = BTI.current && BTI.current(); if (!cur) return BTI.util.toast("Run an analysis first (Patient & results), then apply the morphology record to it.", true); BTI.ui.rerenderResults(); if (cur.record) BTI.db.update(cur.record.id, { morph: BTI.getMorphRecord() }); BTI.audit("morph.apply", cur.data.patient_id || ""); BTI.util.toast("Morphology record applied to the current analysis."); }
      else if (b.dataset.m === "clear") { if (confirm("Clear the whole manual morphology record?")) { D.rec = {}; save(); draw(el); } }
    });
    el.addEventListener("input", e => {
      const t2 = e.target;
      if (t2.id === "mSearch") { st.filter = t2.value; drawList(); }
      else if (t2.id === "atlasQ") { st.atlasQ = t2.value; const pos = t2.selectionStart; draw(el); const n = $("#atlasQ"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }
      else if (t2.dataset.meta) { D.meta[t2.dataset.meta] = t2.value; persist(); }
      else if (t2.dataset.mf) { const r = D.rec[st.sel] = D.rec[st.sel] || { status: "present" }; if (!r.status) r.status = "present"; r[t2.dataset.mf] = t2.type === "number" ? (t2.value === "" ? "" : parseFloat(t2.value)) : t2.value; persist(); drawDerived(); drawSummary(); drawList(); }
    });
    el.addEventListener("change", e => {
      const t2 = e.target;
      if (t2.dataset.mf && t2.tagName === "SELECT") { const r = D.rec[st.sel] = D.rec[st.sel] || { status: "present" }; if (!r.status) r.status = "present"; r[t2.dataset.mf] = t2.value; save(); drawDerived(); drawSummary(); drawList(); }
      else if (t2.id === "mi_file" && t2.files[0]) {
        const f = t2.files[0], rd = new FileReader();
        rd.onload = () => { const im = new Image(); im.onload = () => { const s = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); const all = imgs(); (all[st.sel] = all[st.sel] || []).push({ dataUrl: c.toDataURL("image/jpeg", 0.8), source: $("#mi_source").value, attribution: $("#mi_attr").value, license: $("#mi_lic").value, quality: $("#mi_q").value, ts: Date.now() }); BTI.store.set(IMGKEY, all); BTI.audit("morph.image.add", st.sel); drawDetail(); }; im.src = rd.result; };
        rd.readAsDataURL(f);
      }
    });
  }

  BTI.registerPage("morph", "Manual morphology", render);
})(typeof window !== "undefined" ? window : globalThis);
