/* Visual dashboard (replaces the table-style one). Everything is computed from the records stored in this browser. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI, V = BTI.viz, C = V.C;
  const $ = (s, r) => (r || document).querySelector(s);
  const ico = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = { users: ico('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>'), flask: ico('<path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7.5 15h9"/>'), alert: ico('<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v5M12 17.5v.5"/>'), bolt: ico('<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>'), eye: ico('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'), inbox: ico('<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6l2-8Z"/>') };
  const day = ts => new Date(ts).toISOString().slice(0, 10);
  const dlab = s => { const d = new Date(s); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  const SYN = [
    { id: "SYN-001", n: "Synthetic A", d: { gender: "F", age: 34, wbc: 6.8, rbc: 4.2, hb: 8.6, hct: .27, mcv: 64, mch: 20.5, mchc: 31.9, rdw: 17.2, plt: 480, ferritin: 6 }, trend: { hb: 1.18, mcv: 1.1, plt: .8 } },
    { id: "SYN-002", n: "Synthetic B", d: { gender: "M", age: 62, wbc: 3.6, rbc: 2.9, hb: 9.1, hct: .31, mcv: 107, mch: 31.4, mchc: 29.4, rdw: 16.5, plt: 118, neut_abs: 1.6, b12: 120 }, trend: { hb: 1.12, plt: 1.25 } },
    { id: "SYN-003", n: "Synthetic C", d: { gender: "M", age: 55, wbc: 16.4, rbc: 4.4, hb: 12.6, hct: .38, mcv: 86, mch: 28.6, mchc: 33.2, rdw: 14, plt: 410, neut_abs: 12.9, lymph_abs: 2.1, crp: 142 }, trend: { wbc: .55, crp: .3 } },
    { id: "SYN-004", n: "Synthetic D", d: { gender: "F", age: 24, wbc: 6.2, rbc: 6.1, hb: 11.8, hct: .37, mcv: 61, mch: 19.3, mchc: 31.8, rdw: 13.2, plt: 260, ferritin: 78 }, trend: {} },
    { id: "SYN-005", n: "Synthetic E", d: { gender: "F", age: 8, age_unit: "years", wbc: 7.5, rbc: 4.6, hb: 12.4, hct: .37, mcv: 80, mch: 27, mchc: 33.5, rdw: 13, plt: 320 }, trend: {} },
    { id: "SYN-006", n: "Synthetic F", d: { gender: "F", age: 29, wbc: 9.8, rbc: 2.7, hb: 8.2, hct: .25, mcv: 93, mch: 30.4, mchc: 32.8, rdw: 20.8, plt: 310, bilirubin: 58 }, trend: { hb: 1.1 } }
  ];
  function addSamples() {
    const now = Date.now(), list = BTI.db.all();
    SYN.forEach((s, pi) => { const n = 3 + (pi % 3); for (let k = 0; k < n; k++) {
      const f = k / (n - 1), raw = Object.assign({ patient_id: s.id, patient_name: s.n }, s.d);
      Object.keys(s.trend).forEach(p => { raw[p] = +(raw[p] * (1 + (s.trend[p] - 1) * f)).toPrecision(3); });
      Object.keys(raw).forEach(p => { if (typeof raw[p] === "number" && !["age"].includes(p)) raw[p] = +(raw[p] * (1 + ((pi * 7 + k * 3) % 5 - 2) / 100)).toPrecision(3); });
      const ts = now - (n - 1 - k) * (5 + pi * 3) * 864e5 - pi * 36e5; raw.sample_date = day(ts);
      const full = BTI.runFull(raw), rec = BTI.db.fromAnalysis({ full, ts, data: full.data }, { source: "demo" }); list.push(rec);
    } });
    BTI.db._save(list); BTI.audit("demo.samples", "added " + list.filter(r => r.source === "demo").length + " synthetic records");
  }
  function lastN(recs, days) { const out = []; const t0 = new Date(); t0.setHours(0, 0, 0, 0); for (let i = days - 1; i >= 0; i--) { const d = new Date(t0 - i * 864e5), k = day(d.getTime() + 12 * 36e5 - 12 * 36e5); out.push({ key: d.toISOString().slice(0, 10), label: dlab(d), v: 0 }); } recs.forEach(r => { const k = r.sampleDate || day(r.ts), o = out.find(x => x.key === k); if (o) o.v++; }); return out; }
  let edit = false;
  const WIDGETS = ["daily", "status", "abnormal", "findings", "profiles", "latest", "review", "engines", "people"], WN = { daily: "Analyses per day", status: "Result values", abnormal: "Most often abnormal", findings: "Automated findings", profiles: "Reference profiles", latest: "Latest analysis", review: "Needs review", engines: "Engines", people: "Recent & favourite patients" };
  function layoutStore() { const l = BTI.store.get("dashLayout", {}); return { order: (l.order || []).filter(x => WIDGETS.includes(x)).concat(WIDGETS.filter(x => !(l.order || []).includes(x))), hidden: l.hidden || [] }; }
  function applyLayout(el) {
    const grid = el.querySelector(".d-grid"), cards = Array.from(grid.children), by = {}; cards.forEach((c, i) => { c.dataset.w = WIDGETS[i]; by[WIDGETS[i]] = c; });
    const L = layoutStore(); L.order.forEach(id => grid.appendChild(by[id]));
    L.order.forEach(id => { const c = by[id], hid = L.hidden.includes(id); if (hid && !edit) { c.remove(); return; } if (edit) { c.classList.toggle("w-hidden", hid); c.draggable = true; c.classList.add("w-edit"); const bar = document.createElement("div"); bar.className = "w-bar"; bar.innerHTML = `<span class="mini">⠿ drag to move · ${WN[id]}</span><button class="btn sm ghost" data-whide="${id}">${hid ? "Show" : "Hide"}</button>`; c.prepend(bar); } });
    if (!edit) return;
    let drag = null;
    grid.addEventListener("dragstart", e => { const c = e.target.closest("[data-w]"); if (c) { drag = c.dataset.w; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", drag); } catch (x) { } } });
    grid.addEventListener("dragover", e => { if (drag) e.preventDefault(); });
    grid.addEventListener("drop", e => { e.preventDefault(); const t = e.target.closest("[data-w]"); if (!t || !drag || t.dataset.w === drag) return; const l = layoutStore(), o = l.order.filter(x => x !== drag); o.splice(o.indexOf(t.dataset.w), 0, drag); BTI.store.set("dashLayout", { order: o, hidden: l.hidden }); drag = null; dash(el); });
    grid.addEventListener("click", e => { const b = e.target.closest("[data-whide]"); if (!b) return; const l = layoutStore(), id = b.dataset.whide; BTI.store.set("dashLayout", { order: l.order, hidden: l.hidden.includes(id) ? l.hidden.filter(x => x !== id) : l.hidden.concat([id]) }); dash(el); });
  }
  function dash(el) {
    const recs = BTI.db.all(), pats = BTI.db.patients(), batches = BTI.db.batches(), hasDemo = recs.some(r => r.source === "demo");
    const abn = recs.filter(r => r.summary.flagged.length), crit = recs.filter(r => r.summary.critical.length);
    const pend = recs.filter(r => !r.morph && (r.summary.interp || []).some(i => ["anaemia", "microcytosis", "macrocytosis", "hypochromia", "thrombocytopenia", "neutropenia", "pancytopenia", "bicytopenia"].includes(i)));
    const daily = lastN(recs, 30), spark = daily.map(d => d.v), unass = recs.filter(r => !r.summary.flagged.length && !r.summary.profile), assessed = recs.length - unass.length, rate = assessed ? Math.round(abn.length / assessed * 100) : 0;
    /* value-level status distribution */
    let nOk = 0, nLow = 0, nHigh = 0; recs.forEach(r => { const fl = {}; r.summary.flagged.forEach(x => { fl[x.id] = x.flag; }); BTI.PARAMS.forEach(p => { if (r.data[p.key] == null) return; if (fl[p.id] === "low") nLow++; else if (fl[p.id] === "high") nHigh++; else nOk++; }); });
    const cnt = {}, flagLow = {}, flagHigh = {}, prof = {}, find = {};
    recs.forEach(r => { r.summary.flagged.forEach(x => { cnt[x.id] = (cnt[x.id] || 0) + 1; (x.flag === "low" ? flagLow : flagHigh)[x.id] = (x.flag === "low" ? flagLow : flagHigh)[x.id] + 1 || 1; }); const pr = BTI.PROFILES[r.summary.profile] || r.summary.profile || "Not assessed"; prof[pr] = (prof[pr] || 0) + 1; (r.summary.interp || []).forEach(i => { find[i] = (find[i] || 0) + 1; }); });
    const topP = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 7).map(id => ({ label: BTI.BY_ID[id].f, v: cnt[id], parts: [{ v: flagLow[id] || 0, color: C.low }, { v: flagHigh[id] || 0, color: C.sig }] }));
    const lab = Object.fromEntries((BTI.interp ? BTI.interp.SIMPLE.concat(BTI.interp.COMPOSITE) : []).map(r => [r.id, r.label.replace(/ \(.*/, "")]));
    const topF = Object.keys(find).sort((a, b) => find[b] - find[a]).slice(0, 7).map(id => ({ label: lab[id] || id, v: find[id], color: C.accent }));
    const palette = ["var(--brand)", "var(--accent)", "var(--warn)", "var(--ok)", "var(--high)", "var(--muted)"];
    const profSegs = Object.keys(prof).map((k, i) => ({ label: String(k).split(" (")[0], v: prof[k], color: palette[i % palette.length] }));
    const latest = recs.slice().sort((a, b) => b.ts - a.ts)[0];
    let snap = "";
    if (latest) { try { const f = BTI.runFull(latest.data, { manualMorph: latest.morph }), a = f.insight; const keys = ["hb", "mcv", "wbc", "plt", "rdw", "neu"].filter(k => a.v[k] != null).slice(0, 6); snap = keys.map(k => { const p = BTI.BY_ID[k]; return V.gauge(p, a.v[k], a.rng[k], BTI.statusOf(p, a.v[k], a.rng[k])); }).join(""); } catch (e) { snap = ""; } }
    const kpi = [
      V.kpi({ icon: I.users, label: "Patients", value: pats.length, sub: pats.filter(p => p.records > 1).length + " with repeat results", go: "records" }),
      V.kpi({ icon: I.flask, label: "Analyses", value: recs.length, sub: "last 30 days", spark: V.spark(spark), go: "records" }),
      V.kpi({ icon: I.alert, label: "Abnormal rate", value: rate + "<small>%</small>", sub: abn.length + " of " + assessed + " assessed" + (unass.length ? " (" + unass.length + " not assessed)" : ""), tone: rate > 60 ? "warn" : "", go: "records" }),
      V.kpi({ icon: I.bolt, label: "Critical flags", value: crit.length, sub: crit.length ? "need prompt review" : "none flagged", tone: crit.length ? "crit" : "ok", go: "records" }),
      V.kpi({ icon: I.eye, label: "Morphology pending", value: pend.length, sub: "abnormal indices, no film record", go: "morph" }),
      V.kpi({ icon: I.inbox, label: "Imports", value: batches.length, sub: batches.reduce((a, b) => a + (b.rolledBack ? 0 : b.count), 0) + " records imported", go: "import" })
    ].join("");
    const eng = [["formulas", "Formulas"], ["rules", "Rules"], ["ai", "AI"], ["aiMorph", "AI morphology"], ["ml", "ML"], ["manualMorphFeed", "Manual morphology feed"], ["refLibrary", "Reference library"], ["history", "History"]].filter(e => BTI.integrations.LIST.some(l => l[0] === e[0]));
    el.innerHTML = `<div class="dash2">
      <div class="d-hero"><div><h2>Dashboard</h2><p>${recs.length ? `${recs.length} analyses · ${pats.length} patients${hasDemo ? " · includes synthetic sample data" : ""}` : "No data yet — add a result, import files, or load synthetic samples to see the charts."}</p></div>
        <div class="row"><button class="btn primary" data-go="input">New analysis</button><button class="btn" data-go="import">Import files</button>${hasDemo ? `<button class="btn ghost" id="dRmSamples">Remove samples</button>` : `<button class="btn ghost" id="dAddSamples">Load synthetic samples</button>`}${edit ? `<button class="btn ghost" id="dReset">Reset layout</button>` : ""}<button class="btn ghost" id="dLayout">${edit ? "Done" : "Customise layout"}</button><button class="btn ghost" id="dConv">⇄ Units</button></div></div>
      <div class="kpis">${kpi}</div>
      <div class="d-grid">
        <div class="card span2"><div class="card-head"><h3 class="card-title"><a href="#/trends" data-go="trends" class="d-link">Analyses per day</a></h3><span class="mini">by sample date · last 30 days</span></div>${V.area(daily, { label: "Analyses per day" })}</div>
        <div class="card"><h3 class="card-title"><a href="#/results" data-go="results" class="d-link">Result values</a></h3>${V.donut([{ label: "Within interval", v: nOk, color: C.ok }, { label: "Below interval", v: nLow, color: C.low }, { label: "Above interval", v: nHigh, color: C.sig }], { big: nOk + nLow + nHigh, small: "values", label: "Result status" })}</div>
        <div class="card"><h3 class="card-title"><a href="#/records" data-go="records" class="d-link">Most often abnormal</a></h3><p class="mini"><i class="dot" style="background:var(--low)"></i>below <i class="dot" style="background:var(--high)"></i>above</p>${V.hbars(topP, { empty: "No abnormal values yet." })}</div>
        <div class="card"><h3 class="card-title"><a href="#/aiinterp" data-go="aiinterp" class="d-link">Automated findings</a></h3>${V.hbars(topF, { empty: "No automated findings yet." })}</div>
        <div class="card"><h3 class="card-title"><a href="#/labprofiles" data-go="labprofiles" class="d-link">Reference profiles</a></h3>${V.donut(profSegs, { big: recs.length, small: "analyses", label: "Reference profiles" })}</div>
        <div class="card span2"><div class="card-head"><h3 class="card-title"><a href="#/results" data-go="results" class="d-link">Latest analysis at a glance</a></h3>${latest ? `<span class="mini">${esc(latest.patientId || "no ID")} · ${esc(latest.sampleDate || "")}</span>` : ""}</div>${snap ? `<div class="gauges">${snap}</div>` : `<p class="mini">Run an analysis to see each value placed against its reference interval.</p>`}</div>
        <div class="card"><h3 class="card-title"><a href="#/records" data-go="records" class="d-link">Needs review</a></h3>${crit.length || pend.length ? crit.slice(-3).reverse().map(r => `<div class="rv crit"><a href="#" class="d-link" data-ropen="${esc(r.id)}"><b>${esc(r.patientId || "no ID")}</b></a><span>${esc(r.summary.critical[0])}</span></div>`).join("") + pend.slice(-3).reverse().map(r => `<div class="rv"><a href="#" class="d-link" data-ropen="${esc(r.id)}"><b>${esc(r.patientId || "no ID")}</b></a><span>Morphology not recorded</span></div>`).join("") : `<p class="mini">Nothing waiting.</p>`}</div>
        <div class="card"><h3 class="card-title"><a href="#/admin" data-go="admin" class="d-link">Engines</a></h3><div class="eng">${eng.map(e => `<span class="pill ${BTI.integrations.on(e[0]) ? "ok" : "mute"}">${esc(e[1])} ${BTI.integrations.on(e[0]) ? "on" : "off"}</span>`).join("")}</div><button class="btn sm ghost" data-go="admin" style="margin-top:8px">Manage</button></div>
        <div class="card"><h3 class="card-title"><a href="#/records" data-go="records" class="d-link">Recent &amp; favourite patients</a></h3>${peopleHTML(pats)}</div>
      </div></div>`;
    el.querySelectorAll("[data-fav]").forEach(b => b.onclick = () => { BTI.favourites.toggle(b.dataset.fav); dash(el); });
    el.querySelectorAll("[data-openpat]").forEach(b => b.onclick = () => BTI.openPatient && BTI.openPatient(b.dataset.openpat));
    const a = $("#dAddSamples", el); if (a) a.onclick = () => { addSamples(); dash(el); };
    const r = $("#dRmSamples", el); if (r) r.onclick = () => { BTI.db._save(BTI.db.all().filter(x => x.source !== "demo")); BTI.audit("demo.remove", ""); dash(el); };
    applyLayout(el);
    const rs = $("#dReset", el); if (rs) rs.onclick = () => { BTI.store.del("dashLayout"); dash(el); };
    $("#dLayout", el).onclick = () => { edit = !edit; dash(el); };
    $("#dConv", el).onclick = () => BTI.openConverter && BTI.openConverter();
  }
  function peopleHTML(pats) {
    const fav = BTI.favourites ? BTI.favourites.list() : [], by = Object.fromEntries(pats.map(p => [p.key, p]));
    const favP = fav.map(k => by[k]).filter(Boolean), rec = pats.filter(p => !fav.includes(p.key)).slice(0, 5);
    const row = p => `<div class="rv"><button class="btn sm ghost" data-fav="${esc(p.key)}" title="${fav.includes(p.key) ? "Remove from favourites" : "Add to favourites"}" aria-label="Toggle favourite">${fav.includes(p.key) ? "★" : "☆"}</button> <button class="btn sm ghost" data-openpat="${esc(p.key)}"><b>${esc(p.id || "(no ID)")}</b></button><span>${p.records} record(s)</span></div>`;
    if (!favP.length && !rec.length) return '<p class="mini">No patients yet.</p>';
    return (favP.length ? '<p class="mini">Favourites</p>' + favP.map(row).join("") : "") + (rec.length ? '<p class="mini">Recent</p>' + rec.map(row).join("") : "");
  }
  BTI.registerPage("dashboard", "Dashboard", dash);
})(typeof window !== "undefined" ? window : globalThis);
