/* Trained models page: shows the model cards of the models trained for this project and, when the app is opened from a web address,
   runs them inside the browser with onnxruntime-web (no server; the image never leaves the device).
   Research only. Every answer is a candidate label for a trained morphologist to check, never a diagnosis. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pct = x => (x * 100).toFixed(1) + "%";

  /* ---------- pure helpers (unit-tested in Node) ---------- */
  BTI.modelPreprocess = function (rgba, w, h, mean, std) {
    const n = w * h, out = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
    return out;
  };
  BTI.modelSoftmax = function (logits) {
    let m = -Infinity; for (const v of logits) if (v > m) m = v;
    const e = Array.from(logits, v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s);
  };
  BTI.modelDecision = function (probs, classes, threshold) {
    const idx = probs.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
    return { top: idx.slice(0, 3).map(([p, i]) => ({ label: classes[i], p })), refer: idx[0][0] < threshold };
  };

  /* ---------- runtime (browser only) ---------- */
  const RT = { ort: null, sessions: {}, busy: {}, res: {}, err: {}, occ: {}, img: {}, sec: {}, grp: "", ver: "" };
  const canRun = () => typeof location !== "undefined" && /^https?:$/.test(location.protocol);
  function loadOrt() {
    if (RT.ort) return Promise.resolve(RT.ort);
    return new Promise((ok, no) => {
      const s = document.createElement("script"); s.src = "assets/vendor/ort/ort.wasm.min.js";
      s.onload = () => { try { root.ort.env.wasm.wasmPaths = new URL("assets/vendor/ort/", document.baseURI).href; root.ort.env.wasm.numThreads = 1; RT.ort = root.ort; ok(RT.ort); } catch (e) { no(e); } };
      s.onerror = () => no(new Error("Could not load the model runtime (assets/vendor/ort). Open the app from its web address, not from a saved file."));
      document.head.appendChild(s);
    });
  }
  async function session(m) {
    if (RT.sessions[m.id]) return RT.sessions[m.id];
    const ort = await loadOrt(), r = await fetch(m.dir + "/model.onnx");
    if (!r.ok) throw new Error("Model file not found: " + m.dir + "/model.onnx (HTTP " + r.status + ")");
    const buf = await r.arrayBuffer();
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)), b => b.toString(16).padStart(2, "0")).join("");
    if (sha !== m.onnx_sha256) throw new Error("The model file does not match its model card (checksum differs). Not used.");
    return (RT.sessions[m.id] = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ["wasm"] }));
  }
  function imgPixels(file, size) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, size, size); URL.revokeObjectURL(url); const d = x.getImageData(0, 0, size, size).data; d.nw = im.naturalWidth; d.nh = im.naturalHeight; ok(d); };
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error("That file is not an image the browser can open.")); }; im.src = url;
    });
  }
  /* run one already-resized RGBA image (m.input_size square) through a model. Shared by this page and the blood-film pipeline. */
  async function runPixels(m, px, nat) {
    const s = await session(m), t = BTI.modelPreprocess(px, m.input_size, m.input_size, m.mean, m.std);
    const out = await s.run({ [s.inputNames[0]]: new root.ort.Tensor("float32", t, [1, 3, m.input_size, m.input_size]) });
    const probs = BTI.modelSoftmax(out[s.outputNames[0]].data), d = BTI.modelDecision(probs, m.classes, m.threshold);
    const st = BTI.uncertainty.imageStats(px, m.input_size, m.input_size); if (nat) { st.width = nat.w; st.height = nat.h; }
    d.assess = BTI.uncertainty.assess(probs, m.threshold, BTI.uncertainty.inputChecks(st, { minContrast: 8, minFocus: 1 })); d.probs = probs; d.tensor = t;
    try { BTI.monitor && BTI.monitor.log(m.id, d.top[0].p, d.refer); BTI.audit && BTI.audit("model.classify", { model: m.name + " v" + m.version, refer: d.refer }); } catch (e) { /* best effort */ }
    return d;
  }
  BTI.modelRunPixels = runPixels; BTI.modelCanRun = canRun;
  async function classify(m, file) { const px = await imgPixels(file, m.input_size); return runPixels(m, px, { w: px.nw, h: px.nh }); }
  async function occlude(m) {
    const r = RT.res[m.id]; if (!r) return; const s = await session(m), n = m.input_size, idx = m.classes.indexOf(r.top[0].label);
    const predict = async t => BTI.modelSoftmax((await s.run({ [s.inputNames[0]]: new root.ort.Tensor("float32", t, [1, 3, n, n]) }))[s.outputNames[0]].data);
    const map = await BTI.occlusionMap(predict, r.tensor, n, idx, Math.round(n / 5), Math.round(n / 10)); return { map, heat: BTI.occlusionHeat(map, n) };
  }

  /* ---------- page ---------- */
  function perClass(m) { return `<details><summary>Per-class test results (${m.test.per_class.length} classes)</summary><div class="table-wrap"><table><thead><tr><th>Class</th><th>Test cells</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>${m.test.per_class.map(r => `<tr><td>${esc(r.label)}</td><td>${r.support}</td><td>${r.precision.toFixed(2)}</td><td>${r.recall.toFixed(2)}</td><td>${r.f1.toFixed(2)}</td></tr>`).join("")}</tbody></table></div><p class="mini">Classes with few test cells have very uncertain numbers.</p></details>`; }
  function resultHTML(m) {
    if (RT.busy[m.id]) return `<p class="mini">Classifying…</p>`;
    if (RT.err[m.id]) return `<div class="alert warn"><b>Model</b> ${esc(RT.err[m.id])}</div>`;
    const r = RT.res[m.id]; if (!r) return "";
    const a = r.assess, oc = RT.occ[m.id];
    return `<div class="alert ${a.abstain ? "warn" : "info"}"><b>${esc(a.text)}</b><div class="mini">Confidence tier: ${a.tier}. Threshold ${m.threshold} (fixed on validation data). Margin ${pct(a.margin)}, uncertainty (entropy) ${a.entropy.toFixed(2)}. Input checks are simple, unvalidated heuristics.</div></div>
      ${canRun() ? `<p><button class="btn" data-occ="${esc(m.id)}">Show what the answer depends on</button> <span class="mini">Occlusion map: shows what the model used, not that it is right.</span></p>${oc ? `<canvas data-occc="${esc(m.id)}" width="${m.input_size}" height="${m.input_size}" style="width:192px;height:192px;border:1px solid var(--line)"></canvas>` : ""}` : ""}
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Probability</th></tr></thead><tbody>${r.top.map(t => `<tr><td>${esc(t.label)}</td><td>${pct(t.p)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  const SECS = [["summary", "Summary"], ["classes", "Per-class results"], ["limits", "Known limits"], ["data", "Data and file"], ["try", "Try it"]];
  const isRbc = m => /rbc|red/i.test(m.id + " " + (m.area || ""));
  function secBody(m, k) {
    const t = m.test, rng = t.acc_range ? ` (patient-level range ${pct(t.acc_range[0])} to ${pct(t.acc_range[1])})` : " (patient-level range not computed)";
    const f1r = t.f1_range ? ` (range ${t.f1_range[0].toFixed(2)} to ${t.f1_range[1].toFixed(2)})` : "";
    if (k === "summary") return `<div class="alert warn"><b>${esc(m.status)}.</b> ${esc(m.intended_use)}</div>
      <p><b>Test results</b> on ${t.n.toLocaleString()} cells not used for training: accuracy ${pct(t.accuracy)}${rng}; macro-F1 ${t.macro_f1.toFixed(3)}${f1r}.</p>
      <p class="mini"><b>Referral.</b> ${esc(m.referral)}</p>
      <p class="mini"><b>Outside-lab check.</b> ${esc(m.outside)}</p>`;
    if (k === "classes") return `<div class="table-wrap"><table><thead><tr><th>Class</th><th>Test cells</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>${t.per_class.map(r => `<tr><td>${esc(r.label)}</td><td>${r.support}</td><td>${r.precision.toFixed(2)}</td><td>${r.recall.toFixed(2)}</td><td>${r.f1.toFixed(2)}</td></tr>`).join("")}</tbody></table></div><p class="mini">Classes with few test cells have very uncertain numbers.</p>`;
    if (k === "limits") return `<ul>${m.limits.map(l => `<li>${esc(l)}</li>`).join("")}</ul>`;
    if (k === "data") return `<p class="mini">${esc(m.dataset.name)}. Licence ${esc(m.dataset.licence)}. <a href="${esc(m.dataset.source)}" target="_blank" rel="noopener">Source</a>.<br>${esc(m.dataset.attribution)}<br>Input ${m.input_size}×${m.input_size}, ${(m.onnx_bytes / 1e6).toFixed(1)} MB, SHA-256 <code>${esc(m.onnx_sha256.slice(0, 16))}…</code></p>`;
    return `<div class="row" style="gap:8px;align-items:center">${canRun() ? `<label class="btn primary" style="cursor:pointer">Classify one cell image in this browser<input type="file" accept="image/*" data-run="${esc(m.id)}" hidden></label><span class="mini">One centred, cropped single cell. The image stays on this device.</span>` : `<span class="mini">Running a model needs the app opened from its web address (GitHub Pages or a local server), not from a saved file.</span>`}</div>
      <div data-out="${esc(m.id)}">${resultHTML(m)}</div>`;
  }
  const tabs = (attr, items, cur) => `<div class="tabs mtabs">${items.map(([k, l]) => `<button type="button" ${attr}="${esc(k)}" class="${k === cur ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
  function card(m) {
    const cur = RT.sec[m.id] || (RT.res[m.id] || RT.busy[m.id] || RT.err[m.id] ? "try" : "summary");
    return `<div class="card" data-model="${esc(m.id)}"><div class="card-head"><h3 class="card-title">${esc(m.title)} <span class="mini">${esc(m.area)}</span></h3><span class="pill mute">${esc(m.name)} v${esc(m.version)}</span></div>
      ${tabs("data-msec", SECS.map(([k, l]) => [k, k === "classes" ? l + " (" + m.test.per_class.length + ")" : k === "limits" ? l + " (" + m.limits.length + ")" : l]), cur)}
      <div class="m-sec">${secBody(m, cur)}</div></div>`;
  }
  function compareTable(list) {
    return `<div class="card"><h3 class="card-title">Versions side by side</h3><div class="table-wrap"><table><thead><tr><th>Model</th><th>Test cells</th><th>Accuracy (own test)</th><th>Macro-F1</th><th>Classes</th></tr></thead><tbody>${list.map(m => `<tr><td>${esc(m.name)} v${esc(m.version)}</td><td>${m.test.n.toLocaleString()}</td><td>${pct(m.test.accuracy)}</td><td>${m.test.macro_f1.toFixed(3)}</td><td>${m.test.per_class.length}</td></tr>`).join("")}</tbody></table></div><p class="mini">Own-test accuracy does not predict outside accuracy. See the Model benchmark page for the outside tests.</p></div>`;
  }
  function page(el) {
    const cards = BTI.modelCards || [], wbc = cards.filter(m => !isRbc(m)), rbc = cards.filter(isRbc);
    const grp = RT.grp && (RT.grp === "about" || (RT.grp === "rbc" ? rbc.length : wbc.length)) ? RT.grp : (wbc.length ? "wbc" : rbc.length ? "rbc" : "about");
    const G = [["wbc", "White blood cell models (" + wbc.length + ")"], ["rbc", "Red blood cell model (" + rbc.length + ")"], ["about", "About these models"]];
    let body = "";
    if (!cards.length) body = `<div class="card"><p>No model cards are installed.</p></div>`;
    else if (grp === "wbc") {
      const vers = wbc.map(m => [m.id, "v" + m.version + (m === cards[0] ? " (default)" : "")]).concat([["_cmp", "Compare versions"]]);
      const ver = vers.some(v => v[0] === RT.ver) ? RT.ver : wbc[0].id;
      body = `<div class="alert warn"><b>Default model: ${esc(cards[0].name)} v${esc(cards[0].version)}.</b> It is listed first because it scored higher than the newer v0.5.0 on the clean Bodzas outside test (82.9% against 78.6%, plan fixed beforehand). Newer is not better here. Every version is kept so its results stay visible.</div>
        ${tabs("data-mver", vers, ver)}${ver === "_cmp" ? compareTable(wbc) : card(wbc.find(m => m.id === ver))}`;
    } else if (grp === "rbc") body = `<div class="alert warn"><b>The red cell shape model failed its outside test</b> (RedTell). It is kept so the result stays visible. There is no spherocyte or target-cell model.</div>${rbc.map(card).join("")}`;
    else body = `<div class="card"><h3 class="card-title">About these models</h3><p class="mini">Other ways to use a model: the <b>AI morphology</b> page can also connect to your own model server (see <code>ml-training/</code>). Results from this page are not stored with patient records. Licence and ethics readings for the training data are in the Research centre dataset register and are not legal advice.</p></div>`;
    el.innerHTML = `<div class="page-head"><div><h2><span class="rd-chip" title="Research only. Not validated for clinical use.">Research only · not validated for clinical use</span>Trained models</h2><p class="mini">Models trained for this project, with their cards. They run in your browser: no server, no upload. They classify single cropped cells and give candidate labels for a trained morphologist to check. They do not diagnose, and each result is limited by its own test results and limits.</p></div></div>
      ${tabs("data-mgrp", G, grp)}${body}`;
    el.querySelectorAll("[data-mgrp]").forEach(b => b.onclick = () => { RT.grp = b.dataset.mgrp; page(el); });
    el.querySelectorAll("[data-mver]").forEach(b => b.onclick = () => { RT.ver = b.dataset.mver; page(el); });
    el.querySelectorAll("[data-msec]").forEach(b => b.onclick = () => { const c = b.closest("[data-model]"); RT.sec[c.dataset.model] = b.dataset.msec; page(el); });
    el.querySelectorAll("[data-run]").forEach(inp => inp.onchange = async () => {
      const m = cards.find(c => c.id === inp.dataset.run), f = inp.files[0]; if (!m || !f) return;
      RT.busy[m.id] = true; RT.err[m.id] = ""; RT.res[m.id] = null; RT.occ[m.id] = null; RT.img[m.id] = f; page(el);
      try { RT.res[m.id] = await classify(m, f); } catch (e) { RT.err[m.id] = e.message || String(e); }
      RT.busy[m.id] = false; page(el);
    });
    el.querySelectorAll("[data-occ]").forEach(b => b.onclick = async () => {
      const m = cards.find(c => c.id === b.dataset.occ); b.disabled = true; b.textContent = "Working…";
      try { RT.occ[m.id] = await occlude(m); } catch (e) { RT.err[m.id] = e.message || String(e); } page(el);
      const cv = el.querySelector(`[data-occc="${m.id}"]`), f = RT.img[m.id]; if (cv && RT.occ[m.id] && f) { const n = m.input_size, ctx = cv.getContext("2d"), im = new Image(), u = URL.createObjectURL(f);
        im.onload = () => { ctx.drawImage(im, 0, 0, n, n); const d = ctx.getImageData(0, 0, n, n), h = RT.occ[m.id].heat; for (let i = 0; i < n * n; i++) { const k = h[i]; d.data[i * 4] = Math.min(255, d.data[i * 4] * (1 - 0.6 * k) + 255 * 0.6 * k); d.data[i * 4 + 1] *= (1 - 0.6 * k); d.data[i * 4 + 2] *= (1 - 0.6 * k); } ctx.putImageData(d, 0, 0); URL.revokeObjectURL(u); }; im.src = u; }
    });
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("models", "Trained models", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
