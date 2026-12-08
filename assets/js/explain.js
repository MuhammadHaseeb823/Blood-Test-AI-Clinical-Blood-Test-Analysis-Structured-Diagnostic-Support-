/* Explanations for image models: occlusion sensitivity (which parts of the cell the answer depends on).
   This shows what the MODEL used. It does not show the model is right or that it used clinically meaningful features. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* predict(float32 CHW tensor) -> Promise<probabilities>. Greys a square patch (the dataset mean = 0 after normalisation) and records the drop in the chosen class. */
  BTI.occlusionMap = async function (predict, tensor, size, classIdx, patch, stride) {
    patch = patch || Math.max(8, Math.round(size / 6)); stride = stride || Math.max(4, Math.round(patch / 2));
    const base = (await predict(tensor))[classIdx], cells = [], n = Math.floor((size - patch) / stride) + 1;
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
      const t = Float32Array.from(tensor), y0 = gy * stride, x0 = gx * stride;
      for (let c = 0; c < 3; c++) for (let y = y0; y < y0 + patch; y++) for (let x = x0; x < x0 + patch; x++) t[c * size * size + y * size + x] = 0;
      cells.push({ gx, gy, drop: base - (await predict(t))[classIdx] });
    }
    return { base, n, patch, stride, cells, max: Math.max.apply(null, cells.map(c => c.drop).concat([0])) };
  };
  /* spread the grid back to a size×size heat array (average of the patches covering each pixel), values in [0,1] */
  BTI.occlusionHeat = function (map, size) {
    const acc = new Float32Array(size * size), cnt = new Float32Array(size * size);
    map.cells.forEach(c => { for (let y = c.gy * map.stride; y < c.gy * map.stride + map.patch; y++) for (let x = c.gx * map.stride; x < c.gx * map.stride + map.patch; x++) { acc[y * size + x] += Math.max(0, c.drop); cnt[y * size + x]++; } });
    let mx = 0; for (let i = 0; i < acc.length; i++) { acc[i] = cnt[i] ? acc[i] / cnt[i] : 0; if (acc[i] > mx) mx = acc[i]; }
    if (mx > 0) for (let i = 0; i < acc.length; i++) acc[i] /= mx; return acc;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
