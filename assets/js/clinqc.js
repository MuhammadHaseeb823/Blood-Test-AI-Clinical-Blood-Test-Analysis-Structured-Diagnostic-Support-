/* ClinQC link: reads the QC status your separate ClinQC Pro app publishes through a small browser message bridge and shows it
   next to results. ClinQC stays the master QC record; this module never writes to it and never decides that a result is safe.
   Messages are treated as untrusted data: origin and window are checked, sizes are capped, values are validated.
   Protocol v1 is described in docs/CLINQC_INTEGRATION.md. Research and teaching use only. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const LIM = { analytes: 200, points: 2000, text: 120 };
  const STATUS = { in_control: "ok", warning: "warn", rejected: "crit", no_data: "na" };
  /* ClinQC Pro (biochemistry) names and abbreviations that mean the same test as a field here; the user map overrides these */
  const DEFAULT_MAP = { "Bilirubin (Total)": "bili", TBIL: "bili", "Uric Acid": "uric", UA: "uric", Iron: "iron", FE: "iron", "Calcium (Total)": "ca", CA: "ca", CREAT: "creat", UREA: "urea", ALP: "alp", LDH: "ldh", HGB: "hb", "NEUT%": "neup", "LYMPH%": "lymp", "MONO%": "monp", "EOS%": "eosp", "BASO%": "basp", "RETIC%": "retp", "RDW-SD": "rdwsd" };
  const DEFAULT = { enabled: false, url: "https://muhammadhaseeb823.github.io/Clinqc-Pro/", staleHours: 24, confirmSave: false, map: {} };
  const cfg = () => Object.assign({}, DEFAULT, (BTI.settings && BTI.settings.clinqc) || {});
  const str = (x, n) => (typeof x === "string" ? x : x == null ? "" : String(x)).slice(0, n || LIM.text);
  const num = x => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const isoMs = x => { const t = Date.parse(x); return Number.isFinite(t) ? t : null; };

  /* ---------- pure functions (unit-tested in Node) ---------- */
  /* map a ClinQC analyte name or code to a BTI parameter id; the user's own map wins, otherwise exact name/id/short-name match, never a guess */
  function mapParam(name, userMap) {
    const k = str(name).trim().toLowerCase(); if (!k) return null;
    const um = Object.assign({}, DEFAULT_MAP, userMap || cfg().map || {});
    for (const key of Object.keys(um)) if (key.toLowerCase() === k) return BTI.BY_ID && BTI.BY_ID[um[key]] ? um[key] : null;
    const P = BTI.PARAMS || [];
    const hit = P.find(p => [p.id, p.key, p.f, p.n].some(v => v && String(v).toLowerCase() === k));
    return hit ? hit.id : null;
  }
  /* validate a message from the bridge; returns {ok, error, data} */
  function sanitise(msg) {
    if (!msg || typeof msg !== "object") return { ok: false, error: "empty message" };
    if (msg.source !== "clinqc-bridge" || msg.type !== "clinqc:status") return { ok: false, error: "not a ClinQC status message" };
    if (msg.version !== 1) return { ok: false, error: "unsupported protocol version " + str(msg.version, 10) };
    if (!Array.isArray(msg.analytes)) return { ok: false, error: "analytes missing" };
    const gen = isoMs(msg.generated); if (gen == null) return { ok: false, error: "generated time missing or invalid" };
    const out = [], dropped = [];
    msg.analytes.slice(0, LIM.analytes).forEach((a, i) => {
      if (!a || typeof a !== "object" || !(str(a.name || a.code))) return dropped.push("#" + i + " has no name");
      const st = STATUS[a.status] ? a.status : null; if (!st) return dropped.push(str(a.name || a.code, 40) + ": unknown status");
      const pts = Array.isArray(a.points) ? a.points.slice(-LIM.points).map(p => ({ ts: isoMs(p && p.ts), value: num(p && p.value) })).filter(p => p.ts != null && p.value != null) : [];
      const cal = a.calibration && typeof a.calibration === "object" ? { date: str(a.calibration.date, 30), status: str(a.calibration.status, 30) } : null;
      out.push({ name: str(a.name || a.code), code: str(a.code, 40), instrument: str(a.instrument, 60), level: str(a.level, 40), lot: str(a.lot, 60), reagentLot: str(a.reagentLot, 60),
        calibration: cal, status: st, rules: Array.isArray(a.rules) ? a.rules.slice(0, 10).map(r => str(r, 12)) : [], lastRun: isoMs(a.lastRun), mean: num(a.mean), sd: num(a.sd), points: pts });
    });
    return { ok: true, data: { generated: gen, analytes: out, dropped, truncated: msg.analytes.length > LIM.analytes } };
  }
  /* recompute Westgard rules here from ClinQC's points (needs mean and SD > 0) so a disagreement can be seen */
  function recheck(a) {
    if (!(a.sd > 0) || a.mean == null || !a.points.length || !BTI.qcEvaluate) return null;
    const ev = BTI.qcEvaluate(a.points.slice().sort((x, y) => x.ts - y.ts).map(p => (p.value - a.mean) / a.sd)), last = ev[ev.length - 1] || [];
    const rej = last.filter(r => r !== "1-2s");
    return { k: rej.length ? "crit" : last.length ? "warn" : "ok", rules: last };
  }
  const ageHours = (cache, now) => cache ? ((now == null ? Date.now() : now) - cache.fetchedAt) / 3.6e6 : null;
  /* alerts for the analytes present in a result set (insight.v is keyed by BTI parameter id) */
  function alerts(insight, cache, now, conf) {
    const c = conf || cfg(); if (!c.enabled) return [];
    const out = [], A = (sev, t, why) => out.push({ sev, t, why });
    if (!cache || !cache.data) { A("warn", "QC status unknown (ClinQC not reached)", "Open the ClinQC link page and refresh. Until QC status is known, treat these results as unchecked."); return out; }
    const age = ageHours(cache, now), stale = age != null && age > c.staleHours;
    let any = false;
    cache.data.analytes.forEach(a => {
      const id = mapParam(a.name, c.map) || mapParam(a.code, c.map); if (!id || !insight.v || insight.v[id] == null) return; any = true;
      const nm = (BTI.BY_ID[id] || {}).f || a.name, where = [a.instrument, a.level && "level " + a.level, a.lot && "lot " + a.lot].filter(Boolean).join(", ");
      if (a.status === "rejected") A("crit", `QC failure (ClinQC): ${nm}`, `${where || "control"}: ${a.rules.join(", ") || "rejected"}. Do not rely on this result until QC is back in control.`);
      else if (a.status === "warning") A("warn", `QC warning (ClinQC): ${nm}`, `${where || "control"}: ${a.rules.join(", ") || "warning"}. Review before relying on this result.`);
      else if (a.status === "no_data") A("warn", `No current QC data (ClinQC): ${nm}`, "ClinQC has no recent control result for this analyte.");
      const r = recheck(a);
      if (r && r.k === "crit" && a.status === "in_control") A("warn", `ClinQC says in control, but the points breach ${r.rules.filter(x => x !== "1-2s").join(", ")}: ${nm}`, "This app recomputed the Westgard rules from the points ClinQC sent and got a different answer. Check both.");
    });
    if (any && stale) A("warn", "QC status is " + Math.round(age) + " h old", "The last ClinQC status was read " + Math.round(age) + " hours ago (limit " + c.staleHours + " h). Refresh it.");
    return out;
  }

  /* ---------- browser runtime: hidden iframe + postMessage ---------- */
  const CACHE_KEY = "clinqcCache";
  const getCache = () => BTI.store.get(CACHE_KEY, null);
  function fetchStatus(timeoutMs) {
    const c = cfg();
    return new Promise((ok, no) => {
      let u; try { u = new URL(c.url); } catch (e) { return no(new Error("The ClinQC address is not valid.")); }
      try { BTI.net.guard(c.url, "the ClinQC link"); } catch (e) { return no(e); }
      if (!/^https?:$/.test(u.protocol)) return no(new Error("Only http(s) addresses are allowed."));
      const fr = document.createElement("iframe"), id = "q" + Math.random().toString(36).slice(2), origin = u.origin; let done = false;
      fr.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden"; fr.setAttribute("aria-hidden", "true"); fr.setAttribute("sandbox", "allow-scripts allow-same-origin");
      const fin = (f, v) => { if (done) return; done = true; clearTimeout(tm); window.removeEventListener("message", on); fr.remove(); f(v); };
      const on = ev => { if (ev.origin !== origin || ev.source !== fr.contentWindow || !ev.data || ev.data.id !== id) return; const s = sanitise(ev.data); s.ok ? fin(ok, s.data) : fin(no, new Error("ClinQC sent something this app cannot use: " + s.error)); };
      const tm = setTimeout(() => fin(no, new Error("ClinQC did not answer in time. The bridge file may be missing from ClinQC, or the address is wrong.")), timeoutMs || 6000);
      window.addEventListener("message", on);
      fr.onload = () => { try { fr.contentWindow.postMessage({ source: "bti", type: "clinqc:status", id, version: 1 }, origin); } catch (e) { fin(no, e); } };
      fr.src = c.url + (c.url.includes("?") ? "&" : "?") + "bridge=1"; document.body.appendChild(fr);
    });
  }
  async function refresh() {
    const data = await fetchStatus(); const cache = { fetchedAt: Date.now(), data }; BTI.store.set(CACHE_KEY, cache);
    try { BTI.audit("clinqc.refresh", data.analytes.length + " analytes"); } catch (e) { /* best effort */ }
    BTI.emit && BTI.emit("clinqc:updated", cache); return cache;
  }

  BTI.clinqc = { DEFAULT_MAP, mapParam, sanitise, recheck, alerts, ageHours, getCache, refresh, config: cfg, DEFAULT, LIMITS: LIM };

  /* ---------- page ---------- */
  if (typeof document !== "undefined" && BTI.registerPage) {
    const { esc, fmt } = BTI, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const chart = a => {
      if (!(a.sd > 0) || a.mean == null || a.points.length < 2) return `<p class="mini">Not enough points or no mean/SD to draw a chart.</p>`;
      const ev = BTI.qcEvaluate(a.points.map(p => (p.value - a.mean) / a.sd)), m = { mean: a.mean, sd: a.sd };
      const W = 640, H = 200, ml = 44, mr = 12, mt = 10, mb = 22, Y = z => mt + (3.6 - z) / 7.2 * (H - mt - mb), X = i => ml + i / (a.points.length - 1) * (W - ml - mr);
      const lines = [-3, -2, 0, 2, 3].map(z => `<line x1="${ml}" x2="${W - mr}" y1="${Y(z)}" y2="${Y(z)}" stroke="${Math.abs(z) === 3 ? "var(--crit)" : Math.abs(z) === 2 ? "var(--warn)" : "var(--ok)"}" stroke-dasharray="${z ? "4 4" : ""}" opacity=".8"/><text x="${ml - 6}" y="${Y(z) + 3}" text-anchor="end" class="ax">${z ? (z > 0 ? "+" : "") + z + "SD" : "mean"}</text>`).join("");
      const zs = a.points.map(p => Math.max(-3.5, Math.min(3.5, (p.value - m.mean) / m.sd)));
      const dots = a.points.map((p, i) => { const bad = ev[i].filter(r => r !== "1-2s").length; return `<circle cx="${X(i)}" cy="${Y(zs[i])}" r="${bad ? 5 : 3.5}" fill="${bad ? "var(--crit)" : ev[i].length ? "var(--warn)" : "var(--brand)"}"><title>${new Date(p.ts).toLocaleString("en-GB")} · ${fmt(p.value)} (${((p.value - m.mean) / m.sd).toFixed(2)} SD)${ev[i].length ? " · " + ev[i].join(", ") : ""}</title></circle>`; }).join("");
      return `<svg class="area" viewBox="0 0 ${W} ${H}" role="img" aria-label="Levey-Jennings chart from ClinQC points">${lines}<polyline points="${zs.map((z, i) => X(i) + "," + Y(z)).join(" ")}" fill="none" stroke="var(--brand)" stroke-width="1.5" opacity=".6"/>${dots}</svg>`;
    };
    const tagFor = s => s === "rejected" ? "s-crit" : s === "warning" ? "s-mild" : s === "in_control" ? "s-ok" : "s-na";
    const SEL = { i: 0 };
    function page(el) {
      const c = cfg(), cache = getCache(), age = ageHours(cache), A = cache && cache.data ? cache.data.analytes : [], a = A[SEL.i] || A[0];
      el.innerHTML = `<div class="page-head"><div><h2>ClinQC link</h2><p class="sub">Reads QC status from your separate ClinQC Pro app and shows it next to results. ClinQC stays the master record. This page only reads.</p></div></div>
        <div class="alert info"><b>Not a QC system.</b> This app shows what ClinQC reports and recomputes the Westgard rules as a cross-check. It does not decide that a result is safe to report.</div>
        <div class="card"><div class="card-head"><h3 class="card-title">Connection</h3><span class="tag ${!c.enabled ? "s-na" : cache ? (age > c.staleHours ? "s-mild" : "s-ok") : "s-na"}">${!c.enabled ? "Switched off" : cache ? "Read " + (age < 1 ? Math.round(age * 60) + " min" : Math.round(age) + " h") + " ago" : "Not read yet"}</span></div>
          <label class="sw" style="display:flex;margin:6px 0"><input type="checkbox" id="cqOn" ${c.enabled ? "checked" : ""} ${BTI.can("config") ? "" : "disabled"}><span class="sw-t"></span><span class="sw-l">Use ClinQC status on results</span></label>
          <div class="grid g2"><div class="field"><label>ClinQC address<input id="cqUrl" value="${esc(c.url)}" ${BTI.can("config") ? "" : "disabled"}></label></div><div class="field"><label>Warn if status is older than (hours)<input id="cqStale" type="number" min="1" max="720" value="${c.staleHours}" ${BTI.can("config") ? "" : "disabled"}></label></div></div>
          <label class="sw" style="display:flex;margin:6px 0"><input type="checkbox" id="cqConf" ${c.confirmSave ? "checked" : ""} ${BTI.can("config") ? "" : "disabled"}><span class="sw-t"></span><span class="sw-l">Ask for confirmation before saving a record when QC has failed</span></label>
          <div class="row" style="gap:8px;margin-top:8px"><button class="btn primary" id="cqSave" ${BTI.can("config") ? "" : "disabled"}>Save settings</button><button class="btn" id="cqGo">Read ClinQC now</button><a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener" id="cqOpen">Open ClinQC Pro &#8599;</a><span class="mini" id="cqMsg"></span></div>
          <p class="mini">ClinQC needs the small bridge file described in <code>docs/CLINQC_INTEGRATION.md</code>. Only the address above is trusted; messages from anywhere else are ignored.</p></div>
        ${A.length ? `<div class="card"><h3 class="card-title">QC status from ClinQC (${A.length})</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>Analyte</th><th>Level</th><th>Lot</th><th>Reagent lot</th><th>Calibration</th><th>Status</th><th>Mapped to</th></tr></thead><tbody>${A.map((x, i) => { const id = mapParam(x.name, c.map) || mapParam(x.code, c.map); return `<tr data-i="${i}" class="${x === a ? "sel" : ""}" style="cursor:pointer"><td>${esc(x.name)}<div class="mini">${esc(x.instrument)}</div></td><td>${esc(x.level)}</td><td>${esc(x.lot)}</td><td>${esc(x.reagentLot)}</td><td class="mini">${x.calibration ? esc(x.calibration.status + (x.calibration.date ? " · " + x.calibration.date : "")) : "—"}</td><td><span class="tag ${tagFor(x.status)}">${esc(x.status.replace("_", " "))}${x.rules.length ? " · " + esc(x.rules.join(", ")) : ""}</span></td><td class="mini">${id ? esc((BTI.BY_ID[id] || {}).f) : "<b>not mapped</b>"}</td></tr>`; }).join("")}</tbody></table></div>
          ${cache.data.dropped.length ? `<p class="mini">Ignored ${cache.data.dropped.length} entries that were incomplete: ${esc(cache.data.dropped.slice(0, 5).join("; "))}</p>` : ""}
          <p class="mini">Analytes that are not mapped to a result field in this app cannot raise a warning on results. Add a mapping below.</p></div>
        ${a ? `<div class="card"><div class="card-head"><h3 class="card-title">${esc(a.name)} ${esc(a.level)}</h3>${(() => { const r = recheck(a); return r ? `<span class="tag ${r.k === "crit" ? "s-crit" : r.k === "warn" ? "s-mild" : "s-ok"}">Re-checked here: ${r.k === "ok" ? "in control" : r.k === "warn" ? "warning" : "breach"} ${esc(r.rules.join(", "))}</span>` : ""; })()}</div>${chart(a)}<p class="mini">${a.points.length} points received${a.mean != null ? " · mean " + fmt(a.mean) + (a.sd != null ? " ± " + fmt(a.sd) : "") : ""}${a.lastRun ? " · last run " + new Date(a.lastRun).toLocaleString("en-GB") : ""}. The rules in the chart use this app's Westgard settings, so they can differ from ClinQC's.</p></div>` : ""}` : `<div class="card"><p>No ClinQC data has been read yet. Switch the link on, then press <b>Read ClinQC now</b>.</p></div>`}
        <div class="card"><h3 class="card-title">Name mapping (optional)</h3><p class="mini">If ClinQC calls an analyte something this app does not recognise, enter it here as <code>ClinQC name = field</code> (one per line). Fields: ${(BTI.PARAMS || []).map(p => p.id).join(", ")}.</p>
          <textarea id="cqMap" rows="4" style="width:100%" ${BTI.can("config") ? "" : "disabled"}>${esc(Object.keys(c.map || {}).map(k => k + " = " + c.map[k]).join("\n"))}</textarea></div>`;
      $$("[data-i]", el).forEach(r => r.onclick = () => { SEL.i = +r.dataset.i; page(el); });
      const msg = t => { const m = $("#cqMsg", el); if (m) m.textContent = t; };
      $("#cqSave", el).onclick = () => {
        const url = $("#cqUrl", el).value.trim(); try { new URL(url); } catch (e) { return msg("That address is not valid."); }
        const map = {}; $("#cqMap", el).value.split("\n").forEach(l => { const [k, v] = l.split("="); if (k && v && BTI.BY_ID[v.trim()]) map[k.trim()] = v.trim(); });
        BTI.settings.clinqc = { enabled: $("#cqOn", el).checked, url, staleHours: Math.max(1, Math.min(720, +$("#cqStale", el).value || 24)), confirmSave: $("#cqConf", el).checked, map };
        BTI.saveSettings(); BTI.audit("clinqc.settings", BTI.settings.clinqc.enabled ? "on" : "off"); msg("Saved."); page(el);
      };
      $("#cqGo", el).onclick = async () => { msg("Reading…"); try { await refresh(); page(el); } catch (e) { msg(e.message || String(e)); } };
    }
    BTI.registerPage("clinqc", "ClinQC link", page);
  }
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
