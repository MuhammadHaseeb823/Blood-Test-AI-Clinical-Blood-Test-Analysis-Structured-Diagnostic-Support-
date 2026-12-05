/* Open-data import + lightweight in-browser model (one-vs-rest logistic regression).
   Experimental "second opinion" layer. It learns only from the labelled data you import,
   it is not validated, and it never replaces the rule engine. Pure functions; Node-safe. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    const rows = []; let row = [], cell = "", q = false;
    const delim = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some(x => x !== "")) rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.some(x => x !== "")) rows.push(row);
    return rows;
  }
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9%#]/g, "");

  /* header → parameter id guess */
  function autoMap(headers) {
    const map = {};
    headers.forEach((h, i) => {
      const n = norm(h);
      if (["sex", "gender"].includes(n)) { map.sex = i; return; }
      if (n === "age") { map.age = i; return; }
      const p = BTI.PARAMS.find(p => p.alias.includes(n) || norm(p.key) === n || norm(p.n) === n);
      if (p && map[p.id] == null) map[p.id] = i;
    });
    return map;
  }

  /* ---------- dataset ---------- */
  function buildDataset(rows, mapping, labelCol, factors, groupCol) {
    const head = rows[0], X = [], y = [], groups = [];
    const featIds = Object.keys(mapping).filter(k => k !== "label");
    rows.slice(1).forEach(r => {
      const lab = (r[labelCol] || "").trim(); if (!lab) return;
      const x = {};
      featIds.forEach(id => {
        let raw = r[mapping[id]]; if (raw == null || raw === "") return;
        if (id === "sex") { const s = String(raw).trim().toUpperCase()[0]; x.sex = s === "M" ? 1 : s === "F" ? 0 : undefined; return; }
        const n = parseFloat(String(raw).replace(",", ".")); if (!Number.isFinite(n)) return;
        x[id] = n * ((factors && factors[id]) || 1);
      });
      X.push(x); y.push(lab); groups.push(groupCol != null && groupCol !== "" ? String(r[groupCol] || "").trim() : "");
    });
    return { X, y, features: featIds, headers: head, groups: groupCol != null && groupCol !== "" ? groups : null };
  }

  function median(a) { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; }

  /* seeded RNG for reproducible splits */
  function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }


  /* ---------- tree helpers (random forest / gradient boosting) ---------- */
  const softmax = f => { const m = Math.max(...f), e = f.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b, 0); return e.map(x => x / s); };
  function growClass(Z, y, idx, K, depth, maxD, mtry, r) {
    const cnt = new Array(K).fill(0); idx.forEach(i => cnt[y[i]]++);
    const leaf = () => ({ p: cnt.map(c => c / (idx.length || 1)) });
    if (depth >= maxD || idx.length < 6 || cnt.filter(c => c > 0).length < 2) return leaf();
    const nf = Z[0].length, fs = []; while (fs.length < Math.min(mtry, nf)) { const f = Math.floor(r() * nf); if (!fs.includes(f)) fs.push(f); }
    let best = null; const gini = (c, n) => 1 - c.reduce((a, x) => a + (x / n) * (x / n), 0);
    fs.forEach(f => { const vals = idx.map(i => Z[i][f]).sort((a, b) => a - b); for (let q = 1; q < 10; q++) { const t = vals[Math.floor(vals.length * q / 10)], lc = new Array(K).fill(0), rc = new Array(K).fill(0); let ln = 0; idx.forEach(i => { if (Z[i][f] <= t) { lc[y[i]]++; ln++; } else rc[y[i]]++; }); const rn = idx.length - ln; if (ln < 2 || rn < 2) continue; const g = (ln * gini(lc, ln) + rn * gini(rc, rn)) / idx.length; if (!best || g < best.g) best = { f, t, g }; } });
    if (!best) return leaf();
    return { f: best.f, t: best.t, l: growClass(Z, y, idx.filter(i => Z[i][best.f] <= best.t), K, depth + 1, maxD, mtry, r), r: growClass(Z, y, idx.filter(i => Z[i][best.f] > best.t), K, depth + 1, maxD, mtry, r) };
  }
  function growReg(Z, idx, g, h, depth, maxD, pos) {
    /* idx: row indices into Z; g,h aligned with idx order */
    const sg = g.reduce((a, b) => a + b, 0), sh = h.reduce((a, b) => a + b, 0), v = Math.max(-4, Math.min(4, sg / (sh + 1e-6)));
    if (depth >= maxD || idx.length < 8) return { v };
    let best = null; const nf = Z[0].length;
    for (let f = 0; f < nf; f++) { const vals = idx.map(i => Z[i][f]).sort((a, b) => a - b); for (let q = 1; q < 8; q++) { const t = vals[Math.floor(vals.length * q / 8)]; let gl = 0, hl = 0, nl = 0; idx.forEach((i, a) => { if (Z[i][f] <= t) { gl += g[a]; hl += h[a]; nl++; } }); const gr = sg - gl, hr = sh - hl; if (nl < 3 || idx.length - nl < 3) continue; const gain = gl * gl / (hl + 1e-6) + gr * gr / (hr + 1e-6) - sg * sg / (sh + 1e-6); if (!best || gain > best.gain) best = { f, t, gain }; } }
    if (!best || best.gain <= 1e-9) return { v };
    const L = [], R = [], gL = [], gR = [], hL = [], hR = [];
    idx.forEach((i, a) => { if (Z[i][best.f] <= best.t) { L.push(i); gL.push(g[a]); hL.push(h[a]); } else { R.push(i); gR.push(g[a]); hR.push(h[a]); } });
    return { f: best.f, t: best.t, l: growReg(Z, L, gL, hL, depth + 1, maxD), r: growReg(Z, R, gR, hR, depth + 1, maxD) };
  }
  function predTree(n, z) { while (n.f !== undefined) n = z[n.f] <= n.t ? n.l : n.r; return n.v !== undefined ? n.v : n.p; }

  function train(ds, opt) {
    opt = Object.assign({ epochs: 500, lr: 0.15, l2: 0.002, holdout: 0.2, seed: 42 }, opt || {});
    const classes = Array.from(new Set(ds.y)).sort();
    if (classes.length < 2) throw new Error("Need at least two different labels to train.");
    const feats = ds.features;
    const med = {}, mean = {}, std = {};
    feats.forEach(f => { med[f] = median(ds.X.map(x => x[f])); });
    const vec = x => feats.map(f => (x[f] != null ? x[f] : med[f]));
    const V = ds.X.map(vec);
    feats.forEach((f, j) => { const col = V.map(r => r[j]); const m = col.reduce((a, b) => a + b, 0) / col.length; mean[f] = m; std[f] = Math.sqrt(col.reduce((a, b) => a + (b - m) * (b - m), 0) / col.length) || 1; });
    const Z = V.map(r => r.map((x, j) => (x - mean[feats[j]]) / std[feats[j]]));

    const r = rng(opt.seed); let idx = Z.map((_, i) => i).sort(() => r() - 0.5), nTest = Math.max(1, Math.floor(idx.length * opt.holdout)), test, tr, splitNote = "random hold-out (row level)";
    if (ds.groups) {
      /* patient-grouped split: every row of a patient/group goes entirely to train OR test, preventing leakage */
      const gs = Array.from(new Set(ds.groups)).sort(() => r() - 0.5), testG = new Set(); let cnt = 0;
      for (const g of gs) { if (cnt >= nTest) break; testG.add(g); cnt += ds.groups.filter(x => x === g).length; }
      test = idx.filter(i => testG.has(ds.groups[i])); tr = idx.filter(i => !testG.has(ds.groups[i])); splitNote = `grouped hold-out (${gs.length} patients/groups; no patient in both sets)`;
    } else { test = idx.slice(0, nTest); tr = idx.slice(nTest); }
    if (!test.length) throw new Error("Not enough groups to hold out a test set.");
    if (tr.length < 10) throw new Error("Too few labelled rows to train (need at least ~20).");

    const counts = {}; classes.forEach(c => counts[c] = tr.filter(i => ds.y[i] === c).length);
    const algo = opt.algo || "logreg", K = classes.length, yi = ds.y.map(v => classes.indexOf(v));
    let W = [], B = [], extra = null;
    if (algo === "logreg") {
    classes.forEach(cls => {
      const w = new Array(feats.length).fill(0); let b = 0;
      const pos = counts[cls] || 1, neg = tr.length - pos || 1, wp = tr.length / (2 * pos), wn = tr.length / (2 * neg);
      for (let e = 0; e < opt.epochs; e++) {
        const gw = new Array(feats.length).fill(0); let gb = 0;
        for (const i of tr) {
          const yv = ds.y[i] === cls ? 1 : 0; let z = b; for (let j = 0; j < w.length; j++) z += w[j] * Z[i][j];
          const p = 1 / (1 + Math.exp(-z)), err = (p - yv) * (yv ? wp : wn);
          for (let j = 0; j < w.length; j++) gw[j] += err * Z[i][j]; gb += err;
        }
        for (let j = 0; j < w.length; j++) w[j] -= opt.lr * (gw[j] / tr.length + opt.l2 * w[j]); b -= opt.lr * gb / tr.length;
      }
      W.push(w); B.push(b);
    });
    } else if (algo === "svm") {
      /* linear SVM, one-vs-rest, hinge loss + L2, class-weighted SGD */
      classes.forEach(cls => {
        const w = new Array(feats.length).fill(0); let b = 0; const pos = counts[cls] || 1, neg = tr.length - pos || 1, wp = tr.length / (2 * pos), wn = tr.length / (2 * neg), lam = 0.01;
        for (let e = 0; e < 60; e++) { const eta = 1 / (lam * (e + 5)) * 0.05; for (const i of tr.slice().sort(() => r() - 0.5)) { const yv = ds.y[i] === cls ? 1 : -1; let z = b; for (let j = 0; j < w.length; j++) z += w[j] * Z[i][j]; const cw = yv > 0 ? wp : wn; for (let j = 0; j < w.length; j++) w[j] -= eta * (lam * w[j] - (yv * z < 1 ? cw * yv * Z[i][j] : 0)); if (yv * z < 1) b += eta * cw * yv; } }
        W.push(w); B.push(b);
      });
    } else if (algo === "rf") {
      const nT = opt.trees || 60, mtry = Math.max(1, Math.round(Math.sqrt(feats.length))), trees = [];
      for (let t = 0; t < nT; t++) { const boot = tr.map(() => tr[Math.floor(r() * tr.length)]); trees.push(growClass(Z, yi, boot, K, 0, opt.maxDepth || 6, mtry, r)); }
      extra = { trees };
    } else if (algo === "gb") {
      const rounds = opt.rounds || 40, lr = 0.2, F = tr.map(() => new Array(K).fill(0)), stages = [];
      for (let m = 0; m < rounds; m++) {
        const P = F.map(f => softmax(f)), stage = [];
        for (let k = 0; k < K; k++) { const g = tr.map((i, a) => (yi[i] === k ? 1 : 0) - P[a][k]), h = tr.map((i, a) => P[a][k] * (1 - P[a][k])); const tree = growReg(Z, tr, g, h, 0, 2); stage.push(tree); tr.forEach((i, a) => { F[a][k] += lr * predTree(tree, Z[i]); }); }
        stages.push(stage);
      }
      extra = { stages, lr };
    } else throw new Error("Unknown algorithm " + algo);
    const model = { type: algo === "logreg" ? "ovr-logreg" : algo, algo, classes, features: feats, median: med, mean, std, W, B, trainedAt: new Date().toISOString(), nTrain: tr.length, nTest: test.length, labelCounts: counts, split: splitNote, seed: opt.seed };
    if (extra) Object.assign(model, extra);
    const ev = evaluate(model, test.map(i => ds.X[i]), test.map(i => ds.y[i]));
    model.metrics = ev;
    return model;
  }

  function predict(model, x) {
    const z = model.features.map(f => ((x[f] != null ? x[f] : model.median[f]) - model.mean[f]) / model.std[f]);
    let sc;
    if (model.algo === "rf") { sc = model.classes.map(() => 0); model.trees.forEach(t => { const p = predTree(t, z); p.forEach((v, k) => { sc[k] += v / model.trees.length; }); }); }
    else if (model.algo === "gb") { const F = model.classes.map(() => 0); model.stages.forEach(st => st.forEach((t, k) => { F[k] += model.lr * predTree(t, z); })); sc = softmax(F); }
    else if (model.algo === "svm") { sc = softmax(model.classes.map((c, k) => { let s = model.B[k]; for (let j = 0; j < z.length; j++) s += model.W[k][j] * z[j]; return 2 * s; })); }
    else { const raw = model.classes.map((c, k) => { let s = model.B[k]; for (let j = 0; j < z.length; j++) s += model.W[k][j] * z[j]; return 1 / (1 + Math.exp(-s)); }); const sum = raw.reduce((a, b) => a + b, 0) || 1; sc = raw.map(v => v / sum); }
    return model.classes.map((c, k) => ({ label: c, score: sc[k] })).sort((a, b) => b.score - a.score);
  }

  function aucOf(scores, labels) {
    const P = labels.filter(Boolean).length, N = labels.length - P; if (!P || !N) return NaN;
    const idx = scores.map((s, i) => i).sort((a, b) => scores[a] - scores[b]); let rank = 1, sumP = 0;
    for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[i]]) j++; const avg = (rank + rank + (j - i)) / 2; for (let k = i; k <= j; k++) if (labels[idx[k]]) sumP += avg; rank += j - i + 1; i = j + 1; }
    return (sumP - P * (P + 1) / 2) / (P * N);
  }
  function evaluate(model, X, y) {
    const cls = model.classes, cm = cls.map(() => cls.map(() => 0)); let ok = 0; const PR = X.map(x => predict(model, x));
    X.forEach((x, i) => { const p = PR[i][0].label; const a = cls.indexOf(y[i]), b = cls.indexOf(p); if (a >= 0) cm[a][b]++; if (p === y[i]) ok++; });
    const per = cls.map((c, k) => { const tp = cm[k][k], fn = cm[k].reduce((a, b) => a + b, 0) - tp, fp = cm.reduce((a, r) => a + r[k], 0) - tp; const pr = tp / (tp + fp || 1), rc = tp / (tp + fn || 1); const tn = X.length - tp - fn - fp; return { label: c, support: tp + fn, precision: pr, recall: rc, sensitivity: rc, specificity: tn / (tn + fp || 1), f1: 2 * pr * rc / (pr + rc || 1), auc: aucOf(PR.map(q => q.find(z => z.label === c).score), y.map(v => v === c ? 1 : 0)) }; });
    const n = X.length || 1, acc = ok / n, z = 1.96, den = 1 + z * z / n, ctr = (acc + z * z / (2 * n)) / den, hw = z * Math.sqrt(acc * (1 - acc) / n + z * z / (4 * n * n)) / den;
    const aucs = per.map(q => q.auc).filter(Number.isFinite);
    /* calibration: expected calibration error over 10 confidence bins on the top-class probability, and Brier score */
    const bins = Array.from({ length: 10 }, () => ({ n: 0, conf: 0, hit: 0 })); let brier = 0;
    PR.forEach((q, i) => { const b = bins[Math.min(9, Math.floor(q[0].score * 10))]; b.n++; b.conf += q[0].score; b.hit += q[0].label === y[i] ? 1 : 0; q.forEach(z => { const t = z.label === y[i] ? 1 : 0; brier += (z.score - t) * (z.score - t); }); });
    const ece = bins.reduce((a, b) => a + (b.n ? Math.abs(b.hit / b.n - b.conf / b.n) * b.n / n : 0), 0);
    return { accuracy: acc, accCI: [Math.max(0, ctr - hw), Math.min(1, ctr + hw)], macroF1: per.reduce((a, b) => a + b.f1, 0) / (per.length || 1), macroAUC: aucs.length ? aucs.reduce((a, b) => a + b, 0) / aucs.length : null, brier: brier / n, ece, perClass: per, confusion: cm, n: X.length };
  }

  /* case → feature object using model feature ids */
  function caseToX(d) {
    const x = BTI.toShort(d); if (d.gender === "M") x.sex = 1; else if (d.gender === "F") x.sex = 0; if (BTI.valid(d.age)) x.age = d.age; return x;
  }

  BTI.ml = { parseCSV, autoMap, buildDataset, train, predict, evaluate, caseToX, externalValidate: (model, ds) => Object.assign(evaluate(model, ds.X, ds.y), { external: true }) };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
