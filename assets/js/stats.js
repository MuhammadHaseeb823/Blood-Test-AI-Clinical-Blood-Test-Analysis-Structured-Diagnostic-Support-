/* Statistics used by the research tools (pure functions, unit-tested in Node).
   Confidence intervals here describe sampling uncertainty only; they say nothing about bias, label quality or other labs. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const S = (BTI.stats = {});

  /* seeded PRNG so every reported interval can be reproduced */
  S.rng = function (seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* Wilson score interval for a proportion k/n (z = 1.96 for 95%) */
  S.wilson = function (k, n, z) {
    z = z || 1.959964; if (!n) return { p: NaN, lo: NaN, hi: NaN };
    const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return { p, lo: Math.max(0, (c - h) / d), hi: Math.min(1, (c + h) / d) };
  };

  /* exact two-sided McNemar test on discordant pairs b (A right, B wrong) and c (A wrong, B right) */
  S.mcnemar = function (b, c) {
    const n = b + c; if (!n) return { b, c, p: 1 };
    const k = Math.min(b, c); let lp = 0, term = Math.pow(0.5, n), sum = 0;
    for (let i = 0; i <= k; i++) { if (i > 0) term = term * (n - i + 1) / i; sum += term; }
    return { b, c, p: Math.min(1, 2 * sum) };
  };
  S.pairedCounts = function (truth, predA, predB) { let b = 0, c = 0; truth.forEach((t, i) => { const a = predA[i] === t, o = predB[i] === t; if (a && !o) b++; else if (!a && o) c++; }); return { b, c }; };

  /* cluster bootstrap: resample whole clusters (patients/slides/images), not single rows. stat(indices) -> number */
  S.clusterBootstrap = function (clusters, stat, B, seed) {
    const ids = Array.from(new Set(clusters)), idx = {}; clusters.forEach((c, i) => (idx[c] = idx[c] || []).push(i));
    const r = S.rng(seed == null ? 1 : seed), out = [];
    for (let b = 0; b < (B || 1000); b++) { const pick = []; for (let j = 0; j < ids.length; j++) pick.push(...idx[ids[Math.floor(r() * ids.length)]]); out.push(stat(pick)); }
    out.sort((x, y) => x - y); const q = f => out[Math.min(out.length - 1, Math.max(0, Math.floor(f * out.length)))];
    return { estimate: stat(clusters.map((_, i) => i)), lo: q(0.025), hi: q(0.975), B: out.length, clusters: ids.length };
  };
  /* paired cluster bootstrap for the difference in a metric between two models on the same items */
  S.pairedDifference = function (clusters, statA, statB, B, seed) { return S.clusterBootstrap(clusters, ix => statA(ix) - statB(ix), B, seed); };

  S.confusion = function (truth, pred, classes) {
    const m = classes.map(() => classes.map(() => 0)), ix = Object.fromEntries(classes.map((c, i) => [c, i]));
    truth.forEach((t, i) => { if (ix[t] != null && ix[pred[i]] != null) m[ix[t]][ix[pred[i]]]++; }); return m;
  };
  S.perClass = function (m, classes) {
    return classes.map((c, i) => { const tp = m[i][i], fn = m[i].reduce((a, b) => a + b, 0) - tp, fp = m.reduce((a, r) => a + r[i], 0) - tp, sup = tp + fn;
      const pr = tp + fp ? tp / (tp + fp) : 0, rc = sup ? tp / sup : 0, f1 = pr + rc ? 2 * pr * rc / (pr + rc) : 0; return { label: c, support: sup, precision: pr, recall: rc, f1, recall_ci: S.wilson(tp, sup) }; });
  };
  S.macroF1 = (m, classes) => { const pc = S.perClass(m, classes).filter(r => r.support > 0); return pc.reduce((a, r) => a + r.f1, 0) / (pc.length || 1); };
  S.accuracy = m => { let ok = 0, all = 0; m.forEach((r, i) => r.forEach((v, j) => { all += v; if (i === j) ok += v; })); return all ? ok / all : NaN; };

  /* Cohen's kappa for two raters (arrays of labels) */
  S.cohenKappa = function (a, b) {
    const n = a.length; if (!n || b.length !== n) return { kappa: NaN, n: 0, agreement: NaN };
    const cats = Array.from(new Set(a.concat(b))), pa = {}, pb = {}; cats.forEach(c => { pa[c] = 0; pb[c] = 0; });
    let ag = 0; for (let i = 0; i < n; i++) { pa[a[i]]++; pb[b[i]]++; if (a[i] === b[i]) ag++; }
    const po = ag / n, pe = cats.reduce((s, c) => s + (pa[c] / n) * (pb[c] / n), 0);
    return { kappa: pe === 1 ? 1 : (po - pe) / (1 - pe), agreement: po, n };
  };
  /* Fleiss' kappa. ratings: array over items of arrays of labels (same number of raters per item) */
  S.fleissKappa = function (ratings) {
    const N = ratings.length; if (!N) return { kappa: NaN, items: 0 }; const nr = ratings[0].length;
    if (nr < 2 || ratings.some(r => r.length !== nr)) return { kappa: NaN, items: N, error: "each item needs the same number (2 or more) of ratings" };
    const cats = Array.from(new Set(ratings.flat())), pj = {}; cats.forEach(c => (pj[c] = 0)); let Pbar = 0;
    ratings.forEach(r => { const cnt = {}; cats.forEach(c => (cnt[c] = 0)); r.forEach(x => cnt[x]++); cats.forEach(c => (pj[c] += cnt[c])); Pbar += (cats.reduce((s, c) => s + cnt[c] * cnt[c], 0) - nr) / (nr * (nr - 1)); });
    Pbar /= N; const Pe = cats.reduce((s, c) => s + Math.pow(pj[c] / (N * nr), 2), 0);
    return { kappa: Pe === 1 ? 1 : (Pbar - Pe) / (1 - Pe), items: N, raters: nr };
  };
  S.kappaWord = k => !isFinite(k) ? "n/a" : k < 0 ? "worse than chance" : k < 0.21 ? "slight" : k < 0.41 ? "fair" : k < 0.61 ? "moderate" : k < 0.81 ? "substantial" : "almost perfect";

  /* calibration: expected calibration error, Brier score (binary or multiclass), reliability bins */
  S.ece = function (conf, correct, bins) {
    bins = bins || 10; const b = Array.from({ length: bins }, () => ({ n: 0, c: 0, a: 0 }));
    conf.forEach((p, i) => { const k = Math.min(bins - 1, Math.floor(p * bins)); b[k].n++; b[k].c += p; b[k].a += correct[i] ? 1 : 0; });
    const N = conf.length || 1; return { ece: b.reduce((s, x) => s + (x.n ? x.n / N * Math.abs(x.a / x.n - x.c / x.n) : 0), 0), bins: b.map((x, i) => ({ lo: i / bins, hi: (i + 1) / bins, n: x.n, confidence: x.n ? x.c / x.n : null, accuracy: x.n ? x.a / x.n : null })) };
  };
  S.brier = function (probs, truthIdx) { let s = 0; probs.forEach((p, i) => { p.forEach((v, j) => { const y = j === truthIdx[i] ? 1 : 0; s += (v - y) * (v - y); }); }); return s / (probs.length || 1); };

  /* selective prediction: accuracy among cells kept at each confidence threshold (risk-coverage) */
  S.riskCoverage = function (conf, correct, thresholds) {
    return thresholds.map(t => { let kept = 0, ok = 0; conf.forEach((p, i) => { if (p >= t) { kept++; if (correct[i]) ok++; } });
      return { threshold: t, kept_share: conf.length ? kept / conf.length : 0, accuracy_kept: kept ? ok / kept : null, errors_kept: kept - ok }; });
  };

  /* ROC AUC (rank method, ties averaged) and average precision */
  S.rocAuc = function (scores, labels) {
    const idx = scores.map((s, i) => [s, i]).sort((a, b) => a[0] - b[0]); let rankSum = 0, i = 0, pos = 0;
    while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const r = (i + j) / 2 + 1; for (let k = i; k <= j; k++) if (labels[idx[k][1]]) { rankSum += r; pos++; } i = j + 1; }
    const neg = scores.length - pos; return pos && neg ? (rankSum - pos * (pos + 1) / 2) / (pos * neg) : NaN;
  };
  S.averagePrecision = function (scores, labels) {
    const idx = scores.map((s, i) => [s, labels[i] ? 1 : 0]).sort((a, b) => b[0] - a[0]), P = idx.reduce((a, x) => a + x[1], 0); if (!P) return NaN;
    let tp = 0, ap = 0; idx.forEach((x, k) => { if (x[1]) { tp++; ap += tp / (k + 1); } }); return ap / P;
  };

  /* population stability index between a reference and a current distribution of a score in [0,1] */
  S.psi = function (ref, cur, bins) {
    bins = bins || 10; const h = a => { const c = Array(bins).fill(0); a.forEach(v => c[Math.min(bins - 1, Math.max(0, Math.floor(v * bins)))]++); return c.map(x => (x + 0.5) / (a.length + 0.5 * bins)); };
    const r = h(ref), c = h(cur); return r.reduce((s, p, i) => s + (c[i] - p) * Math.log(c[i] / p), 0);
  };

  /* reference change value (two-sided, z = 1.96): the change between two results that exceeds analytical + within-person biological noise */
  S.rcv = function (cvAnalytical, cvWithinPerson, z) { return (z || 1.96) * Math.SQRT2 * Math.sqrt(cvAnalytical * cvAnalytical + cvWithinPerson * cvWithinPerson); };
  /* Tabular CUSUM for a shift in the mean of a series. Baseline mean = mean of the first `n0` points; `sd` is the expected scatter (e.g. from the
     within-person variation). k = 0.5 SD allowance, h = 4 SD decision limit (the usual defaults). Returns the first index where a shift is signalled, else null. */
  S.cusumShift = function (values, sd, n0, k, h) {
    n0 = n0 || 3; k = k == null ? 0.5 : k; h = h == null ? 4 : h; if (!(sd > 0) || values.length <= n0) return null;
    const base = values.slice(0, n0).reduce((a, b) => a + b, 0) / n0; let hi = 0, lo = 0;
    for (let i = n0; i < values.length; i++) { const z = (values[i] - base) / sd; hi = Math.max(0, hi + z - k); lo = Math.max(0, lo - z - k); if (hi > h) return { index: i, direction: "up", baseline: base }; if (lo > h) return { index: i, direction: "down", baseline: base }; }
    return null;
  };
  /* Direction-specific (log-normal) reference change values in percent: a rise needs to be bigger than a fall, because a fall of x% is
     reversed by a rise of more than x%. up > 0 > down. Method: Fokkema et al., Clin Chem 2006;52:1602 (author to verify the citation). */
  S.rcvLog = function (cvAnalytical, cvWithinPerson, z) {
    const sa = Math.sqrt(Math.log(1 + Math.pow(cvAnalytical / 100, 2))), si = Math.sqrt(Math.log(1 + Math.pow(cvWithinPerson / 100, 2))), k = (z || 1.96) * Math.SQRT2 * Math.sqrt(sa * sa + si * si);
    return { up: (Math.exp(k) - 1) * 100, down: (Math.exp(-k) - 1) * 100 };
  };

  /* ordinary least squares slope of y on x */
  S.slope = function (x, y) { const n = x.length; if (n < 2) return NaN; const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) * (x[i] - mx); } return sxx ? sxy / sxx : NaN; };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
