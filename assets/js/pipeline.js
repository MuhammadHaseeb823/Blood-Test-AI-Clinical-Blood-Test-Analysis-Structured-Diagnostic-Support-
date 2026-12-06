/* Blood-film pipeline pieces: image quality, classical cell segmentation (no training, no model), per-cell measurements, summary.
   Segmentation here is a plain threshold + connected components: it is a measuring aid and will fail on touching cells, uneven
   staining and unusual films. It has NOT been validated against hand-drawn outlines. Research only. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  BTI.filmQuality = function (rgba, w, h) {
    const st = BTI.uncertainty.imageStats(rgba, w, h), issues = [];
    if (st.focus < 20) issues.push("looks out of focus");
    if (st.contrast < 15) issues.push("very low contrast");
    if (st.brightness < 60) issues.push("very dark"); if (st.brightness > 235) issues.push("very bright or washed out");
    if (Math.min(w, h) < 200) issues.push("small image: cells may be too few pixels across to measure");
    return { stats: st, issues, ok: !issues.length };
  };

  function otsu(g) { const hist = new Array(256).fill(0); for (let i = 0; i < g.length; i++) hist[g[i]]++; const tot = g.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, best = 0, th = 128; for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = t; } } return th; }
  function erode(m, w, h) { const o = new Uint8Array(m.length); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (m[i] && m[i - 1] && m[i + 1] && m[i - w] && m[i + w] && m[i - w - 1] && m[i - w + 1] && m[i + w - 1] && m[i + w + 1]) o[i] = 1; } return o; }
  function dilate(m, w, h) { const o = new Uint8Array(m.length); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (m[i] || m[i - 1] || m[i + 1] || m[i - w] || m[i + w] || m[i - w - 1] || m[i - w + 1] || m[i + w - 1] || m[i + w + 1]) o[i] = 1; } return o; }
  function fillHoles(m, w, h) { /* background connected to the border stays background; every other background pixel is a hole (central pallor) */
    const seen = new Uint8Array(m.length), st = []; const push = i => { if (!m[i] && !seen[i]) { seen[i] = 1; st.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (st.length) { const i = st.pop(), x = i % w, y = (i - x) / w; if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w); }
    const o = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) o[i] = m[i] || !seen[i] ? 1 : 0; return o; }

  /* opts: dark (cells darker than background, default true), minArea, maxAreaFactor, open (erosion/dilation passes) */
  BTI.segmentCells = function (rgba, w, h, opts) {
    opts = Object.assign({ dark: true, minArea: 80, maxAreaFactor: 2.2, open: 1 }, opts || {});
    const g = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) g[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
    const th = otsu(g); let m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = (opts.dark ? g[i] <= th : g[i] > th) ? 1 : 0;
    m = fillHoles(m, w, h); for (let k = 0; k < opts.open; k++) m = erode(m, w, h); for (let k = 0; k < opts.open; k++) m = dilate(m, w, h);
    const lab = new Int32Array(w * h), objs = []; let n = 0;
    for (let s = 0; s < m.length; s++) { if (!m[s] || lab[s]) continue; n++; const st = [s]; lab[s] = n; let area = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, per = 0;
      while (st.length) { const i = st.pop(), x = i % w, y = (i - x) / w; area++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        let edge = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || !m[ny * w + nx]) edge = true; }
        if (edge) per++;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const j = ny * w + nx; if (m[j] && !lab[j]) { lab[j] = n; st.push(j); } } }
      const cx = sx / area, cy = sy / area, mxx = sxx / area - cx * cx, myy = syy / area - cy * cy, mxy = sxy / area - cx * cy, tr = mxx + myy, det = mxx * myy - mxy * mxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), l1 = tr / 2 + disc, l2 = Math.max(1e-9, tr / 2 - disc);
      objs.push({ id: n, area, cx, cy, bbox: [x0, y0, x1 + 1, y1 + 1], perimeter: per, circularity: Math.min(1, 4 * Math.PI * area / Math.max(1, per * per)), elongation: Math.sqrt(l1 / l2), touchesBorder: x0 <= opts.open || y0 <= opts.open || x1 >= w - 1 - opts.open || y1 >= h - 1 - opts.open }); }
    const big = objs.filter(o => o.area >= opts.minArea), med = big.length ? big.map(o => o.area).sort((a, b) => a - b)[Math.floor(big.length / 2)] : 0;
    big.forEach(o => { o.flags = []; if (o.touchesBorder) o.flags.push("touches edge"); if (med && o.area > opts.maxAreaFactor * med) o.flags.push("likely clump"); o.usable = !o.flags.length; });
    return { threshold: th, objects: big, discardedSmall: objs.length - big.length, medianArea: med };
  };
  BTI.cropObject = function (rgba, w, h, o, margin) {
    const bw = o.bbox[2] - o.bbox[0], bh = o.bbox[3] - o.bbox[1], side = Math.max(8, Math.round(Math.max(bw, bh) * (1 + (margin == null ? 0.2 : margin)))), cx = Math.round(o.cx), cy = Math.round(o.cy);
    const x0 = Math.max(0, Math.min(w - side, cx - (side >> 1))), y0 = Math.max(0, Math.min(h - side, cy - (side >> 1))), s = Math.min(side, w, h), out = new Uint8ClampedArray(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = ((y0 + y) * w + x0 + x) * 4, b = (y * s + x) * 4; out[b] = rgba[a]; out[b + 1] = rgba[a + 1]; out[b + 2] = rgba[a + 2]; out[b + 3] = 255; }
    return { rgba: out, size: s };
  };
  /* summary: measurements are descriptive; predictions (if given) are counts of CANDIDATE labels, never a percentage "abnormal" */
  BTI.filmSummary = function (seg, preds) {
    const u = seg.objects.filter(o => o.usable), areas = u.map(o => o.area), mean = areas.reduce((a, b) => a + b, 0) / (areas.length || 1);
    const sd = Math.sqrt(areas.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (areas.length || 1)), circ = u.map(o => o.circularity).sort((a, b) => a - b);
    const S = { found: seg.objects.length, usable: u.length, excluded: seg.objects.length - u.length, medianArea: seg.medianArea, areaCV: mean ? sd / mean : null, medianCircularity: circ.length ? circ[Math.floor(circ.length / 2)] : null,
      note: "Pixel-based measurements on one image. Not calibrated to micrometres unless you know the scale. Few cells = unreliable summary." };
    if (preds) { const c = {}; let refer = 0; preds.forEach(p => { c[p.label] = (c[p.label] || 0) + 1; if (p.refer) refer++; }); S.candidateCounts = c; S.referShare = preds.length ? refer / preds.length : null; S.predicted = preds.length; }
    return S;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
