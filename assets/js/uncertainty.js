/* Uncertainty and abstention for image-model outputs. The tiers are defined relative to each model's own validation threshold.
   The input checks are simple heuristics (size, shape, focus, contrast, colour): NOT validated as out-of-distribution detectors.
   Confidence is not correctness: an answer above threshold can still be wrong. Research only. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const U = (BTI.uncertainty = {});

  U.entropy = p => -p.reduce((s, v) => s + (v > 0 ? v * Math.log(v) : 0), 0) / Math.log(p.length || 2);   /* 0 = certain, 1 = flat */
  U.margin = p => { const s = p.slice().sort((a, b) => b - a); return s[0] - (s[1] || 0); };

  /* pixel statistics of an RGBA image: focus (variance of a Laplacian), contrast, brightness, colourfulness */
  U.imageStats = function (rgba, w, h) {
    const g = new Float32Array(w * h); let sum = 0, sum2 = 0, sat = 0;
    for (let i = 0; i < w * h; i++) { const r = rgba[i * 4], gg = rgba[i * 4 + 1], b = rgba[i * 4 + 2], y = 0.299 * r + 0.587 * gg + 0.114 * b; g[i] = y; sum += y; sum2 += y * y; sat += Math.max(r, gg, b) - Math.min(r, gg, b); }
    const n = w * h, mean = sum / n, sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean)); let lm = 0, l2 = 0, c = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; lm += L; l2 += L * L; c++; }
    return { brightness: mean, contrast: sd, colourfulness: sat / n, focus: c ? l2 / c - (lm / c) * (lm / c) : 0, width: w, height: h };
  };

  /* checks on the input before the model sees it. Returns reasons the answer should not be trusted. */
  U.inputChecks = function (st, opts) {
    opts = Object.assign({ minSide: 32, maxAspect: 1.6, minContrast: 12, minFocus: 15 }, opts || {}); const why = [];
    if (Math.min(st.width, st.height) < opts.minSide) why.push(`image is very small (${st.width}×${st.height} px)`);
    if (Math.max(st.width, st.height) / Math.max(1, Math.min(st.width, st.height)) > opts.maxAspect) why.push("not a single centred cell (aspect ratio)");
    if (st.contrast < opts.minContrast) why.push("very low contrast (blank or washed out)");
    if (st.focus < opts.minFocus) why.push("looks out of focus");
    return why;
  };

  /* tiers: unsupported input > below threshold > moderate > high. margin and entropy are shown, not used to hide an answer. */
  U.assess = function (probs, threshold, inputReasons) {
    const top = Math.max.apply(null, probs), ent = U.entropy(probs), mar = U.margin(probs);
    let tier, text;
    if (inputReasons && inputReasons.length) { tier = "unsupported"; text = "Unclassified. The input looks unlike what this model supports (" + inputReasons.join("; ") + "). Expert morphological assessment required."; }
    else if (top < threshold) { tier = "low"; text = "Unclassified. Confidence is below this model's validation threshold, so it abstains. Expert morphological assessment required."; }
    else if (top < Math.min(0.99, threshold + (1 - threshold) / 2)) { tier = "moderate"; text = "Candidate label with moderate confidence. A person should check it."; }
    else { tier = "high"; text = "Candidate label with high confidence. Still not a diagnosis and not proof it is right."; }
    return { tier, top, entropy: ent, margin: mar, abstain: tier === "unsupported" || tier === "low", text };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
