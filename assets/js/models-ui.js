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
  const RT = { ort: null, sessions: {}, busy: {}, res: {}, err: {} };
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
      im.onload = () => { const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, size, size); URL.revokeObjectURL(url); ok(x.getImageData(0, 0, size, size).data); };
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error("That file is not an image the browser can open.")); }; im.src = url;
    });
  }
  async function classify(m, file) {
    const s = await session(m), px = await imgPixels(file, m.input_size), t = BTI.modelPreprocess(px, m.input_size, m.input_size, m.mean, m.std);
    const out = await s.run({ [s.inputNames[0]]: new root.ort.Tensor("float32", t, [1, 3, m.input_size, m.input_size]) });
    const probs = BTI.modelSoftmax(out[s.outputNames[0]].data), d = BTI.modelDecision(probs, m.classes, m.threshold);
    try { BTI.audit && BTI.audit("model.classify", { model: m.name + " v" + m.version, refer: d.refer }); } catch (e) { /* audit is best effort */ }
    return d;
  }

  /* ---------- page ---------- */
  function perClass(m) { return `<details><summary>Per-class test results (${m.test.per_class.length} classes)</summary><div class="table-wrap"><table><thead><tr><th>Class</th><th>Test cells</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>${m.test.per_class.map(r => `<tr><td>${esc(r.label)}</td><td>${r.support}</td><td>${r.precision.toFixed(2)}</td><td>${r.recall.toFixed(2)}</td><td>${r.f1.toFixed(2)}</td></tr>`).join("")}</tbody></table></div><p class="mini">Classes with few test cells have very uncertain numbers.</p></details>`; }
  function resultHTML(m) {
    if (RT.busy[m.id]) return `<p class="mini">Classifying…</p>`;
    if (RT.err[m.id]) return `<div class="alert warn"><b>Model</b> ${esc(RT.err[m.id])}</div>`;
    const r = RT.res[m.id]; if (!r) return "";
    return `<div class="alert ${r.refer ? "warn" : "info"}"><b>${r.refer ? "Below this model's confidence threshold (" + m.threshold + "): refer to a human reviewer." : "Above the confidence threshold (" + m.threshold + "): still only a candidate label, not a diagnosis."}</b></div>
      <div class="table-wrap"><table><thead><tr><th>Candidate</th><th>Probability</th></tr></thead><tbody>${r.top.map(t => `<tr><td>${esc(t.label)}</td><td>${pct(t.p)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function card(m) {
    const t = m.test, rng = t.acc_range ? ` (patient-level range ${pct(t.acc_range[0])} to ${pct(t.acc_range[1])})` : " (patient-level range not computed)";
    const f1r = t.f1_range ? ` (range ${t.f1_range[0].toFixed(2)} to ${t.f1_range[1].toFixed(2)})` : "";
    return `<div class="card" data-model="${esc(m.id)}"><div class="card-head"><h3 class="card-title">${esc(m.title)} <span class="mini">${esc(m.area)}</span></h3><span class="pill mute">${esc(m.name)} v${esc(m.version)}</span></div>
      <div class="alert warn"><b>${esc(m.status)}.</b> ${esc(m.intended_use)}</div>
      <p><b>Test results</b> on ${t.n.toLocaleString()} cells not used for training: accuracy ${pct(t.accuracy)}${rng}; macro-F1 ${t.macro_f1.toFixed(3)}${f1r}.</p>
      <p class="mini"><b>Referral.</b> ${esc(m.referral)}</p>
      <p class="mini"><b>Outside-lab check.</b> ${esc(m.outside)}</p>
      ${perClass(m)}
      <details><summary>Known limits (${m.limits.length})</summary><ul>${m.limits.map(l => `<li>${esc(l)}</li>`).join("")}</ul></details>
      <details><summary>Data, licence and file</summary><p class="mini">${esc(m.dataset.name)}. Licence ${esc(m.dataset.licence)}. <a href="${esc(m.dataset.source)}" target="_blank" rel="noopener">Source</a>.<br>${esc(m.dataset.attribution)}<br>Input ${m.input_size}×${m.input_size}, ${(m.onnx_bytes / 1e6).toFixed(1)} MB, SHA-256 <code>${esc(m.onnx_sha256.slice(0, 16))}…</code></p></details>
      <div class="row" style="gap:8px;margin-top:10px;align-items:center">${canRun() ? `<label class="btn primary" style="cursor:pointer">Classify one cell image in this browser<input type="file" accept="image/*" data-run="${esc(m.id)}" hidden></label><span class="mini">One centred, cropped single cell. The image stays on this device.</span>` : `<span class="mini">Running a model needs the app opened from its web address (GitHub Pages or a local server), not from a saved file.</span>`}</div>
      <div data-out="${esc(m.id)}">${resultHTML(m)}</div></div>`;
  }
  function page(el) {
    const cards = BTI.modelCards || [];
    el.innerHTML = `<div class="page-head"><div><h2>Trained models</h2><p class="mini">Models trained for this project, with their cards. They run in your browser: no server, no upload.</p></div></div>
      <div class="alert crit"><b>Research only. Not validated for clinical use.</b> These models classify single cropped cells and give candidate labels for a trained morphologist to check. They do not diagnose. Each result below is limited by its own test results and limits.</div>
      ${cards.map(card).join("") || `<div class="card"><p>No model cards are installed.</p></div>`}
      <div class="card"><p class="mini">Other ways to use a model: the <b>AI morphology</b> page can also connect to your own model server (see <code>ml-training/</code>). Results from this page are not stored with patient records. Licence and ethics readings for the training data are in the Research centre dataset register and are not legal advice.</p></div>`;
    el.querySelectorAll("[data-run]").forEach(inp => inp.onchange = async () => {
      const m = cards.find(c => c.id === inp.dataset.run), f = inp.files[0]; if (!m || !f) return;
      RT.busy[m.id] = true; RT.err[m.id] = ""; RT.res[m.id] = null; page(el);
      try { RT.res[m.id] = await classify(m, f); } catch (e) { RT.err[m.id] = e.message || String(e); }
      RT.busy[m.id] = false; page(el);
    });
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("models", "Trained models", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
