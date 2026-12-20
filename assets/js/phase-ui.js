/* Pages for the evidence-fusion, longitudinal, blood-film, reader-study and experiment tools.
   Everything runs in the browser; nothing is uploaded. Research only; not clinically validated. */
(function (root) {
  "use strict";
  const BTI = root.BTI, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = (x, d) => (x == null || !isFinite(x) ? "n/a" : (+x).toFixed(d == null ? 2 : d));
  const head = (t, sub) => `<div class="page-head"><div><h2><span class="rd-chip" title="Research only. Not validated for clinical use. Nothing here is a diagnosis.">Research only · not validated for clinical use</span>${t}</h2><p class="mini">${sub}</p></div></div>`;
  const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const tone = t => ({ crit: "s-crit", warn: "s-mild", info: "s-ok", mild: "s-mild" }[t] || "s-mild");

  /* ============ Integrated view: evidence fusion, differential structure, counterfactuals, retrieval, citation check, structured review ============ */
  function fusionPage(el) {
    const last = BTI.current && BTI.current();
    if (!last || !last.full) { el.innerHTML = head("Integrated view", "What the separate engines raised, kept apart, with evidence, contradictions and gaps.") + `<div class="card"><p>Run an analysis first (Patient &amp; results, then Analyse). This page reads the engines' output for that analysis.</p></div>`; return; }
    const E = BTI.engines(last), F = BTI.fuse(E, last.data), cf = BTI.counterfactual(last.data), nm = k => BTI.FUSION_LINES[k] ? k : k;
    const ENG = { formula: "Formula", rules: "Rules", table: "Rule table", pattern: "Pattern", manual: "Manual morphology", aimorph: "AI morphology", ml: "ML model", ai: "AI text" };
    const rows = F.items.map((i, ix) => `<tr><td><b>${esc(i.label)}</b></td><td>${i.engines.map(k => `<span class="pill mute" title="${esc(BTI.FUSION_LINES[k].kind)}">${ENG[k]}</span>`).join(" ")}<div class="mini">${i.nLines} evidence line${i.nLines === 1 ? "" : "s"}: ${esc(i.lines.join(", "))}</div></td>
      <td><span class="tag ${tone(i.tone)}">${esc(i.status)}</span>${i.missing.length ? `<div class="mini"><b>Cannot be judged without:</b> ${esc(i.missing.join(", "))}</div>` : ""}</td>
      <td><details><summary>For, against, next</summary><div class="mini"><b>Why it was raised</b><ul>${i.engines.map(k => `<li>${ENG[k]}: ${esc(i.evidence[k] || "")}</li>`).join("")}</ul>${i.clues.length ? `<b>Things that lean for or against (teaching card)</b><ul>${i.clues.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : "<i>No teaching card for this concept.</i>"}${i.next.length ? `<b>Questions a clinician may want answered</b><ul>${i.next.map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}</div></details></td>
      <td><select data-rv="${ix}"><option value="">not reviewed</option><option>agree</option><option>disagree</option><option>need more information</option></select><input data-rn="${ix}" placeholder="note" style="width:100%"></td></tr>`).join("");
    el.innerHTML = head("Integrated view", "What the separate engines raised, kept apart, with evidence, contradictions and gaps. Agreement between engines is not proof.") + `
      <div class="card"><h3 class="card-title">Findings by evidence line</h3>
      ${F.items.length ? `<div class="table-wrap"><table><thead><tr><th>Concept</th><th>Raised by</th><th>Status</th><th>Evidence</th><th>Your review</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>No engine raised a pattern concept for these inputs.</p>`}
      <p class="mini">${esc(F.note)} Engines that read the same numbers count as one evidence line. ${F.reviewRequired} of ${F.count} items need human review.</p>
      ${F.notRun.length ? `<p class="mini"><b>Did not run or no output:</b> ${F.notRun.map(n => ENG[n.engine] + " (" + esc(n.why) + ")").join("; ")}</p>` : ""}
      ${F.unresolved.length ? `<div class="alert warn"><b>Unresolved</b><ul>${F.unresolved.map(u => `<li>${esc(u)}</li>`).join("")}</ul></div>` : ""}
      <div class="row" style="gap:8px;align-items:center"><input id="fvBy" placeholder="Reviewer name" style="min-width:180px"><button class="btn primary" id="fvSave">Save structured review</button><button class="btn" id="fvExp">Export reviews (JSON)</button><span class="mini" id="fvMsg"></span></div></div>
      ${F.items.length ? `<div class="card" id="evMap"><h3 class="card-title">Evidence map</h3><p class="mini">One finding at a time: what was observed, what supports it, which competing explanations are worth keeping in mind, what is missing, and where a person has to decide. It restates the table above; it adds no new claim.</p><div class="chips" id="evChips"></div><div id="evChain"></div></div>` : ""}
      ${BTI.discriminate(F, last.data).length ? `<div class="card"><h3 class="card-title">What would help tell competing explanations apart</h3><p class="mini">Teaching prompts, not decision rules. Each row is listed as unreviewed in the evidence register.</p><div class="table-wrap"><table><thead><tr><th>Competing</th><th>Tests the app holds</th><th>Not entered</th><th>Also useful (not an app input)</th><th>How results lean</th></tr></thead><tbody>${BTI.discriminate(F, last.data).map(d => `<tr><td><b>${esc(d.labelA)}</b> vs <b>${esc(d.labelB)}</b>${d.bothRaised ? "" : `<div class="mini">only one side raised</div>`}</td><td>${d.tests.filter(t => t.entered).map(t => esc(t.name) + " " + num(t.value)).join(", ") || "none entered"}</td><td>${d.missing.length ? "<b>" + esc(d.missing.join(", ")) + "</b>" : "all entered"}</td><td>${esc(d.other.join("; "))}</td><td class="mini">${esc(d.lean)}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
      <div class="card"><h3 class="card-title">What would have to change</h3>${cf.length ? `<div class="table-wrap"><table><thead><tr><th>Parameter</th><th>Value</th><th>Interval</th><th>Change needed to reach it</th></tr></thead><tbody>${cf.map(c => `<tr><td>${esc(c.name)}</td><td>${num(c.value)} ${esc(c.unit)} (${c.flag})</td><td>${num(c.interval[0])} to ${num(c.interval[1])}</td><td>${c.to_reach_interval > 0 ? "+" : ""}${num(c.to_reach_interval)} ${esc(c.unit)} (${num(c.percent, 0)}%)</td></tr>`).join("")}</tbody></table></div><p class="mini">A transparency aid showing how far each flagged value is from its interval. It is not a target or advice.</p>` : `<p>No flagged values with a reference interval.</p>`}</div>
      <div class="card"><h3 class="card-title">Search the knowledge cards</h3><div class="row" style="gap:8px"><input id="rtQ" placeholder="e.g. low MCV high RDW" style="flex:1"><button class="btn" id="rtGo">Search</button></div><div id="rtOut" class="mini"></div></div>
      <div class="card"><h3 class="card-title">Check an AI answer's citations</h3><p class="mini">Paste an answer that cites cards like [KB:microcytosis]. It checks the cited cards exist and that numbers next to a citation come from the card or this analysis.</p><textarea id="ckT" rows="4" style="width:100%"></textarea><p><button class="btn" id="ckGo">Check</button></p><div id="ckOut"></div></div>`;
    if (F.items.length) {
      const G = BTI.evidenceGraph(F, BTI.discriminate(F, last.data)); let sel = 0;
      const col = (n, t, body, cls) => `<div class="ev-col ${cls || ""}"><div class="ev-n">${n}</div><h4>${t}</h4>${body}</div>`, li = a => a.length ? `<ul>${a.map(x => `<li>${x}</li>`).join("")}</ul>` : `<p class="mini">None</p>`;
      const draw = () => {
        $("#evChips", el).innerHTML = G.map((g, ix) => `<span class="chip ${ix === sel ? "on" : ""}" data-ev="${ix}">${esc(g.label)}</span>`).join("");
        const g = G[sel];
        $("#evChain", el).innerHTML = `<div class="ev-chain">` +
          col(1, "Observed finding", `<p><b>${esc(g.label)}</b></p><p class="mini">${esc(g.status)}</p>`, g.conflict ? "crit" : "") + `<i class="ev-arr">›</i>` +
          col(2, "Supporting information", li(g.support.map(x => `<b>${esc(ENG[x.engine])}</b>: ${esc(x.text)}`)) + `<p class="mini">${g.lines.length} evidence line${g.lines.length === 1 ? "" : "s"}</p>`) + `<i class="ev-arr">›</i>` +
          col(3, "Competing explanations", li(g.competing.map(c => `<b>${esc(c.label)}</b>${c.both ? " (also raised)" : ""}`)) + `<p class="mini">Listed as questions, not as a ranking.</p>`) + `<i class="ev-arr">›</i>` +
          col(4, "Missing information", li(g.missing.map(esc))) + `<i class="ev-arr">›</i>` +
          col(5, "Human assessment", `<p>${g.review ? "A person needs to review this item." : "Still a person's decision."}</p><p class="mini">Record it in the table above.</p>`, g.review ? "warn" : "") + `</div>`;
        $$("#evChips .chip", el).forEach(c => c.onclick = () => { sel = +c.dataset.ev; draw(); });
      };
      draw();
    }
    $("#fvSave", el).onclick = () => {
      const by = $("#fvBy", el).value.trim(); if (!by) { $("#fvMsg", el).textContent = "Enter a reviewer name."; return; }
      const items = F.items.map((i, ix) => ({ concept: i.concept, decision: $(`[data-rv="${ix}"]`, el).value || "not reviewed", note: $(`[data-rn="${ix}"]`, el).value, lines: i.nLines, status: i.status }));
      const l = BTI.store.get("fusionReviews", []); l.push({ ts: new Date().toISOString(), reviewer: by, software: BTI.VERSION, items }); BTI.store.set("fusionReviews", l);
      try { BTI.audit("fusion.review", by + ": " + items.length + " items"); } catch (e) { } $("#fvMsg", el).textContent = "Saved (" + l.length + " review" + (l.length === 1 ? "" : "s") + " stored on this device).";
    };
    $("#fvExp", el).onclick = () => dl("integrated-reviews.json", JSON.stringify(BTI.store.get("fusionReviews", []), null, 2), "application/json");
    $("#rtGo", el).onclick = () => { const r = BTI.retrieve($("#rtQ", el).value, 3); $("#rtOut", el).innerHTML = r.length ? r.map(x => `<p><b>${esc(x.doc.title)}</b> <code>${esc(x.doc.id)}</code><br>${esc(x.doc.text.split(" . ")[1] || "")}</p>`).join("") : "No card matched."; };
    $("#ckGo", el).onclick = () => { const nums = Object.values(last.data).filter(v => typeof v === "number"), r = BTI.checkCitations($("#ckT", el).value, null, nums); $("#ckOut", el).innerHTML = `<div class="alert ${r.ok ? "info" : "warn"}"><b>${r.ok ? "No citation problems found." : r.problems.length + " problem(s)"}</b>${r.problems.length ? `<ul>${r.problems.map(p => `<li>${esc(p.kind)}: ${esc(p.cite || p.number || "")} <span class="mini">${esc(p.sentence)}</span></li>`).join("")}</ul>` : ""}<div class="mini">${esc(r.note)}</div></div>`; };
  }
  BTI.registerPage("fusion", "Integrated view", fusionPage);

  /* ============ Longitudinal trends ============ */
  function trendsPage(el) {
    const pts = BTI.db.patients ? BTI.db.patients() : [], list = Array.isArray(pts) ? pts : Object.values(pts || {});
    const sel = BTI.store.get("trendPatient", ""), withMany = list.filter(p => BTI.db.byPatient(p.id || p.key).length >= 2);
    el.innerHTML = head("Trends over time", "Changes between a patient's results compared with what measurement and day-to-day variation alone could explain.") +
      `<div class="card"><div class="row" style="gap:8px;align-items:center"><select id="trP" aria-label="Patient"><option value="">Choose a patient with 2 or more saved results</option>${withMany.map(p => `<option value="${esc(p.id || p.key)}" ${(p.id || p.key) === sel ? "selected" : ""}>${esc(p.name || p.id || p.key)} (${BTI.db.byPatient(p.id || p.key).length} results)</option>`).join("")}</select></div><div id="trOut"></div></div>`;
    const draw = () => {
      const pid = $("#trP", el).value; BTI.store.set("trendPatient", pid); if (!pid) { $("#trOut", el).innerHTML = ""; return; }
      const recs = BTI.db.byPatient(pid), series = {}; BTI.PARAMS.forEach(p => { const s = recs.filter(r => BTI.valid(r.data[p.key])).map(r => ({ t: r.sampleDate ? Date.parse(r.sampleDate) || r.ts : r.ts, v: r.data[p.key] })); if (s.length >= 2) series[p.id] = s; });
      const rep = BTI.trendReport(series);
      $("#trOut", el).innerHTML = rep.items.length ? `${rep.together ? `<div class="alert warn"><b>${rep.moved.length} parameters changed beyond expected variation together</b> (${rep.moved.map(i => BTI.BY_ID[i].n).join(", ")}). That is a reason for a person to look at the whole picture, not a diagnosis.</div>` : ""}
        <div class="table-wrap"><table><thead><tr><th>Parameter</th><th>Results</th><th>First to last</th><th>Last step</th><th>Reference change value</th><th>Last step beyond it?</th><th>Direction-aware limits</th><th>Sustained shift (CUSUM)</th></tr></thead><tbody>${rep.items.map(x => `<tr><td>${esc(BTI.BY_ID[x.id].n)}</td><td>${x.n}</td><td>${x.direction} (${num(x.percentChange, 1)}%)</td><td>${num(x.lastStepPercent, 1)}%</td><td>${x.rcvPercent == null ? "no value set" : "±" + num(x.rcvPercent, 1) + "%"}</td><td>${x.lastChangeExceedsRcv == null ? "n/a" : x.lastChangeExceedsRcv ? "<b>yes</b>" : "no"}</td><td>${x.rcvUpPercent == null ? "n/a" : "rise +" + num(x.rcvUpPercent, 1) + "% / fall " + num(x.rcvDownPercent, 1) + "%" + (x.lastChangeExceedsRcvDirectional ? " (<b>beyond</b>)" : "")}</td><td>${x.shift ? "<b>" + x.shift.direction + "</b> from " + new Date(x.shift.at).toISOString().slice(0, 10) : x.n >= 6 ? "none" : "needs 6+ results"}</td></tr>`).join("")}</tbody></table></div><p class="mini">${esc(rep.note)}</p>` : `<p class="mini">No parameter has two or more values for this patient.</p>`;
    };
    $("#trP", el).onchange = draw; draw();
  }
  BTI.registerPage("trends", "Trends over time", trendsPage);

  /* ============ Blood-film pipeline ============ */
  const FS = { model: null, img: null, seg: null, cells: null };
  function filmPage(el) {
    const cards = BTI.modelCards || [], can = BTI.modelCanRun && BTI.modelCanRun();
    el.innerHTML = head("Blood film pipeline", "Image quality, cell finding, per-cell measurements and optional per-cell candidate labels, ending in a summary for a person to review.") + `
      <div class="alert warn"><b>Know the limits.</b> The cell finder is a plain threshold, not a trained detector: it fails on touching cells and uneven staining. The labelling models were trained on cropped single cells from specific slides, and the red cell model failed an outside test on a different kind of image. Use this to measure and to prepare a review, not to decide anything.</div>
      <div class="card"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><label class="btn primary" style="cursor:pointer">Open a blood-film image<input id="flIn" type="file" accept="image/*" hidden></label>
        <label class="mini"><input type="checkbox" id="flDark" checked> cells darker than background</label>
        <select id="flModel">${cards.map(m => `<option value="${esc(m.id)}">${esc(m.title)} (${esc(m.name)} v${esc(m.version)})</option>`).join("")}</select>
        <button class="btn" id="flRun" ${can ? "" : "disabled"}>Label usable cells with this model</button></div>
        ${can ? "" : `<p class="mini">Labelling needs the app opened from its web address. Quality and measurements work anywhere.</p>`}<div id="flOut"></div><canvas id="flCv" style="max-width:100%;margin-top:10px;display:none"></canvas></div>`;
    const out = $("#flOut", el), cv = $("#flCv", el);
    const analyse = () => {
      if (!FS.img) return; const w = cv.width, h = cv.height, ctx = cv.getContext("2d"); ctx.drawImage(FS.img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data; FS.px = data; const q = BTI.filmQuality(data, w, h); FS.seg = BTI.segmentCells(data, w, h, { dark: $("#flDark", el).checked, minArea: Math.max(60, Math.round(w * h / 4000)) });
      ctx.lineWidth = 2; FS.seg.objects.forEach(o => { ctx.strokeStyle = o.usable ? "#1a9a4a" : "#e08a00"; ctx.strokeRect(o.bbox[0], o.bbox[1], o.bbox[2] - o.bbox[0], o.bbox[3] - o.bbox[1]); });
      const s = BTI.filmSummary(FS.seg); FS.sum = s;
      out.innerHTML = `${q.ok ? "" : `<div class="alert warn"><b>Image quality:</b> ${esc(q.issues.join("; "))}. Measurements may be unreliable.</div>`}
        <p><b>${s.found}</b> objects found, <b>${s.usable}</b> usable (green), ${s.excluded} excluded (orange: touching the edge or likely clumps). Median area ${num(s.medianArea, 0)} px; area variation (CV) ${num(s.areaCV, 2)}; median circularity ${num(s.medianCircularity, 2)}.</p><p class="mini">${esc(s.note)}</p><div id="flRes"></div>`;
    };
    $("#flIn", el).onchange = e => { const f = e.target.files[0]; if (!f) return; const im = new Image(), u = URL.createObjectURL(f); im.onload = () => { const sc = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)); cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc); cv.style.display = "block"; FS.img = im; analyse(); URL.revokeObjectURL(u); }; im.onerror = () => { out.innerHTML = `<div class="alert warn">That file is not an image the browser can open.</div>`; }; im.src = u; };
    $("#flDark", el).onchange = analyse;
    $("#flRun", el).onclick = async () => {
      if (!FS.seg) return; const m = cards.find(c => c.id === $("#flModel", el).value), use = FS.seg.objects.filter(o => o.usable).slice(0, 300), res = $("#flRes", el), preds = [];
      res.innerHTML = `<p class="mini">Labelling ${use.length} cells…</p>`;
      try { const tmp = document.createElement("canvas"); tmp.width = tmp.height = m.input_size; const tc = tmp.getContext("2d", { willReadFrequently: true }); tc.imageSmoothingQuality = "high";
        for (const o of use) { const c = BTI.cropObject(FS.px, cv.width, cv.height, o), id = new ImageData(c.rgba, c.size, c.size), src = document.createElement("canvas"); src.width = src.height = c.size; src.getContext("2d").putImageData(id, 0, 0); tc.drawImage(src, 0, 0, m.input_size, m.input_size);
          const d = await BTI.modelRunPixels(m, tc.getImageData(0, 0, m.input_size, m.input_size).data, { w: c.size, h: c.size }); preds.push({ label: d.assess.abstain ? "Unclassified (abstained)" : d.top[0].label, refer: d.refer, p: d.top[0].p, id: o.id }); } } catch (e) { res.innerHTML = `<div class="alert warn">${esc(e.message || e)}</div>`; return; }
      const s = BTI.filmSummary(FS.seg, preds);
      res.innerHTML = `<h4>Candidate labels (${s.predicted} cells)</h4><div class="table-wrap"><table><thead><tr><th>Candidate label</th><th>Cells</th></tr></thead><tbody>${Object.entries(s.candidateCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join("")}</tbody></table></div>
        <p class="mini">${num(s.referShare * 100, 0)}% of cells were below the model's confidence threshold and need a person. Counts are candidate labels, not a diagnosis and not a percentage abnormal. A person must review before anything is recorded.</p>
        <button class="btn" id="flCsv">Download per-cell table (CSV)</button>`;
      $("#flCsv", el).onclick = () => dl("film-cells.csv", "cell_id,x,y,area,circularity,candidate_label,confidence,below_threshold\n" + preds.map(p => { const o = FS.seg.objects.find(q => q.id === p.id); return [p.id, Math.round(o.cx), Math.round(o.cy), o.area, num(o.circularity, 3), '"' + p.label + '"', num(p.p, 3), p.refer].join(","); }).join("\n"), "text/csv");
    };
  }
  BTI.registerPage("film", "Blood film pipeline", filmPage);

  /* ============ Reader study ============ */
  function readersPage(el) {
    const ex1 = "item,Reader A,Reader B,Reader C\n1,rounded,rounded,rounded\n2,burr,burr,rounded\n3,teardrop,teardrop,teardrop\n4,rounded,burr,burr\n5,burr,burr,burr", ex2 = "ref,before,ai,after\nrounded,rounded,rounded,rounded\nburr,rounded,burr,burr\nrounded,rounded,burr,burr\nburr,burr,burr,burr";
    el.innerHTML = head("Reader study", "Agreement between several readers, and whether AI help changes a reader's accuracy.") + `
      <div class="card"><h3 class="card-title">1. Agreement between readers</h3><p class="mini">One row per item, one column per reader (CSV). Kappa shows consistency between readers, not that any of them is right.</p><textarea id="rdA" rows="7" style="width:100%;font-family:monospace">${ex1}</textarea><p><button class="btn primary" id="rdAgo">Calculate</button> <button class="btn" id="rdAcsv">Download consensus (CSV)</button></p><div id="rdAout"></div></div>
      <div class="card"><h3 class="card-title">2. Does AI help? (human alone, AI, human with AI)</h3><p class="mini">Columns: reference label, the reader's answer before seeing the AI, the AI's answer, the reader's answer after.</p><textarea id="rdB" rows="6" style="width:100%;font-family:monospace">${ex2}</textarea><p><button class="btn primary" id="rdBgo">Calculate</button></p><div id="rdBout"></div></div>`;
    const parse = t => t.trim().split(/\r?\n/).map(l => l.split(",").map(x => x.trim()));
    const study = () => { const rows = parse($("#rdA", el).value), hd = rows[0].slice(1), st = { items: [], raters: {} }; hd.forEach(n => (st.raters[n] = {})); rows.slice(1).forEach(r => { st.items.push(r[0]); hd.forEach((n, i) => { if (r[i + 1] !== "" && r[i + 1] != null) st.raters[n][r[0]] = r[i + 1]; }); }); return st; };
    $("#rdAgo", el).onclick = () => { try { const st = study(), a = BTI.readers.agreement(st); $("#rdAout", el).innerHTML = `<div class="table-wrap"><table><thead><tr><th>Pair</th><th>Items</th><th>Agreement</th><th>Cohen kappa</th><th>Reading</th></tr></thead><tbody>${a.pairs.map(p => `<tr><td>${esc(p.a)} vs ${esc(p.b)}</td><td>${p.n}</td><td>${num(p.agreement * 100, 0)}%</td><td>${num(p.kappa)}</td><td>${p.word}</td></tr>`).join("")}</tbody></table></div><p><b>All readers (Fleiss kappa):</b> ${num(a.fleiss.kappa)} (${a.fleiss.word}) over ${a.itemsRatedByAll} items rated by everyone. Items to settle in discussion: ${a.disagreements.length ? esc(a.disagreements.join(", ")) : "none"}.</p><p class="mini">Kappa bands (Landis and Koch) are a convention, not a pass mark. With few items the value is very uncertain.</p>`; } catch (e) { $("#rdAout", el).innerHTML = `<div class="alert warn">${esc(e.message)}</div>`; } };
    $("#rdAcsv", el).onclick = () => { const st = study(), c = BTI.readers.consensus(st); dl("consensus.csv", "item,consensus\n" + st.items.map(i => i + "," + (c[i] == null ? "TIE: needs discussion" : c[i])).join("\n"), "text/csv"); };
    $("#rdBgo", el).onclick = () => { const rows = parse($("#rdB", el).value).slice(1).map(r => ({ ref: r[0], before: r[1], ai: r[2], after: r[3] })), e = BTI.readers.assistEffect(rows);
      $("#rdBout", el).innerHTML = `<div class="table-wrap"><table><tbody><tr><td>Items</td><td>${e.n}</td></tr><tr><td>Reader alone</td><td>${num(e.accuracyHumanAlone * 100, 0)}%</td></tr><tr><td>AI alone</td><td>${num(e.accuracyAI * 100, 0)}%</td></tr><tr><td>Reader with AI</td><td>${num(e.accuracyAssisted * 100, 0)}%</td></tr><tr><td>AI helped (wrong to right)</td><td>${e.helped}</td></tr><tr><td>AI harmed (right to wrong)</td><td>${e.harmed}</td></tr><tr><td>Followed a wrong AI answer after being right</td><td>${e.automationBiasCases} (rate ${num(e.automationBiasRate, 2)})</td></tr><tr><td>McNemar p (before vs after)</td><td>${num(e.mcnemarP, 3)}</td></tr></tbody></table></div><p class="mini">${esc(e.note)}</p>`; };
  }
  BTI.registerPage("readers", "Reader study", readersPage);

  /* ============ Experiments, dataset versions, monitoring, figures ============ */
  function expPage(el) {
    const L = BTI.experiments.list(), cards = BTI.modelCards || [];
    el.innerHTML = head("Experiments and monitoring", "A lab book for model experiments, dataset fingerprints, drift monitoring and figure export. Stored on this device only.") + `
      <div class="card"><h3 class="card-title">Experiment log</h3><div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px"><input id="exN" placeholder="Name"><input id="exM" placeholder="Model (e.g. WBC v0.3.0)"><input id="exD" placeholder="Dataset"><input id="exH" placeholder="Dataset fingerprint (SHA-256)"><input id="exS" placeholder="Seed"><input id="exP" placeholder="Split (e.g. patient-level 70/15/15)"></div>
        <textarea id="exC" rows="2" placeholder='Config as JSON, e.g. {"epochs":10,"lr":0.0003}' style="width:100%;margin-top:6px"></textarea><textarea id="exX" rows="2" placeholder='Metrics as JSON, e.g. {"accuracy":0.94,"macro_f1":0.69}' style="width:100%;margin-top:6px"></textarea><input id="exT" placeholder="Notes" style="width:100%;margin-top:6px">
        <p><button class="btn primary" id="exAdd">Save experiment</button> <button class="btn" id="exCsv">Download all (CSV)</button> <span class="mini" id="exMsg"></span></p>
        ${L.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Name</th><th>Model</th><th>Dataset</th><th>Metrics</th><th></th></tr></thead><tbody>${L.slice().reverse().map(r => `<tr><td class="mini">${esc(r.ts.slice(0, 16).replace("T", " "))}</td><td>${esc(r.name)}</td><td>${esc(r.model)}</td><td>${esc(r.dataset)}<div class="mini">${esc((r.datasetHash || "").slice(0, 12))}</div></td><td class="mini">${esc(JSON.stringify(r.metrics))}</td><td><button class="btn" data-rm="${esc(r.id)}">Delete</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="mini">No experiments saved yet.</p>`}</div>
      <div class="card"><h3 class="card-title">Dataset fingerprint</h3><p class="mini">Paste one line per file: <code>path,size,sha256</code> (sha256 optional). The fingerprint changes if any file name, size or checksum changes, so you can show which dataset version a result came from.</p><textarea id="dsT" rows="4" style="width:100%;font-family:monospace"></textarea><p><button class="btn" id="dsGo">Compute fingerprint</button> <code id="dsOut"></code></p></div>
      <div class="card"><h3 class="card-title">Model monitoring</h3><p class="mini">Every classification on the Trained models page and in the film pipeline is logged here (confidence and whether it was below the threshold; never the image). Thresholds for the drift flags are proposals; see docs/MONITORING_PLAN.md.</p>
        <select id="mnM">${cards.map(m => `<option value="${esc(m.id)}">${esc(m.title)} (${esc(m.name)} v${esc(m.version)})</option>`).join("")}</select><textarea id="mnR" rows="2" placeholder="Optional: reference confidences, comma separated (e.g. from validation), to compute drift (PSI)" style="width:100%;margin-top:6px"></textarea><p><button class="btn" id="mnGo">Report</button> <button class="btn" id="mnClr">Clear log</button></p><div id="mnOut"></div></div>
      <div class="card"><h3 class="card-title">Publication figures</h3><p class="mini">Paste JSON like <code>{"classes":["a","b"],"matrix":[[50,2],[3,45]]}</code> for a confusion matrix (row %), or confidences and correct flags for a reliability diagram. Downloads standalone SVG.</p><textarea id="fgT" rows="3" style="width:100%;font-family:monospace">{"classes":["a","b"],"matrix":[[50,2],[3,45]]}</textarea><p><button class="btn" id="fgCm">Confusion matrix SVG</button> <button class="btn" id="fgRel">Reliability SVG (needs conf and correct)</button></p><div id="fgOut"></div></div>`;
    const J = id => { const t = $(id, el).value.trim(); return t ? JSON.parse(t) : {}; };
    $("#exAdd", el).onclick = () => { try { const r = BTI.experiments.add({ name: $("#exN", el).value.trim(), model: $("#exM", el).value, dataset: $("#exD", el).value, datasetHash: $("#exH", el).value, seed: $("#exS", el).value, split: $("#exP", el).value, config: J("#exC"), metrics: J("#exX"), notes: $("#exT", el).value }); if (!r.ok) { $("#exMsg", el).textContent = r.error; return; } expPage(el); } catch (e) { $("#exMsg", el).textContent = "Config and metrics must be valid JSON (" + e.message + ")."; } };
    $("#exCsv", el).onclick = () => dl("experiments.csv", BTI.experiments.toCSV(), "text/csv");
    $$("[data-rm]", el).forEach(b => b.onclick = () => { BTI.experiments.remove(b.dataset.rm); expPage(el); });
    $("#dsGo", el).onclick = async () => { const rows = $("#dsT", el).value.trim().split(/\r?\n/).filter(Boolean).map(l => { const p = l.split(","); return { path: p[0], size: p[1], sha256: p[2] }; }); $("#dsOut", el).textContent = rows.length ? await BTI.hashManifest(rows) : "paste file lines first"; };
    $("#mnGo", el).onclick = () => { const id = $("#mnM", el).value, ref = $("#mnR", el).value.split(",").map(Number).filter(x => isFinite(x) && x >= 0 && x <= 1), r = BTI.monitor.report(id, ref), n = BTI.monitor.entries(id).length;
      $("#mnOut", el).innerHTML = !r.enough ? `<p class="mini">${n} logged. ${esc(r.note)}</p>` : `<div class="alert ${r.alerts.length ? "warn" : "info"}"><b>${esc(r.status)}</b> (${r.n} classifications, ${num(r.referShare * 100, 0)}% below threshold${r.psi == null ? "" : ", PSI " + num(r.psi, 3)})${r.alerts.length ? `<ul>${r.alerts.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}<div class="mini">${esc(r.note)}</div></div>`; };
    $("#mnClr", el).onclick = () => { BTI.monitor.clear(); $("#mnOut", el).innerHTML = `<p class="mini">Log cleared.</p>`; };
    const show = (svg, name) => { $("#fgOut", el).innerHTML = svg + `<p><button class="btn" id="fgDl">Download ${name}</button></p>`; $("#fgDl", el).onclick = () => dl(name, svg, "image/svg+xml"); };
    $("#fgCm", el).onclick = () => { try { const j = J("#fgT"); show(BTI.figures.confusionSVG(j.matrix, j.classes), "confusion-matrix.svg"); } catch (e) { $("#fgOut", el).textContent = "Invalid JSON."; } };
    $("#fgRel", el).onclick = () => { try { const j = J("#fgT"); show(BTI.figures.reliabilitySVG(BTI.stats.ece(j.conf, j.correct).bins), "reliability.svg"); } catch (e) { $("#fgOut", el).textContent = "Needs JSON with conf and correct arrays."; } };
  }
  BTI.registerPage("experiments", "Experiments and monitoring", expPage);
})(typeof window !== "undefined" ? window : globalThis);
