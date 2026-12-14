/* Reports: build one structured report model, then export it as PDF (print), DOCX, XLSX, CSV or JSON.
   Every section is labelled with its provenance (automatic / AI-generated / manually recorded) and the
   review & approval block records who signed off. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI;
  const U = () => BTI.util, $ = (s, r) => (r || document).querySelector(s);
  const S = { src: "current", type: "combined", reviewer: "", note: "", status: "Draft" };
  const TYPES = { structured: "Structured report (nine sections)", cbc: "Complete blood count report", auto: "Automated interpretation report", ai: "AI interpretation report", manual: "Manual morphology report", aimorph: "AI morphology report", combined: "Combined haematology report", history: "Historical comparison report" };
  const PROV = { auto: "Generated automatically (formula / rule engines)", ai: "AI-generated — not clinically validated; requires professional review", manual: "Recorded manually by the user", reviewed: "Manually reviewed", input: "Entered or imported by the user" };
  const GENDER = g => g === "M" ? "Male" : g === "F" ? "Female" : "Not given";
  const dstr = ts => new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  function source() {
    if (S.src === "current") { const c = BTI.current && BTI.current(); if (!c) return null; if (!c.full) return null; return { last: c, rec: c.record || null, morph: c.morph, ai: c.ai, full: c.full, delta: c.delta }; }
    const rec = BTI.db.get(S.src); if (!rec) return null;
    const full = BTI.runFull(rec.data, { manualMorph: rec.morph });
    return { last: null, rec, morph: rec.morph, ai: rec.ai, full, delta: [] };
  }

  /* ---------------- model ---------------- */
  BTI.reportModel = function (type, src, review) {
    const f = src.full, d = f.data, a = f.insight, sec = [], meta = [];
    meta.push(["Patient", d.patient_name || "—"], ["Patient ID", d.patient_id || "—"], ["Age", d.age_value != null ? d.age_value + " " + d.age_unit : "not given"], ["Sex", GENDER(d.gender)]);
    if (d.pregnant) meta.push(["Pregnancy", "Yes (trimester " + d.trimester + ")"]);
    meta.push(["Sample date", d.sample_date || "—"], ["Laboratory", d.laboratory || "—"]);
    if (d.treatment) meta.push(["Clinical context", d.treatment]);
    { const rr = BTI.store.get("rulesReview", null); meta.push(["Rule review", rr ? "Signed off by " + rr.by + " (" + rr.date + ")" : "Not clinically reviewed"]); } if (src.rec) meta.push(["Record status", BTI.db.WF[BTI.db.wfStatus(src.rec)] + (BTI.db.wfStatus(src.rec) === "authorised" ? "" : " — not authorised; draft")]); const pr = f.profile; meta.push(["Reference profile", (pr.id ? BTI.PROFILES[pr.id] || pr.id : "No profile selected") + (pr.override ? " (manually selected: " + (pr.override.reason || "") + ")" : " (automatic)")]);
    const comb = type === "combined" || type === "structured", want = k => comb || type === k;
    if (want("cbc") || type === "auto") {
      const rows = [], calc = [];
      BTI.PARAMS.forEach(p => { const v = a.v[p.id]; if (v == null) return; const rg = a.rng[p.id], st = BTI.statusOf(p, v, rg), ent = d.entered && d.entered[p.key], ri = a.refInfo && a.refInfo[p.id];
        rows.push([p.f, fmt(v), p.u, ent ? ent.value + " " + ent.unit : "—", rg ? fmt(rg[0]) + "–" + fmt(rg[1]) : "none", st.t, ri ? ri.source : "—", "Measured / entered"]); });
      sec.push({ h: "Laboratory results", prov: PROV.input, head: ["Parameter", "Result", "Unit", "As entered (if converted)", "Reference interval", "Status", "Reference source", "Kind"], body: rows });
      ((a.formulas && a.formulas.rows) || []).filter(r => r.status === "ok").forEach(r => calc.push([r.name, fmt(r.value), r.unit || "", r.expr, "v" + r.version, "Calculated"]));
      if (calc.length) sec.push({ h: "Calculated indices", prov: PROV.auto, head: ["Index", "Value", "Unit", "Formula", "Version", "Kind"], body: calc });
      if (a.alerts.length) sec.push({ h: "Alerts and critical flags", prov: PROV.auto, bullets: a.alerts.map(x => `${x.t} — ${x.why}`) });
      if (a.quality.length) sec.push({ h: "Data-quality notes", prov: PROV.auto, bullets: a.quality });
    }
    if (want("auto")) {
      if (f.interp) sec.push({ h: "Automated interpretation (rule-based)", prov: PROV.auto, text: [f.interp.description], bullets: f.interp.findings.map(x => `${x.label} — ${x.detail} [basis: ${x.basis}]`) });
      if (f.supplied.length) sec.push({ h: "Supplied rule-table findings", prov: PROV.auto, bullets: f.supplied.map(r => `[${r.severity}] ${r.condition}: ${r.explanation}`) });
      if (a.patterns.length) sec.push({ h: "Pattern evidence (weight of evidence, not probability)", prov: PROV.auto, bullets: a.patterns.map(p => `${p.title} (${p.level}). Supporting: ${p.got.join("; ") || "none"}. Against: ${p.against.join("; ") || "none"}.`) });
    }
    if (want("ai")) sec.push(src.ai ? { h: "AI interpretation", prov: PROV.ai + ` (${src.ai.provider}${src.ai.model ? " / " + src.ai.model : ""}, ${dstr(src.ai.at)})`, text: src.ai.text.split(/\n+/).filter(Boolean) } : { h: "AI interpretation", prov: PROV.ai, text: ["Not run for this analysis."] });
    if (want("manual")) {
      const m = src.morph, ids = m ? Object.keys(m).filter(k => BTI.MORPH_BY_ID[k] && m[k].status) : [];
      sec.push(ids.length ? { h: "Manual morphology", prov: PROV.manual, head: ["Finding", "Status", "Grade", "Observed", "Fields", "Counted", "Notes"], body: ids.map(k => { const r = m[k]; return [BTI.MORPH_BY_ID[k].label, r.status, r.grade || "", r.observed || "", r.fields || "", r.counted || "", r.note || ""]; }) } : { h: "Manual morphology", prov: PROV.manual, text: ["No manual morphology was recorded."] });
    }
    if (want("aimorph")) {
      const am = BTI.getAIMorphRecord ? BTI.getAIMorphRecord() : null, ds = am && am.dets ? am.dets.filter(x => x.status !== "rejected") : [];
      sec.push(ds.length ? { h: "AI morphology", prov: PROV.ai + " Items are labelled with their human-verification status.", head: ["#", "Finding", "Confidence (model's own)", "Verification"], body: ds.map((x, i) => [i + 1, (BTI.MORPH_BY_ID[x.finding] || {}).label || x.finding, x.source === "human" ? "—" : Math.round(x.conf * 100) + "%", x.source === "human" ? "added by human" : x.status]) } : { h: "AI morphology", prov: PROV.ai, text: ["No AI morphology analysis is stored."] });
    }
    if (comb) {
      const E = BTI.engines && src.last ? BTI.engines(src.last) : null;
      if (E) { const names = { formula: "Formula engine", rules: "Rule engine", table: "Supplied rule table", pattern: "Pattern engine", ai: "AI interpretation", ml: "Machine learning", manual: "Manual morphology", aimorph: "AI morphology" }; sec.push({ h: "Engines and what each raised (kept separate)", prov: PROV.auto, head: ["Engine", "Ran", "Concepts raised"], body: Object.keys(names).filter(k => E[k]).map(k => [names[k], E[k].ran ? "yes" : (E[k].note || "no"), Array.from(E[k].set).join(", ") || "—"]) }); }
    }
    if (want("history") && d.patient_id) {
      const recs = BTI.db.byPatient(d.patient_id).slice(-8), pids = BTI.PARAMS.filter(p => recs.some(r => r.data[p.key] != null));
      if (recs.length > 1) sec.push({ h: "Historical comparison", prov: PROV.auto + " Values are shown in internal units; reference intervals and laboratories may differ between dates.", head: ["Parameter"].concat(recs.map(r => r.sampleDate || new Date(r.ts).toISOString().slice(0, 10)), ["Change (first→last)"]), body: pids.map(p => { const vs = recs.map(r => r.data[p.key]), a1 = vs.find(x => x != null), z = vs.slice().reverse().find(x => x != null); return [p.f + " (" + p.u + ")"].concat(vs.map(x => x == null ? "—" : fmt(x)), [a1 && z && a1 !== z ? ((z - a1) / a1 * 100).toFixed(0) + "%" : "—"]); }) });
      else sec.push({ h: "Historical comparison", prov: PROV.auto, text: ["Fewer than two stored results exist for this patient ID."] });
      if (src.delta && src.delta.some(x => x.flagged)) sec.push({ h: "Delta-check flags", prov: PROV.auto, bullets: src.delta.filter(x => x.flagged).map(x => `${BTI.BY_ID[x.id].n}: ${fmt(x.prev)} → ${fmt(x.cur)} (${x.pct > 0 ? "+" : ""}${x.pct.toFixed(0)}%, limit ±${x.limit}%)`) });
    }
    const refsUsed = Object.keys(f.sources || {});
    sec.push({ h: "References and versions", prov: PROV.auto, bullets: [`Reference source(s): ${refsUsed.join(" · ") || "none (results not assessed)"}`, `Reference set: ${f.versions.referenceSet}; internal library ${f.versions.internalLibrary ? "on" : "off"}`, `Formulas: ${f.versions.formulas.join(", ")}`, `Rule table ${f.versions.supplied}; pattern engine ${f.versions.patterns}; application v${f.versions.app}`, `Analysis computed ${dstr(Date.parse(f.versions.at))}`] });
    const ap = review || (src.rec && src.rec.approved) || {};
    sec.push({ h: "Review and approval", prov: PROV.reviewed, bullets: [`Status: ${ap.status || "Draft — not reviewed"}`, `Reviewed by: ${ap.by || "—"}`, `Date: ${ap.at ? dstr(ap.at) : "—"}`, `Comment: ${ap.note || "—"}`, "Sections above are labelled as automatic, AI-generated or manually recorded. This report supports professional review; it is not a diagnosis."] });
    if (type === "structured") return BTI.structureReport(sec, meta, src, review);
    return { title: TYPES[type], generated: new Date().toISOString(), meta, sections: sec, type };
  };

  /* Nine-section layout: 1 patient and sample, 2 results, 3 abnormal findings, 4 pattern analysis, 5 AI-assisted interpretation (with contradictions,
     missing information and uncertainty), 6 morphology, 7 historical comparison, 8 additional investigations, 9 human review.
     Each section keeps its provenance label (automatic, AI-generated, manual, reviewed). Nothing here is a diagnosis. */
  const GROUP = { "Laboratory results": 2, "Calculated indices": 2, "Data-quality notes": 2, "Abnormal findings": 3, "Alerts and critical flags": 3, "Automated interpretation (rule-based)": 4, "Supplied rule-table findings": 4, "Pattern evidence (weight of evidence, not probability)": 4,
    "AI interpretation": 5, "Engines and what each raised (kept separate)": 5, "Contradictions, uncertainty and missing information": 5, "Manual morphology": 6, "AI morphology": 6, "Historical comparison": 7, "Delta-check flags": 7, "Additional investigations to consider": 8, "References and versions": 9, "Review and approval": 9 };
  const GTITLE = { 2: "Laboratory results", 3: "Abnormal findings", 4: "Pattern analysis", 5: "AI-assisted interpretation", 6: "Morphology", 7: "Historical comparison", 8: "Additional investigations", 9: "Human review" };
  BTI.structureReport = function (sec, meta, src, review) {
    const f = src.full, a = f.insight, d = f.data, low = [], high = [], un = [];
    BTI.PARAMS.forEach(p => { const v = a.v[p.id]; if (v == null) return; const fl = a.flag[p.id], rg = a.rng[p.id]; if (!rg) { un.push(`${p.f} ${fmt(v)} ${p.u}`); return; } if (fl === "low") low.push(`${p.f} ${fmt(v)} ${p.u} (interval ${fmt(rg[0])}–${fmt(rg[1])})`); else if (fl === "high") high.push(`${p.f} ${fmt(v)} ${p.u} (interval ${fmt(rg[0])}–${fmt(rg[1])})`); });
    sec.push({ h: "Abnormal findings", prov: PROV.auto, head: ["Group", "Results"], body: [["Low", low.join("; ") || "none"], ["High", high.join("; ") || "none"], ["Critical alerts", a.alerts.map(x => x.t).join("; ") || "none"], ["Not assessed (no reference interval)", un.join("; ") || "none"]] });
    const E = BTI.engines && src.last ? BTI.engines(src.last) : null, F = E && BTI.fuse ? BTI.fuse(E, d) : null;
    if (F) {
      const bul = F.items.map(i => `${i.label}: ${i.status}${i.missing.length ? " Not testable without " + i.missing.join(", ") + "." : ""}`).concat(F.unresolved.map(u => "Unresolved: " + u));
      sec.push({ h: "Contradictions, uncertainty and missing information", prov: PROV.auto + " This summarises what separate engines raised; agreement is not proof, and nothing is a diagnosis.", bullets: bul.length ? bul : ["No engine raised a pattern concept for these inputs."] });
      const dis = BTI.discriminate ? BTI.discriminate(F, d) : [];
      sec.push({ h: "Additional investigations to consider", prov: PROV.auto + " Teaching prompts from unreviewed rules; for a clinician to judge, not advice.", bullets: dis.length ? dis.map(x => `${x.labelA} vs ${x.labelB}: ${x.missing.length ? "not entered: " + x.missing.join(", ") : "all listed tests entered"}${x.other.length ? "; also useful: " + x.other.join("; ") : ""}. ${x.lean}`) : ["No competing explanations were raised, so no further tests are suggested by the rules."] });
    } else sec.push({ h: "Additional investigations to consider", prov: PROV.auto, text: ["Not available: the engines' output is only built for the current analysis, not for a saved record opened from the list."] });
    const gnum = s => GROUP[s.h] || 9, ordered = sec.map((s, i) => ({ s, i })).sort((x, y) => gnum(x.s) - gnum(y.s) || x.i - y.i).map(x => x.s);
    ordered.forEach(s => { const g = gnum(s); s.h = g + ". " + (s.h === GTITLE[g] ? s.h : GTITLE[g] + " — " + s.h); });
    const ap = review || (src.rec && src.rec.approved) || {};
    return { title: TYPES.structured, generated: new Date().toISOString(), meta, metaTitle: "1. Patient and sample information", sections: ordered, type: "structured", status: ap.status || "Draft — not reviewed" };
  };

  /* ---------------- renderers ---------------- */
  const tbl = s => `<table><thead><tr>${s.head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${s.body.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  /* ---- report template: laboratory name, logo, header and footer note. The research/education disclaimer cannot be removed. ---- */
  const TPL_DEFAULT = { lab: "", address: "", logo: "", header: "", footer: "", signature: false, accent: "#0f766e" };
  const okColour = c => /^#[0-9a-fA-F]{6}$/.test(c || "") ? c : TPL_DEFAULT.accent;
  BTI.reportTemplate = {
    get() { const t = Object.assign({}, TPL_DEFAULT, (BTI.store && BTI.store.get("reportTemplate", {})) || {}); t.accent = okColour(t.accent); if (t.logo && !/^data:image\/(png|jpeg|gif|webp);base64,/.test(t.logo)) t.logo = ""; return t; },
    set(t) { const clean = { lab: String(t.lab || "").slice(0, 120), address: String(t.address || "").slice(0, 300), logo: t.logo || "", header: String(t.header || "").slice(0, 300), footer: String(t.footer || "").slice(0, 300), signature: !!t.signature, accent: okColour(t.accent) };
      const hist = BTI.store.get("reportTemplateHistory", []); hist.push({ ts: new Date().toISOString(), lab: clean.lab, header: clean.header, footer: clean.footer, accent: clean.accent, signature: clean.signature, hasLogo: !!clean.logo }); BTI.store.set("reportTemplateHistory", hist.slice(-20));
      BTI.store.set("reportTemplate", clean); return clean; },
    history() { return BTI.store.get("reportTemplateHistory", []); }
  };
  BTI.reportHTML = function (m, forPrint) {
    const T = BTI.reportTemplate.get(), brand = (T.lab || T.logo || T.address || T.header) ? `<div class="rep-brand" style="border-bottom:3px solid ${T.accent};padding-bottom:8px;margin-bottom:10px;display:flex;gap:12px;align-items:center">${T.logo ? `<img src="${T.logo}" alt="" style="max-height:56px;max-width:160px">` : ""}<div>${T.lab ? `<div style="font-size:18px;font-weight:700">${esc(T.lab)}</div>` : ""}${T.address ? `<div style="font-size:11px;color:#555">${esc(T.address)}</div>` : ""}${T.header ? `<div style="font-size:11px;color:#555">${esc(T.header)}</div>` : ""}</div></div>` : "";
    const tail = (T.footer ? `<div class="rep-foot">${esc(T.footer)}</div>` : "") + (T.signature ? `<div class="rep-sign" style="margin-top:28px;display:flex;gap:40px;font-size:12px"><div style="flex:1;border-top:1px solid #333;padding-top:4px">Reviewed by (name, signature)</div><div style="width:160px;border-top:1px solid #333;padding-top:4px">Date</div></div>` : "");
    return `<div class="rep">${brand}<h1>${esc(m.title)}</h1>${m.metaTitle ? `<h2>${esc(m.metaTitle)}</h2>` : ""}<div class="rep-meta">${m.meta.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>` + m.sections.map(s => `<section><h2>${esc(s.h)}</h2><div class="prov">${esc(s.prov)}</div>${(s.text || []).map(t => `<p>${esc(t)}</p>`).join("")}${s.head ? tbl(s) : ""}${s.bullets ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</section>`).join("") + `<div class="rep-foot">Generated ${esc(dstr(Date.parse(m.generated)))} by Blood Test Insight v${esc(BTI.VERSION)}. Educational decision support — not a diagnosis; requires professional review.</div>${tail}</div>`;
  };
  const csvCell = v => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  BTI.reportCSV = m => m.meta.map(([k, v]) => csvCell(k) + "," + csvCell(v)).join("\n") + "\n" + m.sections.map(s => "\n" + csvCell(s.h) + "\n# " + csvCell(s.prov) + "\n" + (s.head ? s.head.map(csvCell).join(",") + "\n" + s.body.map(r => r.map(csvCell).join(",")).join("\n") : (s.text || []).concat(s.bullets || []).map(csvCell).join("\n"))).join("\n");
  const x = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const colL = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  BTI.reportXLSX = function (m) {
    const sheets = [{ name: "Summary", rows: m.meta.map(([k, v]) => [k, v]).concat([[], ["Generated", m.generated], ["Note", "Educational decision support — not a diagnosis; requires professional review."]]) }];
    m.sections.forEach(s => { const rows = [[s.h], [s.prov]]; if (s.head) { rows.push(s.head); s.body.forEach(r => rows.push(r)); } else (s.text || []).concat(s.bullets || []).forEach(t => rows.push([t])); sheets.push({ name: s.h.replace(/[\\\/?*\[\]:]/g, " ").slice(0, 28), rows }); });
    const seen = new Set(); sheets.forEach(sh => { let n = sh.name || "Sheet", k = 2; while (seen.has(n.toLowerCase())) n = sh.name.slice(0, 25) + " " + k++; sh.name = n; seen.add(n.toLowerCase()); });
    const cell = (v, r, c) => { const ref = colL(c) + (r + 1); if (typeof v === "number" || (typeof v === "string" && v.trim() !== "" && /^-?\d+(\.\d+)?$/.test(v.trim()) && v.trim().length < 15 && !/^0\d/.test(v.trim()))) return `<c r="${ref}"><v>${+v}</v></c>`; return v === "" || v == null ? "" : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; };
    const files = [
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>` }
    ].concat(sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ri, ci)).join("")}</row>`).join("")}</sheetData></worksheet>` })));
    return BTI.zip.write(files);
  };
  BTI.reportDOCX = function (m) {
    const run = (t, o) => `<w:r><w:rPr>${o && o.b ? "<w:b/>" : ""}${o && o.i ? "<w:i/>" : ""}${o && o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}${o && o.c ? `<w:color w:val="${o.c}"/>` : ""}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
    const p = (t, o) => `<w:p>${o && o.bullet ? "<w:pPr><w:ind w:left=\"360\" w:hanging=\"240\"/></w:pPr>" + run("• ") : ""}${run(t, o)}</w:p>`;
    const tc = (t, h) => `<w:tc><w:tcPr><w:tcBorders><w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/></w:tcBorders>${h ? '<w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/>' : ""}</w:tcPr>${p(t, { b: h, sz: 18 })}</w:tc>`;
    const table = s => `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tr>${s.head.map(h => tc(h, true)).join("")}</w:tr>${s.body.map(r => `<w:tr>${r.map(c => tc(String(c), false)).join("")}</w:tr>`).join("")}</w:tbl>${p("")}`;
    const T = BTI.reportTemplate.get(); let body = (T.lab ? p(T.lab, { b: true, sz: 30, c: T.accent.slice(1) }) : "") + (T.address ? p(T.address, { sz: 18, c: "555555" }) : "") + (T.header ? p(T.header, { sz: 18, c: "555555" }) : "") + p(m.title, { b: true, sz: 36 }) + m.meta.map(([k, v]) => p(k + ": " + v)).join("");
    m.sections.forEach(s => { body += p(s.h, { b: true, sz: 26 }) + p(s.prov, { i: true, sz: 18, c: "666666" }) + (s.text || []).map(t => p(t)).join("") + (s.head ? table(s) : "") + (s.bullets || []).map(t => p(t, { bullet: true })).join(""); });
    body += p("Generated " + dstr(Date.parse(m.generated)) + " by Blood Test Insight v" + BTI.VERSION + ". Educational decision support — not a diagnosis; requires professional review.", { i: true, sz: 18 }) + (T.footer ? p(T.footer, { i: true, sz: 18 }) : "") + (T.signature ? p("Reviewed by (name, signature): ____________________   Date: ____________", { sz: 20 }) : "");
    return BTI.zip.write([
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
      { name: "word/document.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr></w:body></w:document>` }
    ]);
  };
  function saveBlob(name, data, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
  function printPDF(m) {
    const w = window.open("", "_blank"); if (!w) return U().toast("Pop-up blocked — allow pop-ups, then choose “Save as PDF” in the print dialog.", true);
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(m.title)}</title><style>body{font:13px/1.45 system-ui,sans-serif;color:#111;margin:24px}h1{font-size:22px;margin:0 0 8px}h2{font-size:15px;margin:18px 0 2px;border-bottom:1px solid #ccc;padding-bottom:2px}.prov{font-size:11px;color:#666;font-style:italic;margin-bottom:6px}.rep-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px;margin-bottom:6px}.rep-meta span{display:block;font-size:11px;color:#666}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #bbb;padding:3px 6px;text-align:left}th{background:#eee}.rep-foot{margin-top:20px;font-size:11px;color:#666}section{break-inside:avoid-page}</style>${BTI.reportHTML(m, true)}<script>onload=()=>setTimeout(()=>print(),300)<\/script>`); w.document.close();
  }

  /* ---------------- page ---------------- */
  function page(el) {
    const recs = BTI.db.all().slice().reverse(), cur = BTI.current && BTI.current(), src = source();
    const approved = src && src.rec && src.rec.approved;
    el.innerHTML = `<div class="card"><h2 class="card-title">Reports</h2><p class="mini">Choose what to report on, review the preview, record who reviewed it, then export. Sections show whether they were generated automatically, generated by AI, or recorded manually.</p>
      <div class="grid g3"><div class="field"><label>Analysis<select id="rpSrc"><option value="current" ${S.src === "current" ? "selected" : ""}>${cur ? "Current analysis" + (cur.data.patient_id ? " — " + esc(cur.data.patient_id) : "") : "Current analysis (none yet)"}</option>${recs.map(r => `<option value="${r.id}" ${S.src === r.id ? "selected" : ""}>${esc(r.patientId || "no id")} · ${esc(r.sampleDate || dstr(r.ts))}</option>`).join("")}</select></label></div>
        <div class="field"><label>Report type<select id="rpType">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${S.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label></div></div></div>
      ${!src ? `<div class="card empty"><p>No analysis available. Run an analysis, or pick a saved record.</p></div>` : `
      <div class="card"><h3 class="card-title">Review and approval</h3><div class="grid g4"><div class="field"><label>Status<select id="rvStatus">${["Draft — not reviewed", "Reviewed", "Approved"].map(s => `<option ${((approved && approved.status) || S.status) === s ? "selected" : ""}>${s}</option>`).join("")}</select></label></div><div class="field"><label>Reviewer name<input id="rvBy" value="${esc((approved && approved.by) || S.reviewer)}"></label></div><div class="field" style="grid-column:span 2"><label>Comment<input id="rvNote" value="${esc((approved && approved.note) || S.note)}"></label></div></div>
        <button class="btn" id="rvSave" ${BTI.can("review") && src.rec ? "" : "disabled"}>Save review to the record</button> <span class="mini">${src.rec ? "" : "Run the analysis with “save to records” on to store a review."}</span></div>
      <div class="card"><div class="card-head"><h3 class="card-title">Preview</h3><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn primary sm" data-x="pdf">PDF (print)</button><button class="btn sm" data-x="docx">Word (.docx)</button><button class="btn sm" data-x="xlsx">Excel (.xlsx)</button><button class="btn sm" data-x="csv">CSV</button><button class="btn sm" data-x="json">JSON</button></div></div><div id="rpPrev" class="rep-wrap"></div></div>`}`;
    $("#rpSrc", el).onchange = e => { S.src = e.target.value; page(el); }; $("#rpType", el).onchange = e => { S.type = e.target.value; page(el); };
    const T0 = BTI.reportTemplate.get(); let logo = T0.logo;
    el.insertAdjacentHTML("beforeend", `<div class="card" id="rtpl"><h3 class="card-title">Report template</h3><p class="mini">Put your laboratory's name, logo, header and footer on every report (preview, print, Word). It is saved in this browser only. The line "Educational decision support, not a diagnosis; requires professional review" is always kept.</p>
      <div class="grid g3"><div class="field"><label>Laboratory name<input id="tpLab" maxlength="120" value="${esc(T0.lab)}"></label></div><div class="field"><label>Address or contact<input id="tpAddr" maxlength="300" value="${esc(T0.address)}"></label></div><div class="field"><label>Accent colour<input id="tpCol" type="color" value="${T0.accent}"></label></div></div>
      <div class="grid g3"><div class="field"><label>Header note<input id="tpHead" maxlength="300" value="${esc(T0.header)}" placeholder="e.g. Haematology department"></label></div><div class="field"><label>Footer note<input id="tpFoot" maxlength="300" value="${esc(T0.footer)}" placeholder="e.g. Report reference or contact"></label></div><div class="field"><label>Logo (PNG or JPEG, under 200 KB)<input id="tpLogo" type="file" accept="image/png,image/jpeg"></label></div></div>
      <label class="mini"><input type="checkbox" id="tpSig" ${T0.signature ? "checked" : ""}> Add a signature and date line</label>
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn primary" id="tpSave">Save template</button><button class="btn" id="tpReset">Reset</button><button class="btn" id="tpNoLogo">Remove logo</button><span class="mini" id="tpMsg">${BTI.reportTemplate.history().length} saved version${BTI.reportTemplate.history().length === 1 ? "" : "s"} in the history.</span></div></div>`);
    $("#tpLogo", el).onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 200 * 1024) { $("#tpMsg", el).textContent = "Logo is over 200 KB."; e.target.value = ""; return; } const r = new FileReader(); r.onload = () => { logo = String(r.result); $("#tpMsg", el).textContent = "Logo loaded. Press Save template."; }; r.readAsDataURL(f); };
    $("#tpNoLogo", el).onclick = () => { logo = ""; $("#tpMsg", el).textContent = "Logo removed. Press Save template."; };
    $("#tpSave", el).onclick = () => { BTI.reportTemplate.set({ lab: $("#tpLab", el).value, address: $("#tpAddr", el).value, header: $("#tpHead", el).value, footer: $("#tpFoot", el).value, accent: $("#tpCol", el).value, signature: $("#tpSig", el).checked, logo }); U().toast("Template saved."); page(el); };
    $("#tpReset", el).onclick = () => { BTI.reportTemplate.set({}); U().toast("Template reset."); page(el); };
    if (!src) return;
    const review = () => ({ status: $("#rvStatus", el).value, by: $("#rvBy", el).value.trim(), note: $("#rvNote", el).value.trim(), at: Date.now() });
    const model = () => BTI.reportModel(S.type, src, ($("#rvBy", el).value.trim() || $("#rvNote", el).value.trim() || $("#rvStatus", el).value.indexOf("Draft") < 0) ? review() : null);
    const prev = () => { $("#rpPrev", el).innerHTML = BTI.reportHTML(model()); }; prev();
    ["rvStatus", "rvBy", "rvNote"].forEach(id => $("#" + id, el).addEventListener("input", () => { S.status = $("#rvStatus", el).value; S.reviewer = $("#rvBy", el).value; S.note = $("#rvNote", el).value; prev(); }));
    $("#rvSave", el).onclick = () => { if (!src.rec) return; BTI.db.update(src.rec.id, { approved: review() }); BTI.audit("report.review", `${src.rec.patientId || ""} ${review().status} by ${review().by}`); U().toast("Review saved."); };
    el.querySelectorAll("[data-x]").forEach(b => b.onclick = () => {
      const m = model(), base = (S.type + "-" + (src.full.data.patient_id || "report")).replace(/[^\w-]+/g, "_"); BTI.audit("report.export", `${S.type} ${b.dataset.x}`);
      try {
        if (b.dataset.x === "pdf") printPDF(m);
        else if (b.dataset.x === "csv") saveBlob(base + ".csv", BTI.reportCSV(m), "text/csv");
        else if (b.dataset.x === "json") saveBlob(base + ".json", JSON.stringify({ report: m, analysis: { data: src.full.data, versions: src.full.versions, sources: src.full.sources } }, null, 2), "application/json");
        else if (b.dataset.x === "xlsx") saveBlob(base + ".xlsx", BTI.reportXLSX(m), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        else saveBlob(base + ".docx", BTI.reportDOCX(m), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      } catch (e) { U().toast("Export failed: " + e.message, true); }
    });
  }
  BTI.registerPage("reports", "Reports", page);
})(typeof window !== "undefined" ? window : globalThis);
