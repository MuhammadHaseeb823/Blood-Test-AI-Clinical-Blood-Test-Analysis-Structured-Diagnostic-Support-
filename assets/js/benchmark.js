/* Model benchmark: the five trained models side by side, internal against outside results, from the recorded evaluations.
   Every number below is copied from docs/MODEL_EVALUATION.md, the model cards and ml-training/external_results/ (see `source`).
   A model's own internal test is optimistic; the outside columns are single runs on one set each. Research only; not clinically validated. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /* acc = accuracy (percent); null = not run or not possible; "train" = the set was training data for that model */
  BTI.MODEL_BENCHMARK = [
    { id: "ku_wbc_classifier_v0.5.0", name: "WBC v0.5.0", data: "KU-Optofil + MLL23 + Park", internal: 91.58, macroF1: 0.804, acevedo: 86.34, acevedoMacro: 84.36, acevedoClean: false, bodzas: 78.64, bodzasMacro: 83.77, eceBodzas: 0.053, mll23: "train", park: "train", eceInternal: 0.029, eceAcevedo: 0.010, ecePark: null,
      note: "Acevedo informed this model's design, so its Acevedo figure is not a clean test. On the clean Bodzas test it was WORSE than v0.4.0 (macro-sensitivity 0.838 vs 0.877); the pre-registered rule was not met. Fewer normal cells called blast (0.11% vs 0.68%).", source: "ml-training/external_results/acevedo_v050_results.json and bodzas_results.json; model card" },
    { id: "ku_wbc_classifier_v0.4.0", name: "WBC v0.4.0", data: "KU-Optofil + MLL23", internal: 92.62, macroF1: 0.794, acevedo: 82.1, acevedoMacro: 79.5, acevedoClean: true, bodzas: 82.86, bodzasMacro: 87.71, eceBodzas: 0.024, mll23: "train", park: 68.5, eceInternal: 0.018, eceAcevedo: 0.073, ecePark: 0.100,
      note: "Park result is focus-dependent (31% to 69% across planes). Higher than v0.5.0 on the clean Bodzas test.", source: "docs/MODEL_EVALUATION.md; ml-training/external_results/bodzas_results.json; model card; saved per-image predictions" },
    { id: "ku_wbc_classifier_v0.3.0", name: "WBC v0.3.0", data: "KU-Optofil", internal: 94.17, macroF1: 0.691, acevedo: 73.0, acevedoMacro: 71.8, acevedoClean: true, mll23: 41.3, park: 40.6, eceInternal: null, eceAcevedo: null, ecePark: 0.255,
      note: "Highest internal accuracy of the four, lower than v0.2.0 on Acevedo.", source: "docs/MODEL_EVALUATION.md; model card" },
    { id: "ku_wbc_classifier_v0.2.0", name: "WBC v0.2.0", data: "KU-Optofil", internal: 92.06, macroF1: 0.690, acevedo: 77.3, acevedoMacro: 74.4, acevedoClean: true, mll23: 37.2, park: null, eceInternal: null, eceAcevedo: null, ecePark: null,
      note: "", source: "docs/MODEL_EVALUATION.md; model card" },
    { id: "rbc_shape_classifier", name: "RBC shape", data: "Elsafty RBC", internal: 97.91, macroF1: 0.973, acevedo: null, acevedoMacro: null, acevedoClean: null, mll23: null, park: null, eceInternal: null, eceAcevedo: null, ecePark: null,
      note: "Failed its outside test (RedTell): no discocyte called Rounded RBC; 2.1% of echinocytes called Burr Cell.", source: "model card; docs/MODEL_EVALUATION.md" }
  ];
  const nums = r => ["acevedo", "bodzas", "mll23", "park"].map(k => r[k]).filter(v => typeof v === "number");
  /* difference between internal accuracy and the lowest outside accuracy, in percentage points */
  BTI.benchmarkGap = function (r) { const o = nums(r); return o.length ? r.internal - Math.min.apply(null, o) : null; };
  /* a model is only ranked on outside data it never trained on; "train" is excluded and a not-clean set is flagged */
  BTI.benchmarkOutside = function (r) { return ["acevedo", "bodzas", "mll23", "park"].filter(k => typeof r[k] === "number").map(k => ({ set: k, acc: r[k], clean: k === "acevedo" ? r.acevedoClean !== false : true })); };

  BTI.benchmarkSVG = function (rows) {
    const R = rows.filter(r => r.id.indexOf("ku_wbc") === 0), W = 640, H = 40 + R.length * 58, L = 110, sx = v => L + (W - L - 30) * v / 100;
    const cols = [["internal", "Internal", "#2f6fb3"], ["acevedo", "Acevedo (outside)", "#c4561f"], ["bodzas", "Bodzas (clean outside)", "#7b4fa0"], ["park", "Park (outside)", "#6b8e23"]];
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 30}" role="img" aria-label="Internal and outside accuracy of the white cell models" font-family="Arial,Helvetica,sans-serif" font-size="11"><rect width="${W}" height="${H + 30}" fill="#fff"/>`;
    [0, 25, 50, 75, 100].forEach(v => { s += `<line x1="${sx(v)}" y1="14" x2="${sx(v)}" y2="${H - 6}" stroke="#ddd"/><text x="${sx(v)}" y="${H + 8}" text-anchor="middle" fill="#555">${v}%</text>`; });
    R.forEach((r, i) => {
      const y = 22 + i * 58; s += `<text x="${L - 8}" y="${y + 20}" text-anchor="end" font-weight="bold">${esc(r.name)}</text>`;
      cols.forEach(([k, lbl, c], j) => { const v = r[k]; if (typeof v !== "number") return; s += `<rect x="${L}" y="${y + j * 12}" width="${(sx(v) - L).toFixed(1)}" height="10" fill="${c}"/><text x="${(sx(v) + 4).toFixed(1)}" y="${y + j * 12 + 9}" fill="#333">${v.toFixed(1)}%${k === "acevedo" && r.acevedoClean === false ? " *" : ""}</text>`; });
    });
    s += cols.map(([k, l, c], j) => `<rect x="${L + j * 150}" y="${H + 14}" width="10" height="10" fill="${c}"/><text x="${L + j * 150 + 14}" y="${H + 23}" fill="#333">${l}</text>`).join("") + `</svg>`;
    return s;
  };

  function page(el) {
    const B = BTI.MODEL_BENCHMARK, f1 = v => v == null ? "n/a" : v.toFixed(1) + "%", cell = v => v === "train" ? "<i>trained on</i>" : f1(v), e3 = v => v == null ? "n/a" : v.toFixed(3);
    el.innerHTML = `<div class="page-head"><div><h2><span class="rd-chip" title="Research only. Not validated for clinical use.">Research only · not validated for clinical use</span>Model benchmark</h2><p class="mini">The trained models side by side: internal accuracy against accuracy on other laboratories' images. Each outside figure is one run on one dataset. Intervals are in the model cards; Acevedo and MLL23 intervals are image-level and too narrow.</p></div></div>
      <div class="card"><h3 class="card-title">Internal against outside accuracy (white cell models)</h3>${BTI.benchmarkSVG(B)}<p class="mini">* Acevedo is not a clean outside test for v0.5.0 because it informed that model's design. Internal accuracy came from each model's own held-out split and does not predict outside accuracy: the model with the highest internal score (v0.3.0) was not the best outside.</p></div>
      <div class="card"><h3 class="card-title">All recorded results</h3><div class="table-wrap"><table><thead><tr><th>Model</th><th>Training data</th><th>Internal accuracy (macro-F1)</th><th>Acevedo</th><th>Bodzas (clean)</th><th>MLL23</th><th>Park</th><th>Gap: internal minus lowest outside</th><th>Calibration error: internal / Acevedo / Bodzas / Park</th></tr></thead><tbody>${B.map(r => { const g = BTI.benchmarkGap(r); return `<tr><td><b>${esc(r.name)}</b><div class="mini">${esc(r.note)}</div></td><td>${esc(r.data)}</td><td>${f1(r.internal)} (${r.macroF1.toFixed(3)})</td><td>${cell(r.acevedo)}${r.acevedoClean === false ? " *" : ""}</td><td>${cell(r.bodzas == null ? null : r.bodzas)}</td><td>${cell(r.mll23)}</td><td>${cell(r.park)}</td><td>${g == null ? "n/a" : g.toFixed(1) + " points"}</td><td>${e3(r.eceInternal)} / ${e3(r.eceAcevedo)} / ${e3(r.eceBodzas)} / ${e3(r.ecePark)}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="mini">Sources: ${esc(Array.from(new Set(B.map(r => r.source))).join("; "))}. Values are fixed records of completed tests, not recomputed in the browser. Bodzas (13 Dec 2026) is the first clean outside test of v0.5.0; image-level intervals only.</p></div>`;
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("benchmark", "Model benchmark", page);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
