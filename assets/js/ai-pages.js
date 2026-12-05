/* AI interpretation page (7-section structure) and AI morphology page (detections + human verification).
   Both are separate engines: they never overwrite the rule results or the manual morphology record. */
(function (root) {
  "use strict";
  const BTI = root.BTI, { esc, fmt } = BTI;
  const U = () => BTI.util, $ = (s, r) => (r || document).querySelector(s);
  const KEY = "aiMorph";
  const A = { busy: false, err: "", files: [], q: "", out: null, fbusy: false, ferr: "" };
  /* ---- attachments for the AI: pictures, PDFs, spreadsheets, text ---- */
  const TEXT_EXT = /\.(csv|tsv|txt|json|xml|hl7|oru|astm|ast|md)$/i;
  const b64 = ab => { let s = "", u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  function shrinkFile(file) {
    return new Promise((res, rej) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.86)); }; img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Couldn't read “" + file.name + "” as a picture (use JPG, PNG or WebP).")); }; img.src = url; });
  }
  BTI.ai.attach = async function (fileList) {
    const errs = [];
    for (const f of Array.from(fileList || [])) {
      if (A.files.length >= 8) { errs.push("Limit of 8 attachments."); break; }
      try {
        const id = BTI.db.uid("f");
        if (/^image\//.test(f.type)) A.files.push({ id, name: f.name, kind: "image", mime: "image/jpeg", dataUrl: await shrinkFile(f) });
        else if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) { if (f.size > 15e6) throw new Error("“" + f.name + "” is over 15 MB."); A.files.push({ id, name: f.name, kind: "pdf", mime: "application/pdf", data: b64(await f.arrayBuffer()), size: f.size }); }
        else if (/\.xlsx$/i.test(f.name)) { const g = await BTI.importer.gridsFromXLSX(await f.arrayBuffer()); A.files.push({ id, name: f.name, kind: "text", text: g.map((sh, i) => "Sheet " + (i + 1) + "\n" + sh.map(r => r.join("\t")).join("\n")).join("\n\n").slice(0, 15000) }); }
        else if (/\.xls$/i.test(f.name)) { const g = BTI.importer.gridsFromXLS(await f.arrayBuffer()); A.files.push({ id, name: f.name, kind: "text", text: g.map((sh, i) => "Sheet " + (i + 1) + "\n" + sh.map(r => r.join("\t")).join("\n")).join("\n\n").slice(0, 15000) }); }
        else if (/\.docx$/i.test(f.name)) A.files.push({ id, name: f.name, kind: "text", text: String(await BTI.importer.textFromDOCX(await f.arrayBuffer())).slice(0, 15000) });
        else if (TEXT_EXT.test(f.name) || /^text\//.test(f.type)) A.files.push({ id, name: f.name, kind: "text", text: (await f.text()).slice(0, 15000) });
        else errs.push("“" + f.name + "”: unsupported type. Use pictures, PDF, XLSX/XLS, DOCX, CSV, TXT or JSON.");
      } catch (e) { errs.push(String(e.message || e)); }
    }
    return errs;
  };
  /* what the provider receives for the attachments */
  BTI.ai.attachPayload = function () {
    const text = A.files.filter(f => f.kind === "text").map(f => "\n\n----- Attached file: " + f.name + " -----\n" + f.text).join("");
    return { images: A.files.filter(f => f.kind === "image").map(f => f.dataUrl), files: A.files.filter(f => f.kind === "pdf").map(f => ({ mime: f.mime, data: f.data, name: f.name })), text };
  };
  BTI.ai.attachments = () => A.files.slice();
  BTI.ai.attachRemove = id => { A.files = A.files.filter(f => f.id !== id); };
  BTI.ai.attachClear = () => { A.files = []; };
  const M = { img: null, name: "", w: 0, h: 0, dets: BTI.store.get(KEY, { dets: [], image: "" }).dets || [], busy: false, err: "", sel: -1, adding: false };
  const mstate = () => BTI.store.get(KEY, { dets: [], image: "" });

  /* ============================ AI INTERPRETATION ============================ */
  BTI.runAIInterp = async function (last) {
    const ctx = BTI.ai.caseContext(last.full, { deidentify: !!BTI.settings.ai.deidentify, delta: last.delta, manualMorph: last.morph ? Object.keys(last.morph).filter(k => last.morph[k].status === "present").map(k => BTI.MORPH_BY_ID[k] && BTI.MORPH_BY_ID[k].label).filter(Boolean).join(", ") : "", imageNotes: BTI.images.list.map(i => i.caption).filter(Boolean) });
    const att = BTI.ai.attachPayload();
    const text = await BTI.ai.chat([{ role: "user", content: ctx + att.text + (A.files.length ? "\n\n(The attached pictures/files are part of this case — use what is visible in them as additional context, and say what you could and could not read.)" : "") + "\n\nPlease interpret this case using the seven required headings." }], { task: "interpret", images: BTI.images.list.map(i => i.dataUrl || i.url).filter(Boolean).concat(att.images), files: att.files, forceImages: att.images.length > 0, maxImages: 8 });
    const concepts = BTI.ai.parseConcepts(text) || [];
    last.ai = { check: BTI.ai.checkAnswer(text, ctx), text: text.replace(/\n\s*\**CONCEPTS:?\**.*$/i, "").trim(), concepts, at: new Date().toISOString(), provider: BTI.settings.ai.provider, model: BTI.settings.ai.model || (BTI.ai.PROVIDERS[BTI.settings.ai.provider] || {}).model || "" };
    if (last.record) BTI.db.update(last.record.id, { ai: last.ai });
    BTI.audit("ai.interpret", `${last.data.patient_id || "no id"} via ${last.ai.provider}`);
    return last.ai;
  };

  const FILE_SYSTEM = [
    "You are the file-reading layer of Blood Test Insight, an educational haematology tool used by laboratory staff and students.",
    "The user attached pictures, PDFs or data files from their own laboratory work (for example a printed blood-count report, a spreadsheet of results, or a photo of a stained blood-film field). Reading and describing them is the intended task.",
    "For a lab report or table: list each test with value, unit and reference range exactly as printed, say which values are flagged, and mention anything illegible. Do not invent values.",
    "For a blood-film picture: describe only what is visible (cell sizes, colours, shapes, obvious artefacts, image quality). Offer morphology terms as observations to be confirmed by a trained morphologist, not as a report or diagnosis.",
    "End with: 'What I could not determine' and 'Suggested next step'. Be concise."
  ].join("\n");
  function attachCard() {
    const P = BTI.ai.PROVIDERS[BTI.settings.ai.provider] || {}, ready = BTI.ai.isReady();
    return `<div class="card" id="aiAttach"><div class="card-head"><h3 class="card-title">Attach pictures or files</h3><span class="mini">Claude · ChatGPT · Gemini · local vision models</span></div>
      <p class="mini">Add photos of reports or blood-film fields, PDFs, spreadsheets (XLSX/XLS/CSV), Word files or text. They are sent to <b>${esc(BTI.settings.ai.provider === "none" ? "your chosen provider" : BTI.settings.ai.provider)}</b> together with your question${P.pdf ? "" : ". <b>This provider cannot read PDFs directly</b> — use a picture instead"}. Names printed inside pictures or PDFs are not removed by the de-identify switch.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><label class="btn">Choose files<input type="file" id="aiFiles" multiple accept="image/*,.pdf,.xlsx,.xls,.docx,.csv,.tsv,.txt,.json,.xml,.hl7" hidden></label>${A.files.length ? `<button class="btn ghost" id="aiFilesClear">Remove all</button>` : ""}<span class="mini">Up to 8 · pictures are resized to 1600 px · PDFs up to 15 MB</span></div>
      ${A.ferr ? `<div class="alert warn" style="margin-top:8px"><b>Problem</b>${esc(A.ferr)}</div>` : ""}
      ${A.files.length ? `<div class="att-grid">${A.files.map(f => `<div class="att">${f.kind === "image" ? `<img src="${f.dataUrl}" alt="${esc(f.name)}">` : `<div class="att-ico">${f.kind === "pdf" ? "PDF" : "TXT"}</div>`}<div class="mini">${esc(f.name)}</div><button class="btn sm ghost" data-attrm="${f.id}">Remove</button></div>`).join("")}</div>` : ""}
      <div class="field" style="margin-top:10px"><label>Your question about the attachments <small>(optional)</small></label><textarea id="aiQ" rows="2" placeholder="e.g. Read the values on this report and tell me which are outside the interval">${esc(A.q)}</textarea></div>
      <div class="row" style="gap:8px"><button class="btn primary" id="aiAsk" ${A.fbusy || !A.files.length || !ready ? "disabled" : ""}>Ask AI about the attachments</button><span class="mini">${ready ? "Works without running an analysis first." : "Choose a provider in Settings → AI first."} Attached files are also included when you press “Run AI interpretation”.</span></div>
      ${A.fbusy ? `<div class="msg assistant thinking" style="margin-top:10px">Reading</div>` : ""}
      ${A.out ? `<div class="ai-out" style="margin-top:10px"><div class="mini">${esc(A.out.provider)} · ${new Date(A.out.at).toLocaleString("en-GB")} · <b>AI-generated, not validated</b></div>${BTI.ai.looksLikeRefusal(A.out.text) ? `<div class="alert warn"><b>The model declined</b>Models sometimes refuse laboratory pictures or documents. Try: a plainer request (“transcribe the table on this laboratory report”), a sharper/cropped picture, or another provider (Claude, ChatGPT, Gemini). Models cannot supply pictures of their own — use the Reference gallery for real images.</div>` : ""}<div class="md">${U().md(A.out.text)}</div><div class="row"><button class="btn sm" id="aiAskCopy">Copy</button></div></div>` : ""}</div>`;
  }
  function wireAttach(el) {
    const f = $("#aiFiles", el); if (!f) return;
    f.onchange = async () => { A.q = ($("#aiQ", el) || {}).value || A.q; const errs = await BTI.ai.attach(f.files); A.ferr = errs.join(" "); interpPage(el); };
    const clr = $("#aiFilesClear", el); if (clr) clr.onclick = () => { A.files = []; A.out = null; interpPage(el); };
    el.querySelectorAll("[data-attrm]").forEach(b => b.onclick = () => { A.q = ($("#aiQ", el) || {}).value || ""; A.files = A.files.filter(x => x.id !== b.dataset.attrm); interpPage(el); });
    const q = $("#aiQ", el); if (q) q.oninput = () => { A.q = q.value; };
    const ask = $("#aiAsk", el); if (ask) ask.onclick = async () => {
      A.fbusy = true; A.ferr = ""; interpPage(el);
      try {
        const att = BTI.ai.attachPayload(), q = (A.q || "").trim() || "Describe and interpret what is in the attached file(s).";
        const text = await BTI.ai.chat([{ role: "user", content: q + att.text }], { task: "files", system: FILE_SYSTEM + (BTI.settings.ai.extraSystem ? "\n" + BTI.settings.ai.extraSystem : ""), images: att.images, files: att.files, forceImages: true, maxImages: 8 });
        A.out = { text, at: new Date().toISOString(), provider: BTI.settings.ai.provider };
        BTI.audit("ai.files", `${A.files.length} attachment(s) via ${BTI.settings.ai.provider}`);
      } catch (e) { A.ferr = String(e.message || e); A.out = null; }
      A.fbusy = false; interpPage(el);
    };
    const cp = $("#aiAskCopy", el); if (cp) cp.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(A.out.text); U().toast("Copied."); };
  }
  function interpPage(el) {
    const last = BTI.current && BTI.current();
    const ready = BTI.ai.isReady();
    el.innerHTML = `<div class="card"><div class="card-head"><h2 class="card-title">AI interpretation</h2><span class="pill ${ready ? "ok" : "mute"}">${ready ? "Provider ready: " + esc(BTI.settings.ai.provider) : "Provider not configured"}</span></div>
      <p class="mini">A separate engine from the formula and rule engines. It receives their outputs as context, may discuss differential <i>considerations</i>, and always answers in seven sections. It does not calculate indices and it is not a diagnosis. Its output is shown with its own provenance and is never merged into the rule results.</p>
      ${!last ? `<div class="alert info"><b>No analysis yet</b>Enter results in “Patient &amp; results” and press Analyse first.</div>` : `
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" id="aiRun" ${A.busy ? "disabled" : ""}>${last.ai ? "Re-run" : "Run"} AI interpretation</button><button class="btn" id="aiCtx">View exactly what is sent</button>${last.ai ? `<button class="btn" id="aiCopy">Copy</button>` : ""}<button class="btn ghost" data-go="settings">AI settings</button></div>
      ${!ready ? `<div class="alert warn" style="margin-top:10px"><b>${BTI.integrations.on("ai") ? "Choose a provider" : "AI interpretation is switched off"}</b>${BTI.integrations.on("ai") ? "Add a provider and key (or your middleware URL) in Settings → AI. The rules, formulas and morphology work without it." : esc(BTI.integrations.why("ai"))}</div>` : ""}
      ${A.err ? `<div class="alert crit" style="margin-top:10px"><b>AI request failed</b>${esc(A.err)}</div>` : ""}
      <div id="aiCtxBox" class="card sub" hidden><pre class="pre" style="white-space:pre-wrap;max-height:280px;overflow:auto"></pre></div>
      ${A.busy ? `<div class="msg assistant thinking" style="margin-top:10px">Thinking</div>` : ""}
      ${last.ai ? `<div class="ai-out" style="margin-top:12px"><div class="mini">Generated by <b>${esc(last.ai.provider)}${last.ai.model ? " / " + esc(last.ai.model) : ""}</b> on ${new Date(last.ai.at).toLocaleString("en-GB")} · <b>AI-generated, not clinically validated</b>${last.ai.concepts.length ? " · concepts named: " + last.ai.concepts.map(esc).join(", ") : ""}</div>${U().md(last.ai.text)}${BTI.ai.checkHTML(last.ai.check)}</div>` : ""}`}</div>${attachCard()}`;
    wireAttach(el);
    if (!last) return;
    $("#aiRun", el).onclick = async () => { A.busy = true; A.err = ""; interpPage(el); try { await BTI.runAIInterp(last); } catch (e) { A.err = String(e.message || e); } A.busy = false; interpPage(el); };
    $("#aiCtx", el).onclick = () => { const b = $("#aiCtxBox", el); b.hidden = !b.hidden; $("pre", b).textContent = BTI.ai.systemPrompt() + "\n\n----- case context -----\n" + BTI.ai.caseContext(last.full, { deidentify: !!BTI.settings.ai.deidentify, delta: last.delta }); };
    const c = $("#aiCopy", el); if (c) c.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(last.ai.text); U().toast("Copied."); };
  }
  BTI.registerPage("aiinterp", "AI interpretation", interpPage, { gate: "ai" });

  /* ============================ AI MORPHOLOGY ============================ */
  const PROMPT = () => [
    "You are the AI-morphology layer of Blood Test Insight (educational). Examine the attached peripheral blood film image.",
    "Return ONLY JSON: {\"quality\":\"good|fair|poor\",\"qualityNotes\":\"...\",\"detections\":[{\"finding_id\":\"<id>\",\"cell\":\"RBC|WBC|platelet\",\"label\":\"short description\",\"confidence\":0-1,\"bbox\":[x,y,w,h]}]}",
    "bbox values are fractions (0-1) of image width/height with origin at top-left. Only report cells you can actually see; if the image is not a blood film or is unusable, return an empty list and say why in qualityNotes.",
    "finding_id must be one of: " + BTI.MORPH.map(m => m.id).join(", ") + ".",
    "Confidence is your own uncertainty, not a validated probability. Do not give diagnoses."
  ].join("\n");
  function parseDets(text) {
    const m = /\{[\s\S]*\}/.exec(text || ""); if (!m) throw new Error("The model did not return JSON. Try again or use a different provider.");
    const j = JSON.parse(m[0]);
    const dets = (j.detections || []).filter(d => d && BTI.MORPH_BY_ID[d.finding_id] && Array.isArray(d.bbox) && d.bbox.length === 4).map(d => ({ id: BTI.db.uid("d"), finding: d.finding_id, cell: d.cell || "", label: d.label || BTI.MORPH_BY_ID[d.finding_id].label, conf: Math.max(0, Math.min(1, +d.confidence || 0)), bbox: d.bbox.map(x => Math.max(0, Math.min(1, +x || 0))), status: "pending", source: "ai" }));
    return { dets, quality: j.quality || "", notes: j.qualityNotes || "" };
  }
  /* ---- trained image model (your own backend, see ml-training/) ---- */
  const TM = { card: null, err: "", busy: false };
  const tmCfg = () => BTI.store.get("trainedModel", { url: "" });
  function tmHeaders() { const t = BTI.secrets.get("tm-token"); return t ? { authorization: "Bearer " + t } : {}; }
  async function tmHealth() { const u = tmCfg().url.replace(/\/+$/, ""); if (!u) throw new Error("Enter the model server URL."); BTI.net.guard(u, "the image-model server"); const r = await fetch(u + "/health", { headers: tmHeaders() }); if (!r.ok) throw new Error("Server answered " + r.status + (r.status === 401 ? " — check the token." : "")); return r.json(); }
  function cropBlob(bbox) {
    const W = M.img.naturalWidth, H = M.img.naturalHeight, pad = 0.15, x = Math.max(0, bbox[0] - bbox[2] * pad), y = Math.max(0, bbox[1] - bbox[3] * pad), w = Math.min(1 - x, bbox[2] * (1 + 2 * pad)), h = Math.min(1 - y, bbox[3] * (1 + 2 * pad));
    const c = document.createElement("canvas"); c.width = Math.max(8, Math.round(w * W)); c.height = Math.max(8, Math.round(h * H)); c.getContext("2d").drawImage(M.img, x * W, y * H, w * W, h * H, 0, 0, c.width, c.height);
    return new Promise(res => c.toBlob(res, "image/png"));
  }
  async function tmClassify(blob) { const u = tmCfg().url.replace(/\/+$/, ""), fd = new FormData(); BTI.net.guard(u, "the image-model server"); fd.append("image", blob, "cell.png"); const r = await fetch(u + "/classify", { method: "POST", headers: tmHeaders(), body: fd }); if (!r.ok) throw new Error("Classification failed: " + r.status); return r.json(); }
  function tmCardHTML() {
    const c = TM.card, cfg = tmCfg(), tmx = c && c.test_metrics || {};
    const done = M.dets.filter(d => d.trained);
    return `<div class="card" id="amTrained"><div class="card-head"><h3 class="card-title">Trained image model</h3><span class="pill ${c ? "ok" : "mute"}">${c ? esc(c.name) + " v" + esc(c.version) : "not connected"}</span></div>
      <p class="mini">Connect a model you trained and validated yourself (see <code>ml-training/</code>). It classifies <b>cropped single cells</b> (your boxes) and its answers stay in their own column — never merged with the AI-vision or manual findings, never accepted automatically.</p>
      <div class="grid g3"><div class="field"><label>Server URL</label><input id="tmUrl" placeholder="http://localhost:8000" value="${esc(cfg.url)}"></div><div class="field"><label>Access token</label><input id="tmTok" type="password" placeholder="(if the server needs one)" value="${BTI.secrets.get("tm-token") ? "••••••••" : ""}"></div><div class="field"><label>&nbsp;</label><button class="btn" id="tmCheck">Check model</button></div></div>
      ${TM.err ? `<div class="alert warn"><b>Model server</b>${esc(TM.err)}</div>` : ""}
      ${c ? `<div class="alert info"><b>${esc(c.status || "status not stated")}</b>${esc(c.intended_use || "")}<br><span class="mini">Classes: ${esc((c.classes || []).join(", "))}${tmx.n ? ` · test n=${tmx.n}, accuracy ${(tmx.accuracy * 100).toFixed(1)}%${tmx.accuracy_ci95 ? " (95% CI " + (tmx.accuracy_ci95[0] * 100).toFixed(1) + "–" + (tmx.accuracy_ci95[1] * 100).toFixed(1) + ")" : ""}` : " · no test metrics in the model card"} · abstains below ${c.abstain_below}<br>Data: ${esc((c.datasets || []).map(d => d.name + " (" + d.licence + ")").join("; ") || "not listed")}</span></div>
        <div class="row" style="gap:8px"><button class="btn primary" id="tmRun" ${TM.busy || !M.img || !M.dets.length ? "disabled" : ""}>Classify ${M.dets.filter(d => d.status !== "rejected").length} box(es) with trained model</button><button class="btn ghost" id="tmWhole" ${TM.busy || !M.img ? "disabled" : ""}>Classify whole picture (only if it is a single-cell crop)</button></div>` : ""}
      ${TM.busy ? `<p class="mini">Classifying…</p>` : ""}
      ${done.length ? `<div class="table-wrap"><table><thead><tr><th>#</th><th>AI-vision label</th><th>Trained model</th><th>Confidence</th><th>Review</th></tr></thead><tbody>${done.map(d => `<tr><td>${M.dets.indexOf(d) + 1}</td><td>${esc(d.label)}</td><td><b>${esc(d.trained.label)}</b>${d.trained.result === "uncertain" ? " (uncertain)" : ""}</td><td>${(d.trained.confidence * 100).toFixed(0)}%</td><td class="mini">${d.trained.review_required ? "needs review — " + esc((d.trained.review_reasons || []).join("; ")) : "—"}</td></tr>`).join("")}</tbody></table></div><p class="mini">Version ${esc(done[0].trained.model_version)} · ${esc(done[0].trained.status)}</p>` : ""}</div>`;
  }
  function tmWire(el) {
    const u = $("#tmUrl", el); if (!u) return;
    u.onchange = () => BTI.store.set("trainedModel", { url: u.value.trim() });
    $("#tmTok", el).onchange = e => { if (e.target.value && !/^•+$/.test(e.target.value)) BTI.secrets.set("tm-token", e.target.value); };
    $("#tmCheck", el).onclick = async () => { BTI.store.set("trainedModel", { url: u.value.trim() }); const t = $("#tmTok", el).value; if (t && !/^•+$/.test(t)) BTI.secrets.set("tm-token", t); TM.err = ""; try { TM.card = await tmHealth(); BTI.audit("trainedModel.connect", TM.card.name + " v" + TM.card.version); { const h = BTI.store.get("imageModels", []); if (!h.some(m => m.name === TM.card.name && m.version === TM.card.version && Date.now() - m.at < 3600e3)) { h.push({ name: TM.card.name, version: TM.card.version, status: TM.card.status || "not stated", at: Date.now() }); BTI.store.set("imageModels", h.slice(-20)); } } } catch (e) { TM.card = null; TM.err = String(e.message || e) + " (is the server running, and does ALLOW_ORIGIN include this page?)"; } morphPage(el); draw(el); };
    const run = $("#tmRun", el); if (run) run.onclick = async () => { TM.busy = true; TM.err = ""; morphPage(el); draw(el); try { for (const d of M.dets) { if (d.status === "rejected") continue; d.trained = Object.assign(await tmClassify(await cropBlob(d.bbox)), { at: new Date().toISOString() }); } persist(); BTI.audit("trainedModel.classify", M.dets.length + " boxes"); } catch (e) { TM.err = String(e.message || e); } TM.busy = false; morphPage(el); draw(el); };
    const wh = $("#tmWhole", el); if (wh) wh.onclick = async () => { TM.busy = true; TM.err = ""; morphPage(el); draw(el); try { const c = document.createElement("canvas"); c.width = M.img.naturalWidth; c.height = M.img.naturalHeight; c.getContext("2d").drawImage(M.img, 0, 0); const b = await new Promise(r => c.toBlob(r, "image/png")); const res = await tmClassify(b); M.dets.push({ id: BTI.db.uid("d"), finding: (BTI.MORPH[0] || {}).id, cell: "", label: "whole picture", conf: 0, bbox: [0, 0, 1, 1], status: "pending", source: "trained", trained: Object.assign(res, { at: new Date().toISOString() }) }); persist(); } catch (e) { TM.err = String(e.message || e); } TM.busy = false; morphPage(el); draw(el); };
  }
  /* record who decided, when, and what the AI originally said — kept as a CANDIDATE annotation, never as a verified label */
  function stamp(d) { if (!d.orig) d.orig = { finding: d.finding, label: d.label }; if (M.rev == null) M.rev = (prompt("Reviewer name or initials (stored with each decision):") || "").trim(); d.reviewer = M.rev || null; d.reviewedAt = new Date().toISOString(); }
  function qualityCard() { if (!M.img || !BTI.imageQuality) return ""; try { if (M._qImg !== M.img) { M._q = BTI.imageQuality(M.img, "field"); M._qImg = M.img; } return `<div class="card"><div class="card-head"><h3 class="card-title">Image quality check</h3><span class="mini">objective measures, separate from the AI's own opinion</span></div>${BTI.imageQualityHTML(M._q)}</div>`; } catch (e) { return ""; } }
  function persist() { const s = mstate(); s.dets = M.dets; s.quality = M.quality; s.notes = M.notes; s.imageName = M.name; s.updated = new Date().toISOString(); BTI.store.set(KEY, s); }
  /* concepts for the comparison matrix — verified and unverified kept apart */
  BTI.getAIMorphConcepts = function () {
    const out = { verified: new Set(), unverified: new Set() };
    (mstate().dets || []).forEach(d => { const m = BTI.MORPH_BY_ID[d.finding]; if (!m || !m.concept || d.status === "rejected") return; (d.status === "accepted" || d.status === "corrected" || d.source === "human" ? out.verified : out.unverified).add(m.concept); });
    return out;
  };
  BTI.getAIMorphRecord = () => mstate();
  function readFile(f) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => res({ img, dataUrl: r.result }); img.onerror = () => rej(new Error("Could not read that image (use JPG, PNG or WebP).")); img.src = r.result; }; r.onerror = () => rej(new Error("Could not read file.")); r.readAsDataURL(f); });
  }
  function shrink(img, max) { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85); }
  const COL = { pending: "#f59e0b", accepted: "#16a34a", corrected: "#2563eb", rejected: "#9ca3af" };
  function draw(el) {
    const cv = $("#amCv", el); if (!cv || !M.img) return; const ctx = cv.getContext("2d"), W = cv.width = Math.min(900, M.img.naturalWidth), H = cv.height = Math.round(W * M.img.naturalHeight / M.img.naturalWidth);
    ctx.drawImage(M.img, 0, 0, W, H); ctx.lineWidth = 2; ctx.font = "12px sans-serif";
    M.dets.forEach((d, i) => { if (d.status === "rejected" && M.sel !== i) return; const [x, y, w, h] = d.bbox; ctx.strokeStyle = COL[d.status]; ctx.lineWidth = M.sel === i ? 4 : 2; ctx.strokeRect(x * W, y * H, w * W, h * H); ctx.fillStyle = COL[d.status]; const t = (i + 1) + ""; ctx.fillRect(x * W, Math.max(0, y * H - 15), 8 + t.length * 8, 15); ctx.fillStyle = "#fff"; ctx.fillText(t, x * W + 4, Math.max(11, y * H - 3)); });
  }
  function morphPage(el) {
    const ready = BTI.ai.isReady(), prov = BTI.ai.PROVIDERS[BTI.settings.ai.provider] || {};
    const st = mstate(), man = (BTI.getMorphRecord && BTI.getMorphRecord()) || {};
    const opts = BTI.MORPH.map(m => `<option value="${m.id}">${esc(m.group)} — ${esc(m.label)}</option>`).join("");
    el.innerHTML = `<div class="card"><div class="card-head"><h2 class="card-title">AI morphology</h2><span class="pill ${ready && prov.vision ? "ok" : "mute"}">${ready ? (prov.vision ? "Vision-capable provider ready" : "Provider has no vision") : "No provider configured"}</span></div>
      <div class="alert warn"><b>Experimental · not validated</b>This page asks a general-purpose vision model to suggest cells in an image. It is <b>not</b> a trained, validated haematology classifier — boxes can be wrong or missing and confidences are the model's own estimate, not calibrated probabilities. A separate computer-vision model, expert-labelled data, image-quality controls and validation (sensitivity/specificity against expert labels) are required before any performance claim. Nothing here changes the manual morphology record.</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><input type="file" id="amFile" accept="image/*" aria-label="Upload blood film image"><button class="btn primary" id="amRun" ${M.img && ready && !M.busy ? "" : "disabled"}>${M.busy ? "Analysing…" : "Analyse image"}</button><button class="btn" id="amAdd" ${M.img ? "" : "disabled"}>${M.adding ? "Click and drag on the image…" : "Add a cell manually"}</button><button class="btn ghost" id="amClear">Clear all</button></div>
      ${!BTI.integrations.on("aiMorph") ? "" : ""}${M.err ? `<div class="alert crit" style="margin-top:8px"><b>Problem</b>${esc(M.err)}</div>` : ""}
      ${st.quality ? `<div class="mini" style="margin-top:8px">Image quality as judged by the model: <b>${esc(st.quality)}</b>${st.notes ? " — " + esc(st.notes) : ""}</div>` : ""}</div>
      ${M.img ? `<div class="card"><div class="am-wrap"><canvas id="amCv" style="max-width:100%;cursor:${M.adding ? "crosshair" : "default"}" aria-label="Annotated blood film"></canvas></div><div class="mini">Boxes: <span style="color:${COL.pending}">■</span> awaiting human verification · <span style="color:${COL.accepted}">■</span> accepted · <span style="color:${COL.corrected}">■</span> corrected/added · <span style="color:${COL.rejected}">■</span> rejected. Coordinates are stored as fractions of the image.</div></div>` : `<div class="card empty"><p>Upload a peripheral blood film image to begin.</p></div>`}
      ${M.dets.length ? `<div class="card"><div class="card-head"><h3 class="card-title">Detections (${M.dets.length})</h3><span class="mini">${M.dets.filter(d => d.status === "pending").length} awaiting verification</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>Cell</th><th>Finding</th><th>Confidence (model's own)</th><th>Coordinates</th><th>Verification</th><th></th></tr></thead><tbody>${M.dets.map((d, i) => `<tr data-i="${i}" ${M.sel === i ? 'class="sel"' : ""}><td>${i + 1}</td><td>${esc(d.cell)}</td><td>${esc((BTI.MORPH_BY_ID[d.finding] || {}).label || d.finding)}</td><td>${d.source === "human" ? "—" : Math.round(d.conf * 100) + "%"}</td><td class="mini">x ${d.bbox[0].toFixed(2)}, y ${d.bbox[1].toFixed(2)}, w ${d.bbox[2].toFixed(2)}, h ${d.bbox[3].toFixed(2)}</td><td><span class="tag ${d.status === "accepted" || d.status === "corrected" ? "s-ok" : d.status === "rejected" ? "s-na" : "s-mild"}">${d.source === "human" ? "Added by human" : d.status === "pending" ? "Awaiting review" : d.status[0].toUpperCase() + d.status.slice(1)}</span></td><td style="white-space:nowrap"><button class="btn sm" data-a="acc">Accept</button> <button class="btn sm" data-a="rej">Reject</button> <select data-a="re" aria-label="Reclassify detection ${i + 1}"><option value="">Reclassify…</option>${opts}</select></td></tr>`).join("")}</tbody></table></div>
        <div class="row" style="gap:8px;margin-top:8px"><button class="btn" id="amAcceptAll">Accept all pending</button><button class="btn" id="amExport">Export corrected assessment (JSON)</button></div></div>` : ""}
      ${qualityCard()}
      ${tmCardHTML()}
      ${disagree(man)}`;
    tmWire(el);
    $("#amFile", el).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const r = await readFile(f); M.img = r.img; M.dataUrl = shrink(r.img, 1400); M.name = f.name; M.err = ""; M.dets = []; M.sel = -1; persist(); } catch (x) { M.err = x.message; } morphPage(el); draw(el); };
    $("#amRun", el).onclick = async () => {
      if (!BTI.integrations.on("aiMorph")) { M.err = BTI.integrations.why("aiMorph"); return morphPage(el); }
      M.busy = true; M.err = ""; morphPage(el); draw(el);
      try { const t = await BTI.ai.chat([{ role: "user", content: PROMPT() }], { task: "morphology", system: "You are a careful haematology image-analysis assistant. Reply with JSON only.", images: [M.dataUrl], forceImages: true, maxImages: 1 }); const r = parseDets(t); M.dets = r.dets; M.quality = r.quality; M.notes = r.notes; persist(); BTI.audit("aimorph.run", `${M.name}: ${M.dets.length} suggested`); if (!r.dets.length) M.err = "No cells were suggested" + (r.notes ? ": " + r.notes : "."); } catch (x) { M.err = String(x.message || x); }
      M.busy = false; morphPage(el); draw(el);
    };
    $("#amClear", el).onclick = () => { if (!confirm("Remove the image and all AI detections from this browser?")) return; M.img = null; M.dets = []; M.sel = -1; BTI.store.del(KEY); BTI.audit("aimorph.clear", ""); morphPage(el); };
    $("#amAdd", el).onclick = () => { M.adding = !M.adding; morphPage(el); draw(el); };
    const cv = $("#amCv", el);
    if (cv) {
      draw(el); let st0 = null;
      const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      cv.onpointerdown = e => { if (M.adding) { st0 = pos(e); cv.setPointerCapture(e.pointerId); } else { const [px, py] = pos(e); const i = M.dets.findIndex(d => px >= d.bbox[0] && px <= d.bbox[0] + d.bbox[2] && py >= d.bbox[1] && py <= d.bbox[1] + d.bbox[3]); M.sel = i; morphPage(el); draw(el); } };
      cv.onpointerup = e => { if (!M.adding || !st0) return; const p = pos(e), x = Math.min(st0[0], p[0]), y = Math.min(st0[1], p[1]), w = Math.abs(p[0] - st0[0]), h = Math.abs(p[1] - st0[1]); st0 = null; if (w < .01 || h < .01) return;
        const id = prompt("Finding id for this cell (e.g. " + BTI.MORPH.slice(0, 6).map(m => m.id).join(", ") + ")", "target"); if (!id || !BTI.MORPH_BY_ID[id]) { U().toast("Unknown finding id — use one from the Manual morphology list.", true); return; }
        M.dets.push({ id: BTI.db.uid("d"), finding: id, cell: "", label: BTI.MORPH_BY_ID[id].label, conf: 0, bbox: [x, y, w, h], status: "corrected", source: "human" }); M.adding = false; persist(); BTI.audit("aimorph.add", id); morphPage(el); draw(el); };
    }
    el.querySelectorAll("tbody tr[data-i]").forEach(tr => {
      const i = +tr.dataset.i;
      tr.querySelectorAll("button[data-a]").forEach(b => b.onclick = e => { e.stopPropagation(); stamp(M.dets[i]); M.dets[i].status = b.dataset.a === "acc" ? "accepted" : "rejected"; persist(); BTI.audit("aimorph.verify", M.dets[i].finding + " " + M.dets[i].status); morphPage(el); draw(el); });
      tr.querySelector("select").onchange = e => { if (!e.target.value) return; stamp(M.dets[i]); M.dets[i].finding = e.target.value; M.dets[i].label = BTI.MORPH_BY_ID[e.target.value].label; M.dets[i].status = "corrected"; persist(); BTI.audit("aimorph.reclassify", e.target.value); morphPage(el); draw(el); };
      tr.onclick = ev => { if (ev.target.closest("button,select")) return; M.sel = i; morphPage(el); draw(el); };
    });
    const aa = $("#amAcceptAll", el); if (aa) aa.onclick = () => { M.dets.forEach(d => { if (d.status === "pending") d.status = "accepted"; }); persist(); BTI.audit("aimorph.acceptAll", ""); morphPage(el); draw(el); };
    const ex = $("#amExport", el); if (ex) ex.onclick = () => U().download("ai-morphology-assessment.json", JSON.stringify({ app: "Blood Test Insight", image: M.name, quality: M.quality, notes: M.notes, note: "AI suggestions verified by a human; not a validated classifier.", detections: M.dets, exported: new Date().toISOString() }, null, 2));
  }
  /* manual vs AI disagreement analyser (human adjudicates; nothing is overwritten) */
  function disagree(man) {
    const dets = mstate().dets || []; if (!dets.length && !Object.keys(man).length) return "";
    const ids = new Set(); dets.forEach(d => d.status !== "rejected" && ids.add(d.finding)); Object.keys(man).forEach(k => man[k].status && ids.add(k));
    const rows = Array.from(ids).filter(id => BTI.MORPH_BY_ID[id]).map(id => {
      const m = man[id] && man[id].status, ai = dets.filter(d => d.finding === id && d.status !== "rejected"), ver = ai.some(d => d.status === "accepted" || d.status === "corrected" || d.source === "human");
      const aiTxt = ai.length ? `${ai.length} detection(s)${ver ? " (verified)" : " (unverified)"}` : "not detected";
      const agree = (m === "present") === (ai.length > 0) && (m != null || ai.length === 0);
      const verdict = m == null ? "AI only — no manual observation" : agree ? "Agree" : "Disagree — needs adjudication";
      return `<tr><td>${esc(BTI.MORPH_BY_ID[id].label)}</td><td>${m ? esc(m) : "<span class='mini'>not recorded</span>"}</td><td>${aiTxt}</td><td><span class="tag ${agree ? "s-ok" : m == null ? "s-mild" : "s-crit"}">${verdict}</span></td></tr>`;
    }).join("");
    return rows ? `<div class="card"><h3 class="card-title">Manual versus AI</h3><p class="mini">Shown side by side for expert adjudication. Neither record is changed by this table.</p><div class="table-wrap"><table class="tbl"><thead><tr><th>Finding</th><th>Manual record</th><th>AI morphology</th><th>Comparison</th></tr></thead><tbody>${rows}</tbody></table></div></div>` : "";
  }
  BTI.registerPage("aimorph", "AI morphology", el => { try { const s = mstate(); if (!M.img && s.imageName && !M._shown) { M._shown = true; } morphPage(el); draw(el); } catch (e) { el.innerHTML = `<div class="card empty"><p>${esc(e.message)}</p></div>`; } }, { gate: "aiMorph" });
})(typeof window !== "undefined" ? window : globalThis);
