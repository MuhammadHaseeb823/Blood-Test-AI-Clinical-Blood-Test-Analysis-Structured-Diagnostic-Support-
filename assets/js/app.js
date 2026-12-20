/* Blood Test AI — UI controller: routing, form, results, AI chat, explanations,
   data & model, reference, settings. Engines live in the other modules. */
(function () {
  "use strict";
  const { esc, fmt, numOrNull } = BTI;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const S = { last: null, chat: [], busy: false, dirty: false, kbFilter: "All", refTab: "ranges", csv: null, model: BTI.store.get("model", null), useModel: BTI.store.get("ml:use", false), trainMsg: null };

  /* =====================  UTILITIES  ===================== */
  function toast(msg, err) {
    const t = document.createElement("div"); t.className = "toast" + (err ? " err" : ""); t.textContent = msg;
    $("#toasts").appendChild(t); setTimeout(() => t.remove(), err ? 5000 : 2600);
  }
  function md(t) {
    const inline = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<i>$2</i>").replace(/`(.+?)`/g, "<code>$1</code>");
    let out = "", ul = false, ol = false; const close = () => { if (ul) { out += "</ul>"; ul = false; } if (ol) { out += "</ol>"; ol = false; } };
    esc(t).split("\n").forEach(ln => {
      let m;
      if ((m = /^#{1,4}\s+(.*)/.exec(ln))) { close(); out += "<h4>" + inline(m[1]) + "</h4>"; }
      else if ((m = /^\s*[-*•]\s+(.*)/.exec(ln))) { if (!ul) { close(); out += "<ul>"; ul = true; } out += "<li>" + inline(m[1]) + "</li>"; }
      else if ((m = /^\s*\d+[.)]\s+(.*)/.exec(ln))) { if (!ol) { close(); out += "<ol>"; ol = true; } out += "<li>" + inline(m[1]) + "</li>"; }
      else if (!ln.trim()) close();
      else { close(); out += "<p>" + inline(ln) + "</p>"; }
    });
    close(); return out;
  }
  function download(name, text, type) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type || "application/json" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ""; };
  const num = id => numOrNull(val(id));

  /* =====================  THEME  ===================== */
  const CKEYS = [["brand", "Brand"], ["brand2", "Brand (dark shade)"], ["accent", "Accent"], ["bg", "Page background"], ["card", "Card surface"], ["ink", "Text"], ["muted", "Muted text"], ["line", "Borders"]];
  const isDark = () => { const t = BTI.settings.theme; return t === "dark" || (t === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches); };
  function applyTheme() {
    const s = BTI.settings, root = document.documentElement;
    if (s.theme === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", s.theme);
    CKEYS.forEach(([k]) => root.style.removeProperty("--" + k.replace("2", "-2")));
    const pre = BTI.PRESETS[s.preset] || BTI.PRESETS.crimson, custom = (s.colors[isDark() ? "dark" : "light"]) || {};
    const vars = Object.assign({ brand: pre.brand, brand2: pre.brand2, accent: pre.accent }, custom);
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty("--" + k.replace("2", "-2"), v));
    root.style.setProperty("--fs", s.fontScale); root.style.setProperty("--radius", s.radius + "px");
    document.body.classList.toggle("compact", s.density === "compact");
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = vars.brand;
  }
  if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (BTI.settings.theme === "auto") applyTheme(); });

  /* =====================  ROUTER + PAGE REGISTRY  ===================== */
  const PAGES = { home: "Home", input: "Patient & results entry", results: "Results", train: "Data & ML engine", reference: "Reference & glossary", manual: "Manual", settings: "Settings", about: "About" };
  BTI.pages = {}; BTI.pageGate = {};
  /* other modules register their own page: BTI.registerPage(id, title, render(el), {gate:'integrationKey'}) */
  BTI.registerPage = function (id, title, render, opts) {
    PAGES[id] = title; BTI.pages[id] = render; if (opts && opts.gate) BTI.pageGate[id] = opts.gate;
    if (!document.getElementById(id)) { const sec = document.createElement("section"); sec.id = id; sec.className = "page"; document.querySelector("main.container").appendChild(sec); }
  };
  const IC = { models: "M12 2l8 4.5v9L12 20l-8-4.5v-9zM4 6.5L12 11l8-4.5M12 11v9", home: "M3 11l9-8 9 8M5 10v10h14V10", dashboard: "M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z", input: "M12 5v14M5 12h14", import: "M12 3v12M7 10l5 5 5-5M4 20h16", results: "M4 20V10M10 20V4M16 20v-7M22 20H2", aiinterp: "M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z", morph: "M12 3a5 5 0 100 10 5 5 0 000-10zM8 21c0-3 2-5 4-5s4 2 4 5", aimorph: "M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M8 12h8M12 8v8", compare: "M4 17l5-6 4 4 7-9", records: "M5 4h14v16H5zM9 9h6M9 13h6", converter: "M7 7h13l-4-4M17 17H4l4 4", explain: "M4 5h16v11H9l-5 4z", train: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3", reports: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6", reflib: "M5 4h5v16H5zM12 6h3v14h-3zM17.5 5.5l3 .8-3.6 13.7-3-.8", formulas: "M4 6h16M8 6l-2 12M16 6l2 12M5 12h14", admin: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z", reference: "M4 5h16M4 12h16M4 19h10", manual: "M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 115 0c0 1.7-2.5 2-2.5 4M12 17h.01", settings: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0", about: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5h.01" };
  const NAVALIAS = { aimorph: "morph", film: "morph" }, GROUPS = { morph: [["morph", "Manual morphology"], ["aimorph", "AI morphology"], ["film", "Blood film pipeline"]] }, KW = { morph: "ai morphology blood film pipeline manual" };
  const NAV = [["Overview", ["home", "dashboard"]], ["Clinical intelligence", ["input", "import", "results", "fusion", "aiinterp", "compare", "trends", "records"]], ["Laboratory", ["morph", "gallery", "qc", "clinqc", "analyzers", "verify", "converter", "dictionary", "labprofiles"]], ["AI & research", ["models", "benchmark", "train", "research", "readers", "experiments", "evidence", "sandbox"]], ["Reports", ["reports", "formulas", "reflib"]], ["Administration", ["admin", "settings", "reference", "manual", "selftest", "about"]]];
  const NAVLABEL = { clinqc: "ClinQC link", fusion: "Integrated view", trends: "Trends over time", film: "Blood film pipeline", readers: "Reader study", experiments: "Experiments & monitoring", models: "Trained models", benchmark: "Model benchmark", home: "Home", dashboard: "Dashboard", input: "Patient & results", import: "Batch import", results: "Results", aiinterp: "AI interpretation", morph: "Morphology", aimorph: "AI morphology", compare: "Comparison", records: "Patients & records", converter: "Unit converter", qc: "Quality control", analyzers: "Analyzers", dictionary: "Test dictionary", gallery: "Image gallery", selftest: "Self-test", research: "Research centre", evidence: "Evidence & Knowledge", sandbox: "Engine Sandbox", verify: "Method verification", labprofiles: "Laboratory profiles", explain: "Clinical explanations", train: "ML engine & data", reflib: "Reference library", formulas: "Formula manager", admin: "Administration", reports: "Reports", reference: "Reference & glossary", manual: "Manual", settings: "Settings", about: "About" };
  /* sidebar: groups fold away so the list stays short; the group holding the open page opens itself; a filter box finds any page */
  const navOpen = () => { try { return BTI.store.get("navOpen", "Clinical intelligence"); } catch (e) { return "Clinical intelligence"; } };
  const setOpen = g => { $$("#nav .nav-grp").forEach(x => { const shut = x.dataset.g !== g; x.classList.toggle("shut", shut); const h = x.querySelector(".nav-sep"); if (h) h.setAttribute("aria-expanded", String(!shut)); }); try { BTI.store.set("navOpen", g || ""); } catch (e) { /* not saved */ } };
  function navBtn(id) { const lbl = BTI.i18n ? BTI.i18n.t(NAVLABEL[id] || PAGES[id]) : (NAVLABEL[id] || PAGES[id]); return `<button data-page="${id}"${KW[id] ? ` data-kw="${KW[id]}"` : ""}><i><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[id] || IC.about}"/></svg></i>${lbl}${id === "results" ? ' <span class="dot" id="navDot" hidden></span>' : ""}</button>`; }
  function buildNav() {
    const open = navOpen();
    const listed = new Set(NAV.flatMap(x => x[1]).concat(Object.keys(NAVALIAS))), extra = Object.keys(PAGES).filter(id => !listed.has(id));
    const groups = extra.length ? NAV.concat([["More", extra]]) : NAV;
    $("#nav").innerHTML = `<input id="navFilter" class="nav-filter" type="search" placeholder="Find a page…" aria-label="Find a page" autocomplete="off">` + groups.map(([g, ids]) => {
      const items = ids.filter(id => id in PAGES).map(navBtn).join("");
      if (g === "Overview") return items;
      const closed = g !== open, lbl = BTI.i18n ? BTI.i18n.t(g) : g;
      return `<div class="nav-grp${closed ? " shut" : ""}" data-g="${g}"><div class="nav-sep" role="button" tabindex="0" aria-expanded="${!closed}"><span>${lbl}</span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></div><div class="nav-items">${items}</div></div>`;
    }).join("");
    $$("#nav .nav-sep").forEach(h => {
      const tog = () => { const grp = h.parentNode; setOpen(grp.classList.contains("shut") ? grp.dataset.g : ""); };
      h.onclick = tog; h.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tog(); } };
    });
    const f = $("#navFilter"); f.oninput = () => {
      const q = f.value.trim().toLowerCase(), nav = $("#nav"); nav.classList.toggle("filtering", !!q);
      $$("#nav button[data-page]").forEach(b => { b.hidden = !!q && !(b.textContent + " " + (b.dataset.kw || "")).toLowerCase().includes(q); });
      $$("#nav .nav-grp").forEach(g => { g.hidden = !!q && !g.querySelector("button[data-page]:not([hidden])"); });
    };
    const on = location.hash.replace("#/", ""); if (on && PAGES[on]) openGroupOf(on);
  }
  function openGroupOf(id) { const b = $('#nav [data-page="' + id + '"]'), g = b && b.closest(".nav-grp"); if (g && g.classList.contains("shut")) setOpen(g.dataset.g); }
  function drawGroupBar(id) {
    let bar = $("#grpBar"); if (!bar) { bar = document.createElement("div"); bar.id = "grpBar"; bar.className = "tabs res-top"; const m = document.querySelector("main.container"); m.insertBefore(bar, m.firstChild); }
    const g = GROUPS[NAVALIAS[id] || id]; bar.hidden = !g; if (!g) return;
    bar.innerHTML = g.map(([k, l]) => `<button type="button" data-go="${k}" class="${k === id ? "on" : ""}">${l}</button>`).join("");
  }
  function setResTab(t) { S.resTab = t; const ex = t === "explain"; $("#resPaneAnalysis").hidden = ex; $("#resPaneExplain").hidden = !ex; $$("#resTop button").forEach(b => b.classList.toggle("on", b.dataset.rtab === t)); if (ex) renderExplain(); }
  function show(id, noHash) {
    if (id === "explain") { S.resTab = "explain"; id = "results"; } else if (id === "results" && !S.keepTab) S.resTab = "analysis";
    if (!PAGES[id]) id = "home";
    const gk = BTI.pageGate[id];
    $$(".page").forEach(p => p.classList.toggle("active", p.id === id));
    $$("#nav button[data-page]").forEach(b => b.classList.toggle("on", b.dataset.page === (NAVALIAS[id] || id))); openGroupOf(NAVALIAS[id] || id); drawGroupBar(id);
    $("#topTitle").textContent = BTI.i18n ? BTI.i18n.t(NAVLABEL[id] || PAGES[id]) : PAGES[id]; $("#side").classList.remove("open");
    if (!noHash && location.hash !== "#/" + id) history.replaceState(null, "", "#/" + id);
    if (id === "results") { renderResultsPage(); setResTab(S.resTab || "analysis"); }
    if (id === "train") renderTrain();
    if (id === "reference") renderReference();
    if (id === "settings") renderSettings();
    if (BTI.pages[id]) {
      const el = document.getElementById(id);
      if (gk && !BTI.integrations.on(gk)) el.innerHTML = `<div class="card empty"><h3>This feature is switched off</h3><p>${esc(BTI.integrations.why(gk))}</p><button class="btn primary" data-go="admin">Open Administration</button></div>`;
      else { try { BTI.pages[id](el); } catch (e) { el.innerHTML = `<div class="card empty"><h3>This page failed to render</h3><p class="mini">${esc(e.message)}</p></div>`; console.error(e); } }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.showPage = show; /* backwards compatible with the original app */

  /* =====================  FORM  ===================== */
  const unitOpts = p => { const L = BTI.units.list(p.id); return L.length > 1 ? `<select class="unit-sel" data-unit="${p.id}" aria-label="${esc(p.f)} unit">${L.map(u => `<option ${u === BTI.units.internal(p.id) ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>` : `<small>${esc(p.u)}</small>`; };
  function buildForm() {
    $("#groups").innerHTML = BTI.GROUPS.map((g, gi) => {
      const items = BTI.PARAMS.filter(p => p.g === gi).map(p => `<div class="field"><label for="${p.key}">${esc(p.f)} ${unitOpts(p)}</label><input id="${p.key}" data-pid="${p.id}" type="number" step="${p.step || "any"}" inputmode="decimal"><div class="hint" id="h_${p.key}"></div></div>`).join("");
      return `<details class="grp" ${gi < 2 ? "open" : ""}><summary>${g}<span>${BTI.PARAMS.filter(p => p.g === gi).length} fields</span></summary><div class="inner grid g4">${items}</div></details>`;
    }).join("");
    $("#chips").innerHTML = BTI.MORPH_TAGS.concat(["Recent travel", "Fever"]).map(c => `<span class="chip" data-t="${esc(c)}">${esc(c)}</span>`).join("");
    $("#profileOverride").innerHTML = `<option value="">Automatic (recommended)</option>` + Object.entries(BTI.PROFILES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    $$("#groups input, #groups select").forEach(i => i.addEventListener("input", () => { refreshHints(); autosaveDraft(); }));
    ["gender", "age", "age_unit", "pregnant", "trimester", "profileOverride"].forEach(id => { const e = document.getElementById(id); e.addEventListener("input", () => { refreshHints(); autosaveDraft(); }); e.addEventListener("change", () => { refreshHints(); autosaveDraft(); }); });
    ["patient_name", "patient_id", "sample_date", "laboratory", "treatment", "overrideReason", "clinical_details"].forEach(id => document.getElementById(id).addEventListener("input", autosaveDraft));
    $$("#chips .chip").forEach(c => c.addEventListener("click", () => toggleChip(c)));
    $("#clinical_details").addEventListener("input", syncChips);
    $("#openConv").onclick = () => BTI.openConverter && BTI.openConverter();
    refreshHints();
  }
  function toggleChip(c) {
    const t = c.dataset.t, ta = $("#clinical_details"), parts = ta.value.split(",").map(s => s.trim()).filter(Boolean);
    const i = parts.findIndex(p => p.toLowerCase() === t.toLowerCase()); if (i >= 0) parts.splice(i, 1); else parts.push(t);
    ta.value = parts.join(", "); syncChips(); autosaveDraft();
  }
  function syncChips() { const v = val("clinical_details").toLowerCase(); $$("#chips .chip").forEach(c => c.classList.toggle("on", v.includes(c.dataset.t.toLowerCase()))); }
  const unitOf = p => { const e = $(`[data-unit="${p.id}"]`); return e ? e.value : BTI.units.internal(p.id); };
  const unitF = p => BTI.units.factor(p.id, unitOf(p)) || 1;

  /* autosave draft (form only) */
  let draftT = null;
  function autosaveDraft() {
    clearTimeout(draftT); draftT = setTimeout(() => {
      const snap = {}; $$("#input input, #input select, #input textarea").forEach(e => { if (e.id && e.type !== "file") snap[e.id] = e.value; else if (e.dataset.unit) snap["u:" + e.dataset.unit] = e.value; });
      $$("#input [data-unit]").forEach(e => { snap["u:" + e.dataset.unit] = e.value; });
      BTI.store.set("draft", { ts: Date.now(), snap }); const st = $("#draftState"); if (st) st.textContent = "Draft saved " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    }, 600);
  }
  function restoreDraft() {
    const d = BTI.store.get("draft", null); if (!d || !d.snap || !Object.keys(d.snap).some(k => d.snap[k] && !/^u:|^age_unit$|^trimester$/.test(k))) return false;
    Object.entries(d.snap).forEach(([k, v]) => { const e = k.startsWith("u:") ? $(`[data-unit="${k.slice(2)}"]`) : document.getElementById(k); if (e) e.value = v; });
    syncChips(); refreshHints(); const st = $("#draftState"); if (st) st.textContent = "Draft restored from " + new Date(d.ts).toLocaleString("en-GB"); return true;
  }

  function profileSummary(d) {
    BTI.syncCtx(d); const pr = BTI.refs.current(), src = BTI.refs.sourcesUsed(d.gender, d.age), warn = Object.keys(src).filter(k => k.includes("⚠"));
    const set = BTI.refs.activeSet();
    return { pr, html: `<div class="pb-main"><span class="pill ${pr.override ? "warn" : pr.manualNeeded || pr.assumed ? "mute" : "ok"}">${pr.override ? "Manual profile" : pr.manualNeeded ? "Selection required" : "Auto-selected"}</span> <b>${esc(pr.id ? BTI.PROFILES[pr.id] || pr.id : "No profile selected")}</b></div>
      <div class="mini">${pr.why.map(esc).join(" ")}</div>
      <div class="mini">Reference source: ${Object.keys(src).length ? Object.keys(src).map(esc).join(" · ") : "<b>none — results will show “not assessed”</b>"}${set ? ` · active set: ${esc(set.name)}` : ""}${BTI.integrations.on("refLibrary") ? "" : " · internal library OFF"}</div>
      ${(pr.warnings || []).length ? `<div class="alert warn" style="margin:6px 0 0"><b>Check patient details</b>${pr.warnings.map(esc).join(" · ")}</div>` : ""}
      ${warn.length ? `<div class="alert warn" style="margin:6px 0 0"><b>Age-specific intervals missing for some tests</b>The adult interval is shown for those tests and is flagged. Load a paediatric reference set in Reference library.</div>` : ""}` };
  }
  function refreshHints() {
    const raw = collectData(true), d = BTI.normaliseInput(raw); let n = 0;
    $("#pregField").hidden = !(raw.gender === "F" && (d.age == null || d.age >= 10));
    const ps = profileSummary(d); $("#profileBox").innerHTML = ps.html;
    BTI.PARAMS.forEach(p => {
      const el = document.getElementById(p.key), h = $("#h_" + p.key), rg = BTI.getRange(p, raw.gender, d.age, BTI.settings.ranges), f = unitF(p);
      el.classList.remove("low", "high", "normal");
      h.textContent = rg ? `${fmt(rg[0] / f)}–${fmt(rg[1] / f)}` : "no interval";
      const v = numOrNull(el.value); if (v == null) return; n++;
      if (BTI.settings.showFlagsOnInput && rg) { const iv = v * f; el.classList.add(iv < rg[0] ? "low" : iv > rg[1] ? "high" : "normal"); }
    });
    $("#fillMeter").style.width = Math.round(n / BTI.PARAMS.length * 100) + "%"; $("#fillText").textContent = `${n} / ${BTI.PARAMS.length} entered`;
  }
  /* returns data in INTERNAL units; entered{} remembers the original value + unit (originals are never discarded) */
  function collectData(light) {
    const g = val("gender"), av = num("age"), au = val("age_unit") || "years";
    const d = { patient_name: val("patient_name"), patient_id: val("patient_id"), age_value: av, age_unit: au, age: av == null ? null : BTI.refs.daysToYears(BTI.refs.ageToDays(av, au)), gender: g,
      sample_date: val("sample_date"), laboratory: val("laboratory"), treatment: val("treatment"), pregnant: g !== "M" && val("pregnant") === "1", trimester: +val("trimester") || 1, entered: {} };
    const po = val("profileOverride"); if (po) d.profile_override = { profile: po, reason: val("overrideReason") };
    BTI.PARAMS.forEach(p => { const v = num(p.key); if (v == null) { d[p.key] = null; return; } const u = unitOf(p), f = unitF(p); d[p.key] = v * f; if (u !== BTI.units.internal(p.id)) d.entered[p.key] = { value: v, unit: u }; });
    d.clinical_details = val("clinical_details"); return d;
  }
  function fillForm(d) {
    clearForm(true);
    ["patient_name", "patient_id", "gender", "clinical_details", "sample_date", "laboratory", "treatment"].forEach(k => { if (d[k] != null) document.getElementById(k).value = d[k]; });
    if (d.age_value != null) { $("#age").value = d.age_value; $("#age_unit").value = d.age_unit || "years"; } else if (d.age != null) { $("#age").value = d.age; $("#age_unit").value = "years"; }
    if (d.pregnant) { $("#pregnant").value = "1"; $("#trimester").value = String(d.trimester || 1); }
    if (d.profile_override) { $("#profileOverride").value = d.profile_override.profile || ""; $("#overrideReason").value = d.profile_override.reason || ""; }
    BTI.PARAMS.forEach(p => { if (d[p.key] == null) return; const e = d.entered && d.entered[p.key]; if (e) { const u = $(`[data-unit="${p.id}"]`); if (u) u.value = e.unit; document.getElementById(p.key).value = e.value; } else document.getElementById(p.key).value = d[p.key]; });
    syncChips(); refreshHints(); autosaveDraft();
  }
  function clearForm(keepResults) {
    $$("#input input, #input textarea").forEach(e => { if (e.type !== "file") e.value = ""; }); $("#gender").value = ""; $("#age_unit").value = "years"; $("#pregnant").value = ""; $("#profileOverride").value = "";
    $$("#input [data-unit]").forEach(e => { e.value = BTI.units.internal(e.dataset.unit); });
    BTI.images.clear(); syncChips(); refreshHints();
    if (!keepResults) { S.last = null; S.chat = []; $("#navDot").hidden = true; BTI.store.del("draft"); const st = $("#draftState"); if (st) st.textContent = ""; }
  }

  /* =====================  DEMOS  ===================== */
  const DEMOS = {
    iron: { gender: "F", age: 34, wbc: 6.8, rbc: 4.2, hb: 8.6, hct: .27, mcv: 64, mch: 20.5, mchc: 31.9, rdw: 17.2, plt: 480, ferritin: 6, iron: 4, tibc: 78, clinical_details: "Pencil cells, hypochromic" },
    b12: { gender: "M", age: 62, wbc: 3.6, rbc: 2.9, hb: 9.1, hct: .31, mcv: 107, mch: 31.4, mchc: 29.4, rdw: 16.5, plt: 118, neut_abs: 1.6, b12: 120, folate: 8, clinical_details: "Macro-ovalocytes, hypersegmented neutrophils" },
    infl: { gender: "M", age: 55, wbc: 16.4, rbc: 4.4, hb: 12.6, hct: .38, mcv: 86, mch: 28.6, mchc: 33.2, rdw: 14, plt: 410, neut_abs: 12.9, lymph_abs: 2.1, crp: 142, esr: 68, clinical_details: "Toxic granulation, left shift, fever" },
    thal: { gender: "F", age: 24, wbc: 6.2, rbc: 6.1, hb: 11.8, hct: .37, mcv: 61, mch: 19.3, mchc: 31.8, rdw: 13.2, plt: 260, ferritin: 78, clinical_details: "Target cells" },
    haem: { gender: "F", age: 29, wbc: 9.8, rbc: 2.7, hb: 8.2, hct: .25, mcv: 93, mch: 30.4, mchc: 32.8, rdw: 20.8, plt: 310, bilirubin: 58, ldh: 640, clinical_details: "Spherocytes, polychromasia" }
  };
  function loadDemo(k) { fillForm(Object.assign({ patient_name: "Example case" }, DEMOS[k])); runAnalysis(); }

  /* =====================  RUN & RESULTS  ===================== */
  /* status grading: written status + colour (never colour alone) */
  BTI.criticalFor = function (id, v) {
    const c = BTI.settings.config.critical, m = { hb: v < c.hbLow || v > c.hbHigh, wbc: v < c.wbcLow || v > c.wbcHigh, neu: v < c.neuSevere, plt: v < c.pltVeryLow || v > c.pltHigh };
    return !!m[id];
  };
  BTI.statusOf = function (p, v, rg) {
    if (!rg) return { k: "na", t: "Not assessed", dir: "" };
    if (v >= rg[0] && v <= rg[1]) return { k: "normal", t: "Within interval", dir: "" };
    const dir = v < rg[0] ? "low" : "high", span = (rg[1] - rg[0]) || 1, dev = (dir === "low" ? rg[0] - v : v - rg[1]) / span;
    if (BTI.criticalFor(p.id, v)) return { k: "crit", t: "Critical — urgent review", dir };
    return dev < 0.25 ? { k: "mild", t: dir === "low" ? "Mildly low" : "Mildly high", dir } : { k: "sig", t: dir === "low" ? "Significantly low" : "Significantly high", dir };
  };

  function mlPredict(d) {
    if (!BTI.integrations.on("ml") || !S.model || !S.useModel) return null;
    const x = BTI.ml.caseToX(d), has = S.model.features.filter(f => x[f] != null).length; if (has < 3) return null;
    return { top: BTI.ml.predict(S.model, x).slice(0, 3), model: { trained: S.model.trainedAt, nTrain: S.model.nTrain, nTest: S.model.nTest, acc: S.model.metrics.accuracy } };
  }
  function runAnalysis(opts) {
    opts = opts || {};
    const d = collectData();
    if (!BTI.PARAMS.some(p => d[p.key] != null)) { toast("Enter at least one laboratory value.", true); return; }
    if (d.profile_override && !String(d.profile_override.reason || "").trim()) { toast("A reference-profile override needs a reason (it is saved in the audit log).", true); $("#overrideReason").focus(); return; }
    if (d.profile_override) { const key = JSON.stringify(d.profile_override); if (S.lastOverride !== key) { BTI.audit("refprofile.override", `${d.patient_id || "no id"} → ${d.profile_override.profile}: ${d.profile_override.reason}`); S.lastOverride = key; } }
    S.last = { data: d, ts: Date.now() }; S.chat = []; S.dirty = false; S.last.ai = null; computeLast();
    let saveOk = true;
    if (BTI.clinqc && BTI.clinqc.config().enabled && BTI.clinqc.config().confirmSave) {
      const bad = BTI.clinqc.alerts(S.last.full.insight, BTI.clinqc.getCache()).filter(x => x.sev === "crit");
      if (bad.length) { saveOk = confirm("ClinQC reports a QC failure:\n\n" + bad.map(x => x.t).join("\n") + "\n\nSave this analysis to the patient records anyway?"); BTI.audit(saveOk ? "clinqc.saved_despite_failure" : "clinqc.save_declined", bad.map(x => x.t).join("; ")); }
    }
    if (saveOk && BTI.settings.autoRecord !== false && BTI.can("enter")) { S.last.record = BTI.db.saveAnalysis(S.last, { morph: BTI.getMorphRecord ? BTI.getMorphRecord() : null }); }
    BTI.emit("analysis:done", S.last);
    $("#navDot").hidden = false; if (!opts.stay) show("results");
  }
  function computeLast() {
    const morph = BTI.getMorphRecord ? BTI.getMorphRecord() : null;
    S.last.full = BTI.runFull(S.last.data, { extraMorph: BTI.images.tagText(), manualMorph: morph });
    S.last.full.ml = mlPredict(S.last.full.data);
    S.last.morph = morph;
    const rec = S.last.record || { id: null, patientId: S.last.data.patient_id, sampleDate: S.last.data.sample_date, ts: S.last.ts, hash: BTI.db.hashOf(S.last.full.data) };
    S.last.prev = BTI.integrations.on("history") ? BTI.db.previous(rec) : null;
    S.last.delta = BTI.integrations.on("history") ? BTI.db.delta(S.last.full.data, S.last.prev) : [];
  }
  BTI.current = () => S.last;

  function renderResultsPage() {
    if (!S.last) { $("#resultsEmpty").hidden = false; $("#resultsBody").hidden = true; return; }
    if (S.dirty) { computeLast(); S.dirty = false; }
    $("#resultsEmpty").hidden = true; $("#resultsBody").hidden = false; renderResults();
  }

  function rangeBar(val, lo, hi) {
    const span = (hi - lo) || 1, min = lo - span * .7, max = hi + span * .7, pos = x => Math.max(2, Math.min(98, (x - min) / (max - min) * 100));
    return `<div class="bar"><i class="rng" style="left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%"></i><b class="dot" style="left:${pos(val)}%"></b></div>`;
  }

  function renderResults() {
    const { full } = S.last, d = full.data, a = full.insight, sup = full.supplied, ip = full.interp, fr = a.formulas || { rows: [] };
    const sexTxt = d.gender === "M" ? "male" : d.gender === "F" ? "female" : "sex not specified";
    const ageTxt = d.age_value != null ? `${d.age_value} ${d.age_unit}` : "age not given";
    $("#metaLine").textContent = `${d.patient_name ? d.patient_name + " · " : ""}${d.patient_id ? "ID " + d.patient_id + " · " : ""}${ageTxt} · ${sexTxt}${d.sample_date ? " · sampled " + d.sample_date : ""}${d.laboratory ? " · " + d.laboratory : ""} · analysed ${new Date(S.last.ts).toLocaleString("en-GB")}`;
    const H = [];

    /* alerts */
    const al = a.alerts.map(x => `<div class="alert ${x.sev}"><b>${esc(x.t)}</b>${esc(x.why)}</div>`);
    if (full.safety.length) al.push(`<div class="alert crit"><b>Safety / escalation flags (rule table)</b><ul style="margin:4px 0 0;padding-left:18px">${full.safety.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`);
    if (!d.gender) al.push(`<div class="alert warn"><b>Sex not selected</b>Several of your supplied rules are sex-specific (iron deficiency, anaemia of chronic disease, dehydration, raised Hb) and cannot trigger. Select sex on the input page for the full rule set.</div>`);
    const dflag = S.last.delta.filter(x => x.flagged);
    if (dflag.length) al.push(`<div class="alert warn"><b>Delta check — large change from the previous result</b>${dflag.map(x => `${esc(BTI.BY_ID[x.id].f)} ${fmt(x.prev)} → ${fmt(x.cur)} (${x.pct > 0 ? "+" : ""}${x.pct.toFixed(0)}%, limit ±${x.limit}%)`).join(" · ")}. Consider sample identity, transfusion/treatment, or a true change.</div>`);
    ((BTI.qcAlerts ? BTI.qcAlerts(a) : []).concat(BTI.clinqc ? BTI.clinqc.alerts(a, BTI.clinqc.getCache()) : [])).forEach(x => al.push(`<div class="alert ${x.sev}"><b>${esc(x.t)}</b>${esc(x.why)}</div>`));
    H.push(al.join(""));

    /* reference profile + source banner */
    const srcs = Object.keys(full.sources || {});
    H.push(`<div class="card profile-box"><div class="pb-main"><span class="pill ${full.profile && full.profile.override ? "warn" : "ok"}">${full.profile && full.profile.override ? "Manual profile" : "Reference profile"}</span> <b>${esc(full.profile && full.profile.id ? BTI.PROFILES[full.profile.id] || full.profile.id : "No profile selected")}</b></div>${full.profile && (full.profile.warnings || []).length ? `<div class="alert warn" style="margin:6px 0 0"><b>Check patient details</b>${full.profile.warnings.map(esc).join(" · ")}</div>` : ""}
      <div class="mini">${full.profile ? full.profile.why.map(esc).join(" ") : ""}</div>
      <div class="mini"><b>Reference source:</b> ${srcs.length ? srcs.map(esc).join(" · ") : "none available — values are shown as “not assessed”"}</div>
      ${srcs.some(x => x.includes("⚠")) ? `<div class="mini" style="color:var(--warn)"><b>⚠ Adult intervals were used for some tests because no age-specific interval is loaded.</b> Load your laboratory's paediatric set in Reference library.</div>` : ""}</div>`);

    /* summary: visual strip */
    (function () {
      const cnt = { normal: 0, mild: 0, sig: 0, crit: 0, na: 0 }, tiles = [];
      BTI.PARAMS.forEach(p => { const v = a.v[p.id]; if (v == null) return; const st = BTI.statusOf(p, v, a.rng[p.id]); cnt[st.k]++; tiles.push({ p, v, st, rg: a.rng[p.id] }); });
      tiles.sort((x, y) => ({ crit: 0, sig: 1, mild: 2, na: 4, normal: 3 }[x.st.k] - { crit: 0, sig: 1, mild: 2, na: 4, normal: 3 }[y.st.k]));
      const top = tiles.slice(0, 6).map(t => BTI.viz.gauge(t.p, t.v, t.rg, t.st)).join("");
      H.push(`<div class="res-viz"><div class="card">${BTI.viz.donut([{ label: "Within interval", v: cnt.normal, color: BTI.viz.C.ok }, { label: "Mildly outside", v: cnt.mild, color: BTI.viz.C.mild }, { label: "Significantly outside", v: cnt.sig, color: BTI.viz.C.sig }, { label: "Critical", v: cnt.crit, color: BTI.viz.C.crit }, { label: "Not assessed", v: cnt.na, color: BTI.viz.C.na }], { big: a.entered, small: "of " + a.total + " entered", label: "Result status" })}
        <div class="mini" style="margin-top:8px">${ip ? ip.findings.length : 0} automated findings · ${full.summary.findings} rule-table findings (${full.summary.high} high, ${full.summary.critical} critical) · ${a.patterns.length} patterns worth considering</div></div>
        <div class="card"><h3 class="card-title">Values furthest from their interval</h3><div class="gauges">${top || '<p class="mini">No values entered.</p>'}</div></div></div>`);
    })();

    /* evidence trace: which formulas, inputs, reference source and engines produced what is shown */
    (function () {
      const rows = ((a.formulas || {}).rows || []).filter(r => r.status === "ok");
      const lim = id => { const f = BTI.formulas.library().find(x => x.id === id); return f && f.note ? f.note : ""; };
      const inputsOf = r => { try { return BTI.formulas.variables(r.expr).filter(n => a.v[n] != null || (a.formulas.values && a.formulas.values[n] != null)).map(n => `${n} = ${fmt(a.v[n] != null ? a.v[n] : a.formulas.values[n])}`).join(", "); } catch (e) { return ""; } };
      H.push(`<details class="card"><summary><b>Evidence trace</b> <span class="mini">how each calculated value and finding was derived</span></summary>
        <p class="mini"><b>Reference interval source:</b> ${srcs.length ? srcs.map(esc).join(" · ") : "none"} · <b>Profile:</b> ${esc(full.profile && full.profile.id ? BTI.PROFILES[full.profile.id] || full.profile.id : "none selected")}</p>
        <p class="mini"><b>Clinical review of rules:</b> ${(() => { const r = BTI.store.get("rulesReview", null); return r ? `signed off by ${esc(r.by)} on ${esc(r.date)}` : "<b>not clinically reviewed</b>"; })()}</p>
        <p class="mini"><b>Engines that produced output:</b> deterministic formulas (${rows.length} calculated), supplied rule table (${full.summary.findings} findings), weighted pattern engine (${a.patterns.length} patterns)${ip ? `, rule interpretation (${ip.findings.length} findings)` : ""}. AI, ML and morphology outputs are shown separately and are not merged into these.</p>
        ${rows.length ? `<table><thead><tr><th>Calculated value</th><th>Result</th><th>Formula</th><th>Inputs used</th><th>Source / limitation</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${fmt(r.value)} ${esc(r.unit || "")}</td><td class="mini"><code>${esc(r.expr)}</code></td><td class="mini">${esc(inputsOf(r))}</td><td class="mini">${esc(r.source || "")} ${esc(lim(r.id))}</td></tr>`).join("")}</tbody></table>` : '<p class="mini">No formulas could be calculated from the entered values.</p>'}
        <p class="mini">For each pattern below, the “Supporting”, “Arguing against” and “Missing information” lists show the evidence used.</p></details>`);
    })();

    /* system overview */
    H.push(`<div class="sys-grid">${a.systems.map(s => `<div class="sys ${s.status}"><b>${esc(s.name)}</b><small>${esc(s.detail)}</small></div>`).join("")}</div>`);

    /* automated interpretation (engine 2: rules/thresholds, independent of AI) */
    if (ip) {
      H.push(`<h3 class="sec-title">Automated interpretation <span class="mini">rule engine · independent of AI · age-specific intervals</span></h3><div class="card"><p style="margin:0 0 8px"><b>${esc(ip.description)}</b></p>
        ${ip.findings.length ? `<div style="overflow:auto"><table><thead><tr><th>Finding</th><th>Evidence</th><th>Basis</th></tr></thead><tbody>${ip.findings.map(f => `<tr><td><b>${esc(f.label)}</b></td><td class="mini">${esc(f.detail)}</td><td class="mini">${esc(f.basis || "")}</td></tr>`).join("")}</tbody></table></div>` : ""}
        <p class="mini" style="margin:8px 0 0">Thresholds can be changed in Administration → Rules. Pattern descriptions are not diagnoses.</p></div>`);
    }

    /* rule-table findings */
    H.push(`<h3 class="sec-title">Rule-table findings <span class="mini">your supplied Excel / SOP rules</span></h3>`);
    H.push(sup.length ? sup.map(r => `<div class="finding ${esc(r.severity)}"><h4>${esc(r.condition)} <span class="sev ${esc(r.severity)}">${esc(r.severity)}</span></h4>
      <p><b>Reasoning:</b> ${esc(r.explanation)}</p>${r.suggestion ? `<p><b>Suggestion:</b> ${esc(r.suggestion)}</p>` : ""}${r.suggestion2 ? `<p><b>Additional consideration:</b> ${esc(r.suggestion2)}</p>` : ""}</div>`).join("")
      : `<div class="card">No supplied rule was triggered by the entered values. This does not mean the results are clinically normal — see pattern evidence below.</div>`);

    /* pattern evidence */
    H.push(`<h3 class="sec-title">Pattern evidence <span class="mini">weighted findings — not a probability</span></h3>`);
    H.push(a.patterns.length ? a.patterns.map(r => `<div class="pat"><header><h4>${esc(r.title)}</h4><div class="meter" title="Weight of evidence found vs available"><i style="width:${Math.round(r.strength * 100)}%"></i></div><span class="lvl ${r.level}">${r.level === "strong" ? "Strong match" : r.level === "moderate" ? "Moderate match" : "Possible"}</span></header>
      <div class="body"><div><h5>Supporting findings</h5><ul>${r.got.map(x => `<li>${esc(x)}</li>`).join("") || "<li class='mini'>None</li>"}</ul></div>
      <div><h5>Arguing against</h5><ul>${r.against.map(x => `<li>${esc(x)}</li>`).join("") || "<li class='mini'>Nothing found</li>"}</ul></div>
      <div><h5>Would sharpen this</h5><ul>${r.miss.map(x => `<li>${esc(x)}</li>`).join("") || "<li class='mini'>All relevant fields entered</li>"}</ul></div>
      <div class="wide"><h5>Ideas to discuss</h5><ul>${r.steps.map(x => `<li>${esc(x)}</li>`).join("")}</ul><div class="mini" style="margin-top:6px">Evidence coverage ${Math.round(r.cover * 100)}% of what this pattern looks for.</div></div></div></div>`).join("")
      : `<div class="card">No pattern reached the threshold with the information entered. That means these rules found nothing to suggest, not that the results are normal.</div>`);

    /* manual morphology summary (separate record, never edited by AI) */
    if (S.last.morph && BTI.morphSummaryHTML) { const mh = BTI.morphSummaryHTML(S.last.morph); if (mh) H.push(`<h3 class="sec-title">Manual morphology <span class="mini">your own observations · separate record</span></h3><div class="card">${mh}</div>`); }

    /* ML second opinion (engine 5, optional) */
    if (full.ml) {
      H.push(`<h3 class="sec-title">Machine-learning engine <span class="mini">experimental · separate from rules and AI</span></h3><div class="ml-box">${full.ml.top.map(p => `<div class="pred"><span>${esc(p.label)}</span><div class="meter" style="width:100%"><i style="width:${Math.round(p.score * 100)}%"></i></div><b>${Math.round(p.score * 100)}%</b></div>`).join("")}
        <p class="mini" style="margin:8px 0 0">Trained in this browser on ${full.ml.model.nTrain} imported rows (hold-out accuracy ${(full.ml.model.acc * 100).toFixed(0)}%, n=${full.ml.model.nTest}). Scores are relative and uncalibrated; the model only knows the labels it was shown. Not clinically validated.</p></div>`);
    }

    /* engine comparison */
    if (BTI.comparisonHTML) H.push(`<h3 class="sec-title">Engine comparison <span class="mini">where the independent engines agree and disagree</span></h3>` + BTI.comparisonHTML(S.last));

    /* AI */
    H.push(`<h3 class="sec-title">AI explanation <span class="mini">explains the engine output — optional · separate engine</span></h3><div id="aiPanel"></div>`);

    /* values */
    const rows = BTI.PARAMS.filter(p => a.v[p.id] != null).map(p => {
      const rg = a.rng[p.id], st = BTI.statusOf(p, a.v[p.id], rg), ri = a.refInfo && a.refInfo[p.id], en = d.entered && d.entered[p.key];
      const prev = S.last.delta.find(x => x.id === p.id);
      return `<tr><td><b>${esc(p.f)}</b></td><td>${fmt(a.v[p.id])} <span class="mini">${esc(p.u)}</span>${en ? `<div class="mini">entered ${fmt(en.value)} ${esc(en.unit)}</div>` : ""}</td><td class="mini">${rg ? `${fmt(rg[0])}–${fmt(rg[1])}` : "—"}${ri ? `<div class="src">${esc(ri.source)}${ri.fallback ? " (fallback)" : ""}</div>` : ""}</td><td>${rg ? rangeBar(a.v[p.id], rg[0], rg[1]) : ""}</td><td><span class="tag s-${st.k}">${esc(st.t)}</span></td>${S.last.delta.length ? `<td class="mini">${prev ? `${prev.pct > 0 ? "+" : ""}${prev.pct.toFixed(0)}%` : ""}</td>` : ""}</tr>`;
    }).join("");
    H.push(`<h3 class="sec-title">Laboratory results <span class="mini">measured values</span></h3><div class="card" style="overflow:auto"><table><thead><tr><th>Test</th><th>Result</th><th>Reference interval · source</th><th></th><th>Status</th>${S.last.delta.length ? `<th>Δ vs ${esc(S.last.delta[0].prevDate)}</th>` : ""}</tr></thead><tbody>${rows}</tbody></table></div>`);

    /* calculated indices (formula engine) */
    if (fr.off) H.push(`<div class="card mini">${esc(BTI.integrations.why("formulas"))}</div>`);
    else {
      const okRows = fr.rows.filter(r => r.status === "ok"), skipped = fr.rows.filter(r => r.status === "missing" || r.status === "invalid" || r.status === "error");
      if (okRows.length) H.push(`<h3 class="sec-title">Calculated indices <span class="mini">formula engine · independent of AI · calculated, not measured</span></h3><div class="card" style="overflow:auto"><table><thead><tr><th>Index</th><th>Value</th><th>Formula</th><th>Source · version</th></tr></thead><tbody>${okRows.map(r => `<tr><td><b>${esc(r.name)}</b> <span class="tag s-calc">calculated</span></td><td>${fmt(r.value)} <span class="mini">${esc(r.unit)}</span></td><td class="mini"><code>${esc(r.expr)}</code></td><td class="mini">${esc(r.source || "")} · v${r.version}</td></tr>`).join("")}</tbody></table>${skipped.length ? `<details style="margin-top:8px"><summary class="mini">${skipped.length} index(es) not calculated</summary><ul class="mini">${skipped.map(r => `<li>${esc(r.name)} — ${esc(r.why || r.status)}</li>`).join("")}</ul></details>` : ""}</div>`);
    }

    /* derived-interpretation notes */
    const dv = a.derived, D = [], add = (t, v, u, n) => D.push(`<div class="dv"><small>${t}</small><b>${v}</b> <span class="mini">${u}</span><p>${n}</p></div>`);
    if (dv.mentzer != null) add("Mentzer index (MCV ÷ RBC)", fmt(dv.mentzer), "", dv.mentzer < 13 ? "Below 13 leans toward a trait-type cause of microcytosis." : "Above 13 leans toward iron deficiency if microcytic. Screening heuristic only.");
    if (dv.tsat != null) add("Transferrin saturation", fmt(dv.tsat), "%", dv.tsat < 16 ? "Low — consistent with iron-restricted erythropoiesis." : dv.tsat > 45 ? "High — consider iron-overload work-up if persistent." : "Within a typical band.");
    if (dv.nlr != null) add("Neutrophil : lymphocyte ratio", fmt(dv.nlr), "", dv.nlr > 5 ? "Elevated — non-specific stress/inflammation marker." : "Not markedly elevated.");
    if (dv.cca != null) add("Albumin-corrected calcium", fmt(dv.cca), "mmol/L", dv.cca > 2.6 ? "Above typical range." : dv.cca < 2.2 ? "Below typical range." : "Within typical range.");
    if (dv.egfr != null) add("eGFR (CKD-EPI 2021)", fmt(dv.egfr), "mL/min/1.73m²", dv.egfr < 60 ? "Below 60: persistence over 3 months is staged by a clinician." : "60 or above (urine tests assess damage).");
    else if (a.v.creat != null) add("eGFR", "–", "", "Add age (18+) and sex to calculate.");
    if (dv.wbcCorr != null) add("WBC corrected for NRBC", fmt(dv.wbcCorr), "×10⁹/L", "Uses NRBC per 100 WBC from your manual morphology record.");
    if (D.length) H.push(`<h3 class="sec-title">What the calculated indices suggest</h3><div class="derived">${D.join("")}</div>`);

    /* quality */
    if (a.quality.length) H.push(`<h3 class="sec-title">Data-quality checks</h3><div class="card"><ul>${a.quality.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`);

    /* next steps */
    if (a.steps.length) H.push(`<h3 class="sec-title">Suggested next steps</h3><div class="card"><ol style="margin:0;padding-left:20px">${a.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>${a.wishlist.length ? `<p class="mini" style="margin:12px 0 0"><b>Most useful additional tests/data:</b> ${a.wishlist.map(esc).join(" · ")}</p>` : ""}</div>`);

    /* images */
    if (BTI.images.list.length) H.push(`<h3 class="sec-title">Attached images</h3><div class="img-grid">${BTI.images.list.map(i => `<div class="img-card"><img src="${i.dataUrl}" data-zoom="${i.id}" alt="${esc(i.name)}"><div class="meta"><div class="img-top"><span>${esc(i.name)}</span></div>${i.tags.length ? `<div class="chips">${i.tags.map(t => `<span class="chip on">${esc(t)}</span>`).join("")}</div>` : ""}${i.caption ? `<div class="mini">${esc(i.caption)}</div>` : ""}</div></div>`).join("")}</div>`);

    H.push(`<div class="card mini" style="margin-top:14px"><b>Provenance.</b> App v${esc(full.versions.app)} · reference set “${esc(full.versions.referenceSet)}” · profile ${esc(String(full.versions.profile))} · ${full.versions.formulas.length} formulas (${esc(full.versions.formulas.join(", "))}) · rule table ${esc(full.versions.supplied)} · pattern engine ${esc(full.versions.patterns)} · ${esc(full.versions.at)}.</div>`);
    H.push(`<p class="mini" style="margin-top:12px">Educational suggestions only. Interpret with clinical history, local reference ranges and confirmatory testing. Not a diagnosis; all outputs are subject to professional review.</p>`);
    $("#out").innerHTML = H.join("");
    renderAI();
  }

  /* =====================  AI PANEL  ===================== */
  const providerName = () => (BTI.ai.PROVIDERS[BTI.settings.ai.provider] || {}).label || "Off";
  function updateAIStatus() {
    const el = $("#aiStatus"), pv = BTI.settings.ai.provider, ready = BTI.ai.isReady();
    el.textContent = !BTI.integrations.on("ai") ? "AI disabled" : pv === "none" ? "AI off" : (ready ? "AI: " : "AI setup needed: ") + providerName().split("—").pop().split("(")[0].trim();
    el.classList.toggle("on", ready);
  }
  function aiContext(full) {
    const ai = BTI.settings.ai;
    return { text: BTI.ai.caseContext(full, { deidentify: ai.deidentify, imageNotes: BTI.images.notes(), manualMorph: S.last.morph && BTI.morphText ? BTI.morphText(S.last.morph) : "", delta: S.last.delta }),
      structured: { sex: full.data.gender, age: full.data.age, values: full.insight.v, flags: full.insight.flag, supplied: full.supplied.map(r => ({ condition: r.condition, severity: r.severity })), patterns: full.insight.patterns.map(p => ({ title: p.title, level: p.level })) } };
  }
  function renderAI() {
    const host = $("#aiPanel"); if (!host) return;
    const ai = BTI.settings.ai, ready = BTI.ai.isReady();
    if (!BTI.integrations.on("ai")) { host.innerHTML = `<div class="card empty" style="padding:22px"><h3>AI interpretation is switched off</h3><p>${esc(BTI.integrations.why("ai"))} Formulas, rules and morphology are unaffected.</p><button class="btn" data-go="admin">Open Administration</button></div>`; return; }
    if (ai.provider === "none" || !ready) {
      host.innerHTML = `<div class="card empty" style="padding:26px"><h3>${ai.provider === "none" ? "AI explanations are off" : "Finish AI setup"}</h3><p>Connect Claude, ChatGPT-family models, Gemini, a local model or your own middleware to get a plain-language explanation and ask follow-up questions. The rule engines work without it.</p><button class="btn primary" data-go="settings">Open AI settings</button></div>`;
      return;
    }
    const msgs = S.chat.map(m => `<div class="msg ${m.role}${m.err ? " err" : ""}">${m.role === "assistant" && !m.err ? (m.second ? BTI.ai.secondHTML(m.second, esc, md) : md(m.content) + BTI.ai.checkHTML(m.check)) : esc(m.display || m.content)}</div>`).join("");
    host.innerHTML = `<div class="ai-panel"><div class="ai-head"><b>✦ ${esc(providerName())}${ai.model ? " · " + esc(ai.model) : ""}</b>
      <span class="mini">${ai.deidentify ? "name/ID stripped" : "name/ID included"}${ai.includeImages && BTI.images.list.length ? " · images included" : ""}</span>
      ${S.chat.length && BTI.ai.secondReady() ? `<button class="btn sm" id="aiSecond" ${S.busy ? "disabled" : ""}>Second opinion</button>` : ""}${S.chat.length ? `<button class="btn sm" id="aiCopy">Copy</button><button class="btn sm ghost" id="aiReset">Reset</button>` : ""}</div>
      <div class="chat" id="chatBox">${msgs || `<div class="mini">Ask the model to explain this case in plain language. It receives the values, flags, rule-table findings, pattern evidence and your notes — nothing else.</div>`}${S.busy ? `<div class="msg assistant thinking">Thinking</div>` : ""}</div>
      <div class="ai-att"><label class="btn sm">📎 Attach pictures or files<input type="file" id="aiPanelFiles" multiple accept="image/*,.pdf,.xlsx,.xls,.docx,.csv,.tsv,.txt,.json,.xml,.hl7" hidden></label>
        ${BTI.ai.attachments().map(f => `<span class="chip">${esc(f.kind === "image" ? "🖼" : f.kind === "pdf" ? "PDF" : "TXT")} ${esc(f.name)} <button class="x" data-attrm2="${f.id}" title="Remove" aria-label="Remove ${esc(f.name)}">×</button></span>`).join("")}
        <span class="mini">Photos of reports or film fields, PDFs, spreadsheets, Word or text files — sent to ${esc(providerName())} with every message.${(BTI.ai.PROVIDERS[ai.provider] || {}).pdf === false ? " <b>This provider cannot read PDFs — attach a picture instead.</b>" : ""}</span></div>
      ${S.attErr ? `<div class="alert warn"><b>Attachment problem</b>${esc(S.attErr)}</div>` : ""}
      <div class="chat-in">${S.chat.length ? `<input id="aiInput" placeholder="Ask a follow-up…" ${S.busy ? "disabled" : ""}><button class="btn primary" id="aiSend" ${S.busy ? "disabled" : ""}>Send</button>` : `<button class="btn primary" id="aiExplain" ${S.busy ? "disabled" : ""}>Explain this case</button><span class="mini" style="align-self:center">Educational explanation — not a diagnosis.</span>`}</div></div>`;
    const af = $("#aiPanelFiles"); if (af) af.onchange = async () => { S.attErr = (await BTI.ai.attach(af.files)).join(" "); renderAI(); };
    host.querySelectorAll("[data-attrm2]").forEach(b => b.onclick = () => { BTI.ai.attachRemove(b.dataset.attrm2); renderAI(); });
    const sb = $("#aiSecond"); if (sb) sb.onclick = aiSecond;
    const box = $("#chatBox"); if (box) box.scrollTop = box.scrollHeight;
  }
  const ai0 = () => BTI.settings.ai;
  async function aiSecond() {
    if (S.busy) return; S.busy = true; renderAI();
    try {
      const history = S.chat.filter(m => !m.err && !m.second).map(m => ({ role: m.role, content: m.content }));
      const att = BTI.ai.attachPayload();
      if (att.text && history.length) history[0].content += att.text;
      const r = await BTI.ai.secondOpinion(history, { images: (ai0().includeImages ? BTI.images.dataUrls() : []).concat(att.images), files: att.files, forceImages: true, maxImages: 8, task: "second-opinion" });
      S.chat.push({ role: "assistant", content: "(second opinion)", second: r });
    } catch (e) { S.chat.push({ role: "assistant", content: "Second opinion failed: " + String(e.message || e), err: true }); }
    S.busy = false; renderAI();
  }
  async function aiSend(text, first) {
    if (S.busy) return; const full = S.last.full, ctx = aiContext(full);
    if (first) S.chat = [{ role: "user", content: `Please explain this case using the required structure.\n\n${ctx.text}`, display: "Explain this case" }];
    else S.chat.push({ role: "user", content: text });
    S.busy = true; renderAI();
    try {
      const history = S.chat.filter(m => !m.err).map(m => ({ role: m.role, content: m.content }));
      const att = BTI.ai.attachPayload();
      if (att.text && history.length) history[0].content += att.text;
      if (att.images.length || att.files.length) history[0].content += "\n\n(Attached pictures/files are part of this case — use what is visible in them as additional context and say what you could not read.)";
      const out = await BTI.ai.chat(history, { images: (ai0().includeImages ? BTI.images.dataUrls() : []).concat(att.images), files: att.files, forceImages: true, maxImages: 8, context: ctx.structured, task: first ? "explain" : "chat" });
      S.chat.push({ role: "assistant", content: out || "(The model returned no text.)", check: first && out ? BTI.ai.checkAnswer(out, ctx.text) : null });
    } catch (e) {
      let msg = String(e.message || e);
      if (/failed to fetch|networkerror|load failed/i.test(msg)) msg += " — the browser may have blocked the request (CORS) or you are offline. For OpenAI or shared deployments use the middleware option.";
      S.chat.push({ role: "assistant", content: "AI request failed: " + msg, err: true });
    }
    S.busy = false; renderAI();
  }

  /* =====================  IMAGES UI  ===================== */
  function renderImages() {
    const L = BTI.images.list; $("#imgCount").textContent = `${L.length} / ${BTI.images.max}`;
    $("#imgGrid").innerHTML = L.map(i => `<div class="img-card" data-id="${i.id}"><img src="${i.dataUrl}" data-zoom="${i.id}" alt="${esc(i.name)}">
      <div class="meta"><div class="img-top"><span>${esc(i.name.length > 26 ? i.name.slice(0, 24) + "…" : i.name)} · ${i.w}×${i.h}</span><button class="btn sm ghost" data-rm="${i.id}">Remove</button></div>
      <input data-cap="${i.id}" placeholder="Caption (e.g. 100× oil, thin area)" value="${esc(i.caption)}">
      <div class="chips">${BTI.MORPH_TAGS.map(t => `<span class="chip ${i.tags.includes(t) ? "on" : ""}" data-tag="${esc(t)}" data-img="${i.id}">${esc(t)}</span>`).join("")}</div></div></div>`).join("");
  }
  async function addFiles(files) { const errs = await BTI.images.add(files); errs.forEach(e => toast(e, true)); if (S.last) S.dirty = true; }
  function openLightbox(id) { const i = BTI.images.list.find(x => x.id === id); if (!i) return; $("#lbImg").src = i.dataUrl; $("#lbCap").textContent = [i.name, i.tags.join(", "), i.caption].filter(Boolean).join(" · "); $("#lightbox").hidden = false; }

  /* =====================  EXPLAIN PAGE  ===================== */
  function renderExplain() {
    $("#kbChips").innerHTML = BTI.KB_GROUPS.map(g => `<span class="chip ${S.kbFilter === g ? "on" : ""}" data-kbg="${esc(g)}">${esc(g)}</span>`).join("");
    drawKB();
  }
  function drawKB() {
    const q = $("#kbSearch").value.trim().toLowerCase(), g = S.kbFilter;
    const list = BTI.KB.filter(k => (g === "All" || k.group === g) && (!q || JSON.stringify(k).toLowerCase().includes(q)));
    const ready = BTI.ai.isReady();
    $("#kbList").innerHTML = list.map(k => `<div class="kb" id="kb-${k.id}"><button data-kb="${k.id}" aria-expanded="false"><span class="grp-tag">${esc(k.group)}</span><h3>${esc(k.title)}</h3><p class="tldr">${esc(k.tldr)}</p></button>
      <div class="detail"><p>${esc(k.what)}</p><h5>Commonly associated with</h5><ul>${k.assoc.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h5>Clues that discriminate</h5><ul>${k.clues.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h5>Sensible next steps</h5><ul>${k.next.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="row" style="margin-top:12px">${k.demo ? `<button class="btn sm" data-kbdemo="${k.demo}">Try an example</button>` : ""}${ready ? `<button class="btn sm" data-kbai="${k.id}">✦ Explain with AI</button>` : ""}</div><div class="kb-ai msg assistant" hidden style="margin-top:10px"></div></div></div>`).join("") || `<div class="card empty">No matching notes.</div>`;
  }

  /* =====================  REFERENCE PAGE  ===================== */
  function renderReference() {
    $$("#refTabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === S.refTab));
    const q = ($("#refSearch").value || "").toLowerCase(), t = S.refTab; let html = "";
    if (t === "ranges") {
      const rows = BTI.PARAMS.filter(p => !q || (p.f + p.n + p.u).toLowerCase().includes(q)).map(p => {
        const ov = BTI.settings.ranges[p.id], rM = BTI.getRange(p, "M", 40, BTI.settings.ranges) || [NaN, NaN], rF = BTI.getRange(p, "F", 40, BTI.settings.ranges) || [NaN, NaN], same = rM[0] === rF[0] && rM[1] === rF[1];
        return `<tr><td><b>${esc(p.f)}</b> <span class="mini">${esc(p.n)}</span></td><td>${esc(p.u)}</td><td>${same ? `${fmt(rM[0])}–${fmt(rM[1])}` : "—"}</td><td>${same ? "" : `${fmt(rM[0])}–${fmt(rM[1])}`}</td><td>${same ? "" : `${fmt(rF[0])}–${fmt(rF[1])}`}</td><td>${ov ? `<span class="tag high">edited</span>` : ""}</td></tr>`;
      }).join("");
      html = `<div style="overflow:auto"><table><thead><tr><th>Test</th><th>Unit</th><th>All adults</th><th>Male</th><th>Female</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="mini" style="margin-top:10px">Typical adult values for orientation. ESR is age/sex adjusted (M: age ÷ 2; F: (age + 10) ÷ 2). Your laboratory's intervals take precedence — edit in Settings.</p>`;
    } else if (t === "rules") {
      const rows = BTI.SUPPLIED_RULE_TABLE.filter(r => !q || r.join(" ").toLowerCase().includes(q)).map(r => `<tr><td><b>${esc(r[0])}</b></td><td><span class="sev ${esc(r[1].split(" ")[0])}">${esc(r[1])}</span></td><td class="mini">${esc(r[2])}</td></tr>`).join("");
      html = `<div style="overflow:auto"><table><thead><tr><th>Rule</th><th>Severity</th><th>Logic (all conditions must be met)</th></tr></thead><tbody>${rows}</tbody></table></div><p class="mini" style="margin-top:10px">Reproduced from the supplied Excel rule table / morphology SOP as implemented in this app. Units: Hb g/dL, RBC ×10¹²/L, WBC &amp; PLT ×10⁹/L, iron µmol/L, ferritin µg/L.</p>`;
    } else if (t === "formulas") {
      const F = [["Mentzer index", "MCV (fL) ÷ RBC (×10¹²/L). <13 trait-type; >13 iron deficiency (heuristic)."], ["Transferrin saturation", "Serum iron ÷ TIBC × 100 (%)."], ["Neutrophil:lymphocyte ratio", "Absolute neutrophils ÷ absolute lymphocytes."], ["Corrected calcium", "Ca (mmol/L) + 0.02 × (40 − albumin g/L)."], ["eGFR (CKD-EPI 2021)", "142 × min(Scr/κ,1)^α × max(Scr/κ,1)^−1.200 × 0.9938^age × (1.012 if female); Scr in mg/dL (µmol/L ÷ 88.4); κ 0.7 F / 0.9 M; α −0.241 F / −0.302 M."], ["Calculated MCV", "HCT (L/L) ÷ RBC × 1000 (fL) — used to cross-check reported MCV."], ["Calculated MCH", "Hb (g/dL) × 10 ÷ RBC (pg)."], ["Calculated MCHC", "Hb (g/dL) ÷ HCT (L/L) (g/dL)."], ["Rule of three", "HCT (%) ≈ 3 × Hb (g/dL) in normal red cells."], ["Pattern strength", "Sum of supporting weights − opposing weights; Strong ≥ 7 with ≥ 60% of available evidence, Moderate ≥ 4.5, Possible ≥ 2.5. Not a probability."]];
      html = `<table class="plain">${F.filter(r => !q || r.join(" ").toLowerCase().includes(q)).map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td></tr>`).join("")}</table>`;
    } else {
      html = `<table class="plain">${BTI.GLOSSARY.filter(r => !q || r.join(" ").toLowerCase().includes(q)).map(r => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td></tr>`).join("")}</table>`;
    }
    $("#refBody").innerHTML = html;
  }

  /* =====================  TRAIN PAGE  ===================== */
  const getCases = () => BTI.store.get("cases", []);
  function saveCase() {
    if (!S.last) return; const label = (prompt("Optional label for this case (e.g. confirmed diagnosis). Leave empty to save without a label:") || "").trim();
    const cases = getCases(); const d = Object.assign({}, S.last.data); cases.push({ id: "c" + Date.now(), ts: Date.now(), data: d, label, extraMorph: BTI.images.tagText() });
    BTI.store.set("cases", cases); toast("Case saved to this browser."); if ($("#train").classList.contains("active")) renderTrain();
  }
  const LABEL_HINT = /diagnos|label|class|target|type|disease|outcome|condition|group|result/i;

  function renderTrain() {
    if (!BTI.integrations.on("ml")) { $("#trainBody").innerHTML = `<div class="card empty"><h3>Machine learning is switched off</h3><p>${esc(BTI.integrations.why("ml"))}</p><button class="btn primary" data-go="admin">Open Administration</button></div>`; return; }
    const cases = getCases(), m = S.model, H = [];
    /* model status */
    H.push(versionsCard());
    H.push(`<div class="card"><div class="card-head"><h3 class="card-title">Model</h3>${m ? `<label class="row" style="margin:0"><input type="checkbox" id="mlUse" ${S.useModel ? "checked" : ""}> Use in results (second opinion)</label>` : ""}</div>`);
    H.push(m ? `<p>Trained ${new Date(m.trainedAt).toLocaleString("en-GB")} · ${m.classes.length} classes (${m.classes.map(esc).join(", ")}) · ${m.features.length} features · ${m.nTrain} train / ${m.nTest} test rows.</p>${metricsHTML(m.metrics)}${S.extMetrics ? `<h4>External validation <span class="mini">independent file, model not retrained · ${esc(S.extName || "")}</span></h4>${metricsHTML(S.extMetrics)}` : ""}<p class="mini">Algorithm: <b>${esc(m.algo || "logreg")}</b> · split: ${esc(m.split || "random hold-out")}. If your dataset has several rows per patient, a row-level split can leak patient information and overstate performance — validate externally.</p><div class="row" style="margin-top:10px"><label class="btn sm">External validation (CSV)<input type="file" id="mlExt" accept=".csv,.txt" hidden></label><button class="btn sm" id="mlExport">Export model JSON</button><button class="btn sm ghost" id="mlDelete">Delete model</button></div>`
      : `<p class="mini">No model yet. Import a labelled dataset below or train from your saved cases.</p>`);
    if (S.trainMsg) H.push(`<p class="mini" style="color:${S.trainMsg.err ? "var(--crit)" : "var(--ok)"}">${esc(S.trainMsg.text)}</p>`); H.push(`</div>`);

    /* import */
    H.push(`<div class="card"><h3 class="card-title">Import an open dataset (CSV)</h3><p class="mini">Use labelled data you are licensed to use — e.g. public anaemia/CBC classification datasets from Kaggle, UCI, Mendeley Data or PhysioNet (credentialed sets need their own approval). Check each dataset's licence and terms. Data stays in your browser.</p>
      <div class="row"><input type="file" id="csvFile" accept=".csv,.tsv,.txt" style="max-width:320px"><span class="mini">or URL</span><input id="csvUrl" placeholder="https://…/data.csv (must allow CORS)" style="max-width:340px"><button class="btn sm" id="csvFetch">Fetch</button></div>`);
    if (S.csv) {
      const c = S.csv, opts = sel => `<option value="">—</option>${c.headers.map((h, i) => `<option value="${i}" ${sel === i ? "selected" : ""}>${esc(h)}</option>`).join("")}`;
      const med = id => { const col = c.map[id]; if (col == null) return ""; const xs = c.rows.slice(1, 400).map(r => parseFloat(r[col])).filter(Number.isFinite).sort((a, b) => a - b); return xs.length ? xs[Math.floor(xs.length / 2)] * (c.factors[id] || 1) : ""; };
      H.push(`<p style="margin-top:12px"><b>${c.rows.length - 1}</b> rows · ${c.headers.length} columns. Confirm the mapping, then choose the label column.</p>
        <div class="grid g2"><div class="field"><label>Label column (what to predict)</label><select id="csvLabel">${opts(c.labelCol)}</select></div><div class="field"><label>Patient / group column <small>(optional — keeps each patient wholly in train or test)</small></label><select id="csvGroup">${opts(c.groupCol)}</select></div>
        <div class="field"><label>Sex column <small>optional</small></label><select data-map="sex">${opts(c.map.sex)}</select></div><div class="field"><label>Age column <small>optional</small></label><select data-map="age">${opts(c.map.age)}</select></div></div>
        <div style="overflow:auto;margin-top:10px"><table class="range-table"><thead><tr><th>Parameter</th><th>Column</th><th>Unit factor</th><th>Median → typical</th></tr></thead><tbody>${BTI.PARAMS.map(p => { const md = med(p.id), r = BTI.getRange(p, "", null, BTI.settings.ranges) || [NaN, NaN], bad = md !== "" && (md < p.pl[0] || md > p.pl[1]); return `<tr><td>${esc(p.f)} <span class="mini">${esc(p.u)}</span></td><td><select data-map="${p.id}">${opts(c.map[p.id])}</select></td><td><input type="number" step="any" data-factor="${p.id}" value="${c.factors[p.id] || 1}"></td><td class="mini" ${bad ? 'style="color:var(--crit)"' : ""}>${md === "" ? "" : fmt(md)} → ${fmt(r[0])}–${fmt(r[1])}${bad ? " ⚠ check units" : ""}</td></tr>`; }).join("")}</tbody></table></div>
        <div class="row" style="margin-top:12px"><label class="mini">Algorithm <select id="mlAlgo">${[["logreg", "Logistic regression"], ["svm", "Linear SVM"], ["rf", "Random forest"], ["gb", "Gradient boosting"]].map(([v, l]) => `<option value="${v}" ${(S.algo || "logreg") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label> <button class="btn primary" id="trainCsv">Train model on this dataset</button><span class="mini">80/20 random hold-out split · runs in your browser · compare algorithms rather than assuming a complex one is better</span></div>`);
    }
    H.push(`</div>`);

    /* saved cases */
    H.push(`<div class="card"><div class="card-head"><h3 class="card-title">Saved cases (${cases.length})</h3><div class="row"><button class="btn sm" id="trainCases" ${cases.filter(c => c.label).length < 20 ? "disabled" : ""}>Train from labelled cases</button><button class="btn sm" id="expJsonl" ${cases.length ? "" : "disabled"}>Export JSONL</button><button class="btn sm" id="expChat" ${cases.some(c => c.label) ? "" : "disabled"}>Export chat-format JSONL</button><button class="btn sm" id="expCsv" ${cases.length ? "" : "disabled"}>Export CSV</button></div></div>
      <p class="mini">Use “Save case” on the Results page. Add a label (e.g. a confirmed diagnosis) to make a case usable for training; about 20+ labelled cases are needed to train in-browser. Chat-format JSONL (system / user / assistant) is ready for external fine-tuning workflows.</p>
      ${cases.length ? `<div style="overflow:auto;max-height:260px"><table><thead><tr><th>Saved</th><th>Patient</th><th>Label</th><th></th></tr></thead><tbody>${cases.slice().reverse().map(c => `<tr><td class="mini">${new Date(c.ts).toLocaleDateString("en-GB")}</td><td>${esc(c.data.patient_name || "—")} <span class="mini">${esc(c.data.gender || "")}${c.data.age != null ? " " + c.data.age + "y" : ""}</span></td><td><input data-clabel="${c.id}" value="${esc(c.label || "")}" placeholder="label…" style="max-width:240px"></td><td><button class="btn sm ghost" data-cload="${c.id}">Load</button><button class="btn sm ghost" data-cdel="${c.id}">Delete</button></td></tr>`).join("")}</tbody></table></div>` : ""}</div>`);

    /* integration */
    H.push(`<div class="card"><h3 class="card-title">Using trained models elsewhere</h3><p class="mini" style="margin:0">Export the model JSON to load it in your own middleware (it is plain weights + feature stats), or export datasets and fine-tune a larger model externally, then point <b>Settings → AI → middleware</b> at it. The in-browser model is intentionally simple and meant for experimentation.</p></div>`);
    $("#trainBody").innerHTML = H.join("");
  }
  function metricsHTML(me) {
    if (!me) return "";
    const warn = me.n < 30 ? `<p class="mini" style="color:var(--warn)">Small test set (n=${me.n}) — treat these metrics as unreliable.</p>` : "";
    return `<div class="stats-row"><div class="stat"><b>${(me.accuracy * 100).toFixed(1)}%</b><span>hold-out accuracy</span></div><div class="stat"><b>${(me.macroF1 * 100).toFixed(1)}%</b><span>macro F1</span></div><div class="stat"><b>${me.n}</b><span>test rows</span></div>${me.macroAUC != null ? `<div class="stat"><b>${me.macroAUC.toFixed(2)}</b><span>macro ROC-AUC</span></div>` : ""}${me.accCI ? `<div class="stat"><b>${(me.accCI[0] * 100).toFixed(0)}–${(me.accCI[1] * 100).toFixed(0)}%</b><span>accuracy 95% CI</span></div>` : ""}${me.ece != null ? `<div class="stat"><b>${me.ece.toFixed(2)}</b><span>calibration error (ECE) · Brier ${me.brier.toFixed(2)}</span></div>` : ""}</div>${warn}
      <div style="overflow:auto"><table><thead><tr><th>Class</th><th>Support</th><th>Precision</th><th>Sensitivity</th><th>Specificity</th><th>F1</th><th>ROC-AUC</th></tr></thead><tbody>${me.perClass.map(c => `<tr><td>${esc(c.label)}</td><td>${c.support}</td><td>${(c.precision * 100).toFixed(0)}%</td><td>${(c.recall * 100).toFixed(0)}%</td><td>${c.specificity != null ? (c.specificity * 100).toFixed(0) + "%" : "—"}</td><td>${(c.f1 * 100).toFixed(0)}%</td><td>${Number.isFinite(c.auc) ? c.auc.toFixed(2) : "—"}</td></tr>`).join("")}</tbody></table></div>`;
  }
  /* model versioning: a newly trained model never replaces the active one — it is stored as a candidate until a person approves it */
  const mlVersions = () => BTI.store.get("modelVersions", []);
  function finishTrain(model) {
    const vs = mlVersions(), n = (vs.reduce((a, v) => Math.max(a, v.version), 0)) + 1;
    model.version = n; vs.push({ version: n, trainedAt: model.trainedAt, accuracy: model.metrics.accuracy, nTrain: model.nTrain, nTest: model.nTest, classes: model.classes.length, status: S.model ? "candidate" : "candidate", model });
    BTI.store.set("modelVersions", vs.slice(-8)); BTI.audit("ml.train", `version ${n}, accuracy ${(model.metrics.accuracy * 100).toFixed(1)}%`);
    S.trainMsg = { text: `Trained version ${n}: hold-out accuracy ${(model.metrics.accuracy * 100).toFixed(1)}% on ${model.nTest} rows. It is a candidate — approve it below to use it. ${S.model ? "The current model stays active until then." : ""}` };
    renderTrain();
  }
  function versionsCard() {
    const vs = mlVersions(), act = S.model && S.model.version;
    if (!vs.length) return "";
    return `<div class="card"><h3 class="card-title">Model versions & approval</h3><p class="mini">Training never replaces the active model. Approve a version to make it the one used in Results (when “use in results” is ticked). Hold-out metrics come from a random split of the same dataset — they are not external validation.</p><table><thead><tr><th>Version</th><th>Algorithm</th><th>Trained</th><th>Hold-out accuracy</th><th>ROC-AUC</th><th>Rows (train/test)</th><th>Status</th><th></th></tr></thead><tbody>${vs.slice().reverse().map(v => `<tr><td>v${v.version}</td><td>${esc(v.model.algo || "logreg")}</td><td class="mini">${new Date(v.trainedAt).toLocaleString("en-GB")}</td><td>${(v.accuracy * 100).toFixed(1)}%</td><td>${v.model.metrics && v.model.metrics.macroAUC != null ? v.model.metrics.macroAUC.toFixed(2) : "—"}</td><td>${v.nTrain}/${v.nTest}</td><td>${v.version === act ? '<span class="pill ok">active (approved)</span>' : '<span class="pill mute">candidate</span>'}</td><td>${v.version === act ? "" : `<button class="btn sm" data-mlapprove="${v.version}">Approve &amp; activate</button>`}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function trainFromCsv() {
    const c = S.csv; if (c.labelCol == null) { S.trainMsg = { err: 1, text: "Choose a label column first." }; return renderTrain(); }
    const mapping = {}; Object.entries(c.map).forEach(([k, v]) => { if (v != null && v !== "" && v !== c.labelCol && v !== c.groupCol) mapping[k] = v; });
    if (Object.keys(mapping).filter(k => k !== "sex" && k !== "age").length < 2) { S.trainMsg = { err: 1, text: "Map at least two laboratory columns." }; return renderTrain(); }
    setTimeout(() => { try { const ds = BTI.ml.buildDataset(c.rows, mapping, c.labelCol, c.factors, c.groupCol); finishTrain(BTI.ml.train(ds, { algo: S.algo || "logreg" })); } catch (e) { S.trainMsg = { err: 1, text: e.message }; renderTrain(); } }, 20);
    S.trainMsg = { text: "Training…" }; renderTrain();
  }
  function trainFromCases() {
    const cs = getCases().filter(c => c.label); const X = cs.map(c => BTI.ml.caseToX(c.data)), y = cs.map(c => c.label);
    const cnt = {}; X.forEach(x => Object.keys(x).forEach(k => cnt[k] = (cnt[k] || 0) + 1));
    const feats = Object.keys(cnt).filter(k => cnt[k] >= Math.max(3, cs.length * 0.2));
    try { finishTrain(BTI.ml.train({ X, y, features: feats }, { algo: S.algo || "logreg" })); } catch (e) { S.trainMsg = { err: 1, text: e.message }; renderTrain(); }
  }
  async function loadCsvText(text) {
    const rows = BTI.ml.parseCSV(text); if (rows.length < 3) throw new Error("That file doesn't look like a CSV with a header and data rows.");
    const headers = rows[0].map(h => h.trim()), map = BTI.ml.autoMap(headers);
    let labelCol = headers.findIndex((h, i) => LABEL_HINT.test(h) && !Object.values(map).includes(i)); if (labelCol < 0) labelCol = null;
    S.csv = { rows, headers, map, factors: {}, labelCol }; S.trainMsg = null; renderTrain();
  }
  const caseCSV = cases => { const cols = ["patient_name", "patient_id", "age", "gender"].concat(BTI.PARAMS.map(p => p.key), ["clinical_details", "label"]); const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; return [cols.join(",")].concat(cases.map(c => cols.map(k => q(k === "label" ? c.label : c.data[k])).join(","))).join("\n"); };

  /* =====================  SETTINGS PAGE  ===================== */
  function renderSettings() {
    const s = BTI.settings, ai = s.ai, mw = s.middleware, dark = isDark(), cur = s.colors[dark ? "dark" : "light"] || {}, cs = getComputedStyle(document.documentElement);
    const cval = k => cur[k] || (k === "brand" || k === "brand2" || k === "accent" ? (BTI.PRESETS[s.preset] || BTI.PRESETS.crimson)[k] : cs.getPropertyValue("--" + k).trim());
    const hex = v => /^#[0-9a-f]{6}$/i.test(v) ? v : "#888888";
    const H = [];
    H.push(`<div class="card set-sec"><h3>Appearance</h3>
      <div class="set-row"><label>Interface language<div class="help">Navigation and titles only. Clinical text, rules and reports stay in English.</div></label><select data-set="lang">${Object.entries(BTI.i18n.LANGS).map(([k, n]) => `<option value="${k}" ${(s.lang || "en") === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      <div class="set-row"><label>Mode</label><select data-set="theme"><option value="auto" ${s.theme === "auto" ? "selected" : ""}>Match system</option><option value="light" ${s.theme === "light" ? "selected" : ""}>Light</option><option value="dark" ${s.theme === "dark" ? "selected" : ""}>Dark</option></select></div>
      <div class="set-row"><label>Colour preset</label><div class="swatches">${Object.entries(BTI.PRESETS).map(([k, p]) => `<div class="swatch ${s.preset === k ? "on" : ""}" data-preset="${k}"><i style="background:linear-gradient(135deg,${p.brand},${p.brand2} 55%,${p.accent})"></i><span>${p.name}</span></div>`).join("")}</div></div>
      <div class="set-row"><label>Custom colours<div class="help">Editing the ${dark ? "dark" : "light"} palette</div></label><div><div class="color-grid">${CKEYS.map(([k, n]) => `<div class="field"><label>${n}</label><input type="color" data-color="${k}" value="${hex(cval(k))}"></div>`).join("")}</div><button class="btn sm" id="resetColors" style="margin-top:10px">Reset colours</button></div></div>
      <div class="set-row"><label>Text size</label><div class="row"><input type="range" min="0.85" max="1.3" step="0.05" value="${s.fontScale}" data-set="fontScale" data-num="1" style="max-width:260px"><span class="mini" id="fsVal">${Math.round(s.fontScale * 100)}%</span></div></div>
      <div class="set-row"><label>Corner radius</label><input type="range" min="4" max="24" step="1" value="${s.radius}" data-set="radius" data-num="1" style="max-width:260px"></div>
      <div class="set-row"><label>Density</label><select data-set="density"><option value="comfortable" ${s.density === "comfortable" ? "selected" : ""}>Comfortable</option><option value="compact" ${s.density === "compact" ? "selected" : ""}>Compact</option></select></div>
      <div class="set-row"><label>Offline mode<div class="help">Blocks every online feature (AI providers, OCR/PDF libraries, image search). Local model servers on this machine or network still work. Everything else works without internet.</div></label><label class="row" style="margin:0"><input type="checkbox" data-set="offline" ${s.offline ? "checked" : ""}> Stay fully offline</label></div>
      <div class="set-row"><label>Tint inputs by range</label><label class="row" style="margin:0"><input type="checkbox" data-set="showFlagsOnInput" ${s.showFlagsOnInput ? "checked" : ""}> Show low/high colouring while typing</label></div></div>`);

    const pv = BTI.ai.PROVIDERS[ai.provider] || {};
    H.push(`<div class="card set-sec"><h3>AI explanations</h3>
      <div class="set-row"><label>Provider</label><div><select data-set="ai.provider">${Object.entries(BTI.ai.PROVIDERS).map(([k, p]) => `<option value="${k}" ${ai.provider === k ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select><div class="help">Rules always run locally. The provider only explains the results.</div></div></div>
      ${ai.provider !== "none" && ai.provider !== "middleware" ? `<div class="set-row"><label>Model</label><div><input data-set="ai.model" value="${esc(ai.model)}" placeholder="${esc(pv.model || "model name")}"><div class="help">Leave blank for the default (${esc(pv.model || "none")}). Model names change — edit if your provider retired one.</div></div></div>` : ""}
      ${pv.needsKey ? `<div class="set-row"><label>API key${pv.keyHelp ? `<div class="help">${esc(pv.keyHelp)}</div>` : ""}</label><div><input type="password" id="aiKey" autocomplete="off" placeholder="${BTI.secrets.get("ai-key") ? "•••••••• (saved for this session)" : "paste key"}"><label class="row" style="margin:6px 0 0"><input type="checkbox" id="aiRemember" ${ai.rememberKey ? "checked" : ""}> Remember on this device (stored unencrypted in the browser)</label><div class="help">Keys are kept for this tab/session only unless you tick Remember. Anyone with access to this browser could read a remembered key — for shared use, choose Middleware.</div></div></div>` : ""}
      ${ai.provider === "compat" ? `<div class="set-row"><label>Base URL</label><div><input data-set="ai.endpoint" value="${esc(ai.endpoint)}" placeholder="http://localhost:11434/v1"><div class="help">Calls <code>{base}/chat/completions</code>. Add a key above if your server needs one.</div></div></div><div class="set-row"><label>Model</label><input data-set="ai.model" value="${esc(ai.model)}" placeholder="e.g. llama3.1"></div>` : ""}
      <div class="set-row"><label>Second opinion<div class="help">Optional. Runs the same question on a second provider and shows both answers side by side.</div></label><div><select data-set="ai2.provider">${Object.entries(BTI.ai.PROVIDERS).filter(([k]) => k !== "middleware").map(([k, p]) => `<option value="${k}" ${(BTI.settings.ai2 || {}).provider === k ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select>
        ${(BTI.settings.ai2 || {}).provider && (BTI.settings.ai2 || {}).provider !== "none" ? `<div class="row" style="margin-top:6px"><input data-set="ai2.model" value="${esc((BTI.settings.ai2 || {}).model || "")}" placeholder="model (blank = default)" style="max-width:220px"><input type="password" id="aiKey2" autocomplete="off" placeholder="${BTI.secrets.get("ai-key2") ? "•••••••• (saved for this session)" : "second API key"}" style="max-width:240px"></div>${(BTI.settings.ai2 || {}).provider === "compat" ? `<input data-set="ai2.endpoint" value="${esc((BTI.settings.ai2 || {}).endpoint || "")}" placeholder="http://localhost:11434/v1" style="margin-top:6px">` : ""}<div class="help">The second key is kept for this tab only.</div>` : ""}</div></div>
      <div class="set-row"><label>Temperature</label><div class="row"><input type="range" min="0" max="1" step="0.05" value="${ai.temperature}" data-set="ai.temperature" data-num="1" style="max-width:260px"><span class="mini">${ai.temperature}</span></div></div>
      <div class="set-row"><label>Max response tokens</label><input type="number" min="200" max="8000" step="100" value="${ai.maxTokens}" data-set="ai.maxTokens" data-num="1" style="max-width:140px"></div>
      <div class="set-row"><label>Privacy</label><div><label class="row" style="margin:0"><input type="checkbox" data-set="ai.deidentify" ${ai.deidentify ? "checked" : ""}> Strip patient name &amp; ID before sending</label><label class="row" style="margin:6px 0 0"><input type="checkbox" data-set="ai.includeImages" ${ai.includeImages ? "checked" : ""}> Include attached images (up to 4) in requests</label></div></div>
      <div class="set-row"><label>Extra instructions<div class="help">Appended to the system prompt</div></label><textarea data-set="ai.extraSystem" rows="3" placeholder="e.g. Answer in simple language. Always include a one-line summary first.">${esc(ai.extraSystem)}</textarea></div>
      <div class="set-row"><label>Connection</label><div class="row"><button class="btn sm" id="aiTest" ${ai.provider === "none" ? "disabled" : ""}>Test connection</button><span class="mini" id="aiTestOut"></span></div></div></div>`);

    H.push(`<div class="card set-sec"><h3>Middleware</h3><p class="mini">Any HTTPS endpoint that accepts the request format in the <a href="#" data-go="manual">Manual</a> and returns <code>{"text":"…"}</code>. A ready-to-run reference server is in the <code>middleware/</code> folder.</p>
      <div class="set-row"><label>URL</label><input data-set="middleware.url" value="${esc(mw.url)}" placeholder="https://your-server/api/explain"></div>
      <div class="set-row"><label>Auth header</label><div class="row"><input data-set="middleware.authHeader" value="${esc(mw.authHeader)}" style="max-width:200px"><input type="password" id="mwAuth" autocomplete="off" placeholder="${BTI.secrets.get("mw-auth") ? "•••••••• (saved for this session)" : "value, e.g. Bearer abc123"}" style="max-width:320px"></div></div>
      <div class="set-row"><label>Allowed embedding origins<div class="help">For postMessage API</div></label><input data-set="middleware.allowedOrigins" value="${esc(mw.allowedOrigins)}" placeholder="https://app.example.com, https://other.example.com"></div>
      <div class="set-row"><label>Connection</label><div class="row"><button class="btn sm" id="mwTest">Test middleware</button><span class="mini" id="mwTestOut"></span></div></div></div>`);

    const rr = BTI.PARAMS.map(p => {
      const ov = s.ranges[p.id] || {}, M = ov.M || p.M, F = ov.F || p.F, R = ov.r || p.r, inp = (arr, which, sex) => `<input type="number" step="any" data-range="${p.id}|${sex}|${which}" value="${arr ? arr[which] : ""}">`;
      return `<tr><td>${esc(p.f)} <span class="mini">${esc(p.u)}</span></td>${p.M ? `<td>${inp(M, 0, "M")} – ${inp(M, 1, "M")}</td><td>${inp(F, 0, "F")} – ${inp(F, 1, "F")}</td>` : `<td colspan="2">${inp(R, 0, "r")} – ${inp(R, 1, "r")}</td>`}</tr>`;
    }).join("");
    H.push(`<div class="card set-sec"><div class="card-head"><h3>Reference ranges</h3><button class="btn sm" id="resetRanges">Reset to defaults</button></div><p class="mini">Match your laboratory's intervals. Only the pattern engine, flags and tinting use these; your supplied rule-table thresholds stay fixed (see Reference → Rule table).</p><div style="overflow:auto;max-height:420px"><table class="range-table"><thead><tr><th>Test</th><th>Male / all</th><th>Female</th></tr></thead><tbody>${rr}</tbody></table></div></div>`);

    H.push(`<div class="card set-sec"><h3>Data</h3><div class="row"><button class="btn sm" id="expSettings">Export settings</button><label class="btn sm" style="margin:0">Import settings<input type="file" id="impSettings" accept="application/json" hidden></label><button class="btn sm ghost" id="wipe">Clear all local data…</button></div><p class="mini" style="margin-top:8px">Settings, saved cases and the trained model live in this browser only. API keys are never included in exports.</p></div>`);
    $("#settingsBody").innerHTML = H.join("");
  }
  function setPath(path, v) { const parts = path.split("."); let o = BTI.settings; while (parts.length > 1) o = o[parts.shift()]; o[parts[0]] = v; }
  function afterSettings(rerender) { BTI.saveSettings(); applyTheme(); updateAIStatus(); refreshHints(); S.dirty = !!S.last; if (rerender) renderSettings(); }

  async function testProvider(provider, out) {
    out.textContent = "Testing…"; out.style.color = "var(--muted)";
    try { const t = await BTI.ai.chat([{ role: "user", content: "Reply with the single word OK." }], { provider, task: "ping" }); out.textContent = "Connected ✓ — " + String(t).slice(0, 60); out.style.color = "var(--ok)"; }
    catch (e) { out.textContent = String(e.message || e).slice(0, 220); out.style.color = "var(--crit)"; }
  }

  /* =====================  SUMMARY / EXPORT  ===================== */
  function summaryText() {
    const f = S.last.full, d = f.data, a = f.insight, L = [`Blood Test AI — ${new Date(S.last.ts).toLocaleString("en-GB")}`, d.patient_name ? "Patient: " + d.patient_name : "", d.patient_id ? "ID: " + d.patient_id : "", `Age/sex: ${d.age != null ? d.age : "n/a"} / ${d.gender || "n/a"}`, "", "Outside typical range:"]
      .concat(a.flagged.map(x => `- ${BTI.BY_ID[x.id].f}: ${fmt(a.v[x.id])} ${BTI.BY_ID[x.id].u} (${x.flag})`), ["", "Alerts:"], a.alerts.length ? a.alerts.map(x => "- " + x.t) : ["- none"], f.safety.map(x => "- " + x),
        ["", "Rule-table findings:"], f.supplied.length ? f.supplied.map(r => `- [${r.severity}] ${r.condition}`) : ["- none"], ["", "Pattern evidence:"], a.patterns.length ? a.patterns.map(r => `- [${r.level}] ${r.title}`) : ["- none"], ["", "Next steps:"], a.steps.map(s => "- " + s), ["", "Educational suggestions only; not a diagnosis."]);
    return L.filter((x, i) => x !== "" || L[i - 1] !== "").join("\n");
  }
  function downloadJSON() {
    const f = S.last.full; download(`blood-test-analysis-${Date.now()}.json`, JSON.stringify({ application: "Blood Test AI", version: BTI.VERSION, purpose: "Educational clinical reasoning", disclaimer: "Not a substitute for professional medical advice, diagnosis or treatment.", generated_at: new Date().toISOString(), patient: f.data, findings: f.supplied, safety_flags: f.safety, pattern_evidence: f.insight.patterns.map(p => ({ title: p.title, level: p.level, supporting: p.got, against: p.against, missing: p.miss })), alerts: f.insight.alerts, data_quality: f.insight.quality, derived: f.insight.derived, images: BTI.images.list.map(i => ({ name: i.name, tags: i.tags, caption: i.caption })), automated_interpretation: f.interp, calculated_indices: ((f.insight.formulas || {}).rows || []).filter(r => r.status === "ok"), reference: { profile: f.profile && f.profile.id, sources: f.sources }, versions: f.versions, manual_morphology: S.last.morph || null, delta: S.last.delta }, null, 2));
  }

  /* =====================  EVENTS  ===================== */
  function wire() {
    document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches('[role="link"][data-go]')) { e.preventDefault(); show(e.target.dataset.go); } });
    document.addEventListener("click", e => { const rt = e.target.closest && e.target.closest("#resTop [data-rtab]"); if (rt) setResTab(rt.dataset.rtab); });
    document.addEventListener("click", e => {
      const t = e.target.closest("button,a,.chip,.swatch,img,.kb>button,.drop-zone,[data-go]"); if (!t) return;
      if (t.dataset.go) { e.preventDefault(); show(t.dataset.go); return; }
      if (t.matches("#nav button")) { show(t.dataset.page); return; }
      if (t.dataset.demo) { loadDemo(t.dataset.demo); return; }
      if (t.matches('a[href^="#m-"]')) { e.preventDefault(); const el = document.getElementById(t.getAttribute("href").slice(1)); if (el) el.scrollIntoView({ behavior: "smooth" }); return; }
      if (t.dataset.zoom) { openLightbox(t.dataset.zoom); return; }
      if (t.dataset.rm) { BTI.images.remove(t.dataset.rm); if (S.last) S.dirty = true; return; }
      if (t.dataset.tag) { BTI.images.toggleTag(t.dataset.img, t.dataset.tag); if (S.last) S.dirty = true; return; }
      if (t.dataset.kb) { const c = document.getElementById("kb-" + t.dataset.kb); c.classList.toggle("open"); t.setAttribute("aria-expanded", c.classList.contains("open")); return; }
      if (t.dataset.kbdemo) { show("input"); loadDemo(t.dataset.kbdemo); return; }
      if (t.dataset.kbai) { kbAI(t.dataset.kbai, t); return; }
      if (t.dataset.kbg) { S.kbFilter = t.dataset.kbg; renderExplain(); return; }
      if (t.dataset.preset) { BTI.settings.preset = t.dataset.preset; BTI.settings.colors = { light: {}, dark: {} }; afterSettings(true); return; }
      if (t.dataset.cload) { const c = getCases().find(x => x.id === t.dataset.cload); if (c) { fillForm(c.data); toast("Case loaded into the form."); show("input"); } return; }
      if (t.dataset.cdel) { BTI.store.set("cases", getCases().filter(x => x.id !== t.dataset.cdel)); renderTrain(); return; }
      if (t.dataset.tab && t.closest("#refTabs")) { S.refTab = t.dataset.tab; renderReference(); return; }
    });
    $("#menuBtn").onclick = () => $("#side").classList.toggle("open");
    $("#themeToggle").onclick = () => { BTI.settings.theme = isDark() ? "light" : "dark"; afterSettings($("#settings").classList.contains("active")); };
    $("#demoHome").onclick = () => loadDemo("iron");
    $("#runBtn").onclick = runAnalysis; $("#clearBtn").onclick = () => { clearForm(); toast("Form cleared."); };
    $("#saveCase").onclick = saveCase; $("#copyBtn").onclick = async () => { try { await navigator.clipboard.writeText(summaryText()); toast("Summary copied."); } catch (e) { toast("Copy failed.", true); } };
    $("#jsonBtn").onclick = downloadJSON; $("#printBtn").onclick = () => window.print();
    $("#lbClose").onclick = () => $("#lightbox").hidden = true; $("#lightbox").onclick = e => { if (e.target.id === "lightbox") $("#lightbox").hidden = true; };
    $("#kbSearch").addEventListener("input", drawKB); $("#refSearch").addEventListener("input", renderReference);

    /* images */
    const dz = $("#dropZone"), fi = $("#imgInput");
    dz.onclick = () => fi.click(); dz.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } };
    fi.onchange = () => { addFiles(fi.files); fi.value = ""; }; $("#camBtn").onclick = () => $("#camInput").click(); $("#camInput").onchange = e => { addFiles(e.target.files); e.target.value = ""; };
    ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("over"); })); ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("over"); }));
    dz.addEventListener("drop", e => addFiles(e.dataTransfer.files)); $("#imgClear").onclick = () => BTI.images.clear();
    $("#imgGrid").addEventListener("input", e => { if (e.target.dataset.cap) BTI.images.caption(e.target.dataset.cap, e.target.value); });
    BTI.on("images:changed", () => { renderImages(); });

    /* delegated: AI panel, train, settings */
    document.addEventListener("click", e => {
      const id = e.target.id;
      const apv = e.target.dataset && e.target.dataset.mlapprove;
      if (e.target.id === "mlAlgo") return;
      if (apv) { if (!BTI.can("config")) return toast("Your role cannot approve models.", true); if (!confirm("Approve model v" + apv + " and make it the active model? This is recorded in the audit log.")) return; const v = mlVersions().find(x => x.version === +apv); if (v) { S.model = v.model; BTI.store.set("model", v.model); BTI.audit("ml.approve", "version " + apv); renderTrain(); } return; }
      if (id === "aiExplain") aiSend("", true); else if (id === "aiSend") { const i = $("#aiInput"); if (i.value.trim()) { const v = i.value.trim(); i.value = ""; aiSend(v); } }
      else if (id === "aiReset") { S.chat = []; renderAI(); } else if (id === "aiCopy") { navigator.clipboard.writeText(S.chat.filter(m => m.role === "assistant" && !m.err).map(m => m.content).join("\n\n")); toast("Copied."); }
      else if (id === "csvFetch") { const u = val("csvUrl"); if (!u) return; try { BTI.net.guard(u, "loading a CSV from a web address"); } catch (e) { toast(e.message); return; } fetch(u).then(r => { if (!r.ok) throw new Error(r.status + " " + r.statusText); return r.text(); }).then(loadCsvText).catch(er => toast("Couldn't fetch: " + er.message + " (the server may block cross-origin requests — download the file and upload it instead)", true)); }
      else if (id === "trainCsv") trainFromCsv(); else if (id === "trainCases") trainFromCases();
      else if (id === "mlExport") download("blood-test-model.json", JSON.stringify(S.model, null, 2));
      else if (id === "mlDelete") { S.model = null; S.useModel = false; BTI.store.del("model"); BTI.store.set("ml:use", false); S.trainMsg = null; renderTrain(); }
      else if (id === "expJsonl") download("blood-test-cases.jsonl", getCases().map(c => JSON.stringify({ input: Object.assign({ gender: c.data.gender, age: c.data.age, clinical_details: c.data.clinical_details }, BTI.toShort(c.data)), label: c.label || null, rule_table: BTI.runSupplied(c.data).map(r => r.condition) })).join("\n"), "application/x-ndjson");
      else if (id === "expChat") download("blood-test-chat-finetune.jsonl", getCases().filter(c => c.label).map(c => { const f = BTI.runFull(c.data); return JSON.stringify({ messages: [{ role: "system", content: BTI.ai.SYSTEM }, { role: "user", content: BTI.ai.caseContext(f, { deidentify: true }) }, { role: "assistant", content: c.label }] }); }).join("\n"), "application/x-ndjson");
      else if (id === "expCsv") download("blood-test-cases.csv", caseCSV(getCases()), "text/csv");
      else if (id === "resetColors") { BTI.settings.colors[isDark() ? "dark" : "light"] = {}; afterSettings(true); }
      else if (id === "resetRanges") { BTI.settings.ranges = {}; afterSettings(true); toast("Ranges reset."); }
      else if (id === "aiTest") testProvider(null, $("#aiTestOut")); else if (id === "mwTest") testProvider("middleware", $("#mwTestOut"));
      else if (id === "expSettings") download("blood-test-settings.json", JSON.stringify(Object.assign({}, BTI.settings, { ai: Object.assign({}, BTI.settings.ai), middleware: Object.assign({}, BTI.settings.middleware, { authValue: undefined }) }), null, 2));
      else if (id === "wipe") { if (confirm("Delete all settings, saved cases, the trained model and stored keys from this browser?")) { try { localStorage.clear(); sessionStorage.clear(); } catch (er) { } location.reload(); } }
    });
    document.addEventListener("change", e => {
      const t = e.target;
      if (t.id === "csvFile" && t.files[0]) { const r = new FileReader(); r.onload = () => loadCsvText(String(r.result)).catch(er => toast(er.message, true)); r.readAsText(t.files[0]); }
      else if (t.id === "csvLabel") S.csv.labelCol = t.value === "" ? null : +t.value;
      else if (t.id === "csvGroup") S.csv.groupCol = t.value === "" ? null : +t.value;
      else if (t.dataset.map) { S.csv.map[t.dataset.map] = t.value === "" ? undefined : +t.value; renderTrain(); }
      else if (t.dataset.factor) { S.csv.factors[t.dataset.factor] = parseFloat(t.value) || 1; renderTrain(); }
      else if (t.id === "mlAlgo") { S.algo = t.value; }
      else if (t.id === "mlExt") { const f = t.files[0]; if (f && S.model) f.text().then(txt => { try { const rows = BTI.ml.parseCSV(txt), headers = rows[0].map(h => h.trim()), map = BTI.ml.autoMap(headers); let lc = headers.findIndex((h, i) => LABEL_HINT.test(h) && !Object.values(map).includes(i)); if (lc < 0) throw new Error("No label column found in the validation file."); const mapping = {}; Object.entries(map).forEach(([k, v]) => { if (v != null && v !== lc) mapping[k] = v; }); const ds = BTI.ml.buildDataset(rows, mapping, lc, {}); if (ds.y.length < 10) throw new Error("Need at least 10 labelled rows."); S.extMetrics = BTI.ml.externalValidate(S.model, ds); S.extName = f.name; BTI.audit("ml.externalValidation", `${f.name}: n=${ds.y.length}, accuracy ${(S.extMetrics.accuracy * 100).toFixed(1)}%`); renderTrain(); } catch (er) { toast(er.message, true); } }); }
      else if (t.id === "mlUse") { S.useModel = t.checked; BTI.store.set("ml:use", t.checked); }
      else if (t.dataset.clabel) { const cs = getCases(), c = cs.find(x => x.id === t.dataset.clabel); if (c) { c.label = t.value.trim(); BTI.store.set("cases", cs); renderTrain(); } }
      else if (t.id === "impSettings" && t.files[0]) { const r = new FileReader(); r.onload = () => { try { const j = JSON.parse(String(r.result)); BTI.settings = Object.assign({}, BTI.DEFAULT_SETTINGS, j); afterSettings(true); toast("Settings imported."); } catch (er) { toast("Invalid settings file.", true); } }; r.readAsText(t.files[0]); }
      else if (t.id === "aiKey") { BTI.secrets.set("ai-key", t.value.trim(), $("#aiRemember").checked); BTI.settings.ai.rememberKey = $("#aiRemember").checked; afterSettings(true); toast(t.value ? "Key saved." : "Key cleared."); }
      else if (t.id === "aiKey2") { BTI.secrets.set("ai-key2", t.value.trim(), false); toast(t.value ? "Second key saved for this session." : "Cleared."); renderSettings(); }
      else if (t.id === "aiRemember") { const k = BTI.secrets.get("ai-key"); BTI.settings.ai.rememberKey = t.checked; BTI.secrets.set("ai-key", k, t.checked); afterSettings(); }
      else if (t.id === "mwAuth") { BTI.secrets.set("mw-auth", t.value.trim(), false); toast(t.value ? "Auth value saved for this session." : "Cleared."); renderSettings(); }
      else if (t.dataset.set && (t.tagName === "SELECT" || t.type === "checkbox")) { setPath(t.dataset.set, t.type === "checkbox" ? t.checked : t.value); afterSettings(t.dataset.set === "ai.provider" || t.dataset.set === "ai2.provider" || t.dataset.set === "theme"); if (t.dataset.set === "lang") { BTI.i18n.apply(); buildNav(); show(location.hash.replace("#/", "") || "settings", true); } }
    });
    document.addEventListener("input", e => {
      const t = e.target;
      if (t.dataset.color) { const k = t.dataset.color, m = isDark() ? "dark" : "light"; BTI.settings.colors[m] = BTI.settings.colors[m] || {}; BTI.settings.colors[m][k] = t.value; afterSettings(); }
      else if (t.dataset.range) { const [id, sex, w] = t.dataset.range.split("|"), p = BTI.BY_ID[id], o = (BTI.settings.ranges[id] = BTI.settings.ranges[id] || {}), base = sex === "M" ? p.M : sex === "F" ? p.F : p.r; o[sex] = (o[sex] || base).slice(); const v = parseFloat(t.value); if (Number.isFinite(v)) { o[sex][+w] = v; BTI.saveSettings(); refreshHints(); S.dirty = !!S.last; } }
      else if (t.dataset.set && t.type === "range") { setPath(t.dataset.set, parseFloat(t.value)); if (t.dataset.set === "fontScale") $("#fsVal").textContent = Math.round(t.value * 100) + "%"; afterSettings(); }
      else if (t.dataset.set && t.type !== "checkbox" && t.tagName !== "SELECT") { setPath(t.dataset.set, t.dataset.num ? parseFloat(t.value) : t.value); BTI.saveSettings(); updateAIStatus(); }
    });
    document.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && $("#input").classList.contains("active")) { e.preventDefault(); runAnalysis(); }
      else if (e.key === "Escape") { $("#lightbox").hidden = true; $("#side").classList.remove("open"); }
      else if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const el = ($("#results").classList.contains("active") && !$("#resPaneExplain").hidden) ? $("#kbSearch") : $("#reference").classList.contains("active") ? $("#refSearch") : null; if (el) { e.preventDefault(); el.focus(); } }
    });
    window.addEventListener("hashchange", () => { const m = /^#\/(\w+)/.exec(location.hash); if (m) show(m[1], true); });
  }
  async function kbAI(id, btn) {
    const k = BTI.KB.find(x => x.id === id), box = btn.closest(".detail").querySelector(".kb-ai"); box.hidden = false; box.className = "kb-ai msg assistant thinking"; box.textContent = "Thinking";
    try { const t = await BTI.ai.chat([{ role: "user", content: `Explain "${k.title}" for a learner in plain language: what it means, the common causes, which other results help tell causes apart, and what is usually done next. Keep it under 250 words. General education only — no patient data.` }], { task: "explain" }); box.className = "kb-ai msg assistant"; box.innerHTML = md(t); }
    catch (e) { box.className = "kb-ai msg assistant err"; box.textContent = String(e.message || e); }
  }

  /* =====================  ACCESSIBLE NAMES  =====================
     Many controls are written as <div class="field"><label>Text</label><input></div> with no for/id link, and some pictures
     are inline SVG with role="img" but no name. This adds names after each render so screen readers announce them. */
  function a11yNames(root) {
    const txt = el => { if (!el) return ""; const c = el.cloneNode(true); c.querySelectorAll("small,.help,.mini,select,input").forEach(x => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); };
    root.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]),select,textarea").forEach(c => {
      if (c.hasAttribute("aria-label") || c.hasAttribute("aria-labelledby") || c.title || (c.id && root.querySelector('label[for="' + c.id + '"]')) || c.closest("label")) return;
      let n = "";
      const f = c.closest(".field"); if (f) n = txt(f.querySelector("label"));
      if (!n) { const r = c.closest(".set-row"); if (r) n = txt(r.querySelector("label")); }
      if (!n && c.dataset.rv !== undefined) n = "Review decision for finding " + (+c.dataset.rv + 1);
      if (!n && c.dataset.color) n = ({ brand: "Brand colour", brand2: "Second brand colour", accent: "Accent colour" })[c.dataset.color] || "Colour";
      if (!n) n = c.getAttribute("placeholder") || "";
      if (!n) { const k = c.closest(".card"); n = txt(k && k.querySelector(".card-title")); }
      if (!n && c.type === "file") n = "Choose a file";
      if (n) c.setAttribute("aria-label", n);
    });
    root.querySelectorAll('svg[role="img"]').forEach(s => {
      if (s.hasAttribute("aria-label") || s.querySelector("title")) return;
      const host = s.closest("button,a");
      if (host && txt(host)) { s.setAttribute("aria-hidden", "true"); s.removeAttribute("role"); } else s.setAttribute("aria-label", "Illustration");
    });
    root.querySelectorAll("th").forEach(h => { if (!h.textContent.trim() && !h.querySelector(".sr")) { const sp = document.createElement("span"); sp.className = "sr"; sp.textContent = "Actions"; h.appendChild(sp); } });
  }
  let a11yQueued = false;
  function a11yWatch() { new MutationObserver(() => { if (a11yQueued) return; a11yQueued = true; requestAnimationFrame(() => { a11yQueued = false; a11yNames(document.body); }); }).observe(document.body, { childList: true, subtree: true }); a11yNames(document.body); }

  /* =====================  INIT  ===================== */
  function init() {
    $("#ver").textContent = BTI.VERSION; $$(".ver2").forEach(e => e.textContent = BTI.VERSION);
    $("#homeStats").innerHTML = [[BTI.PARAMS.length, "laboratory parameters"], [BTI.SUPPLIED_RULE_TABLE.length, "supplied rules (unchanged)"], [19, "weighted pattern checks"], [BTI.KB.length, "explanation cards"], [5, "AI connection options"]].map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join("");
    applyTheme(); BTI.i18n && BTI.i18n.apply(); BTI.emit("app:init"); buildNav(); buildForm(); renderImages(); updateAIStatus(); wire(); restoreDraft();
    document.documentElement.style.setProperty("--fs", BTI.settings.fontScale);
    const m = /^#\/(\w+)/.exec(location.hash); show(m ? m[1] : "home", !m);
    a11yWatch();
  }
  window.BTI.util = { esc, fmt, toast, md, download, $, $$ };
  window.BTI.ui = { show, loadDemo, runAnalysis, fillForm, collectData, refreshHints, applyTheme, updateAIStatus, rerenderResults: () => { if (S.last) { computeLast(); renderResults(); } } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
