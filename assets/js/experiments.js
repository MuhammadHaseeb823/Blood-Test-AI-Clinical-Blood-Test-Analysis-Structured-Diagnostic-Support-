/* Experiment log, dataset manifest hashing, model monitoring and publication figure export. Local only; nothing is uploaded. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {}), esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mem = { experiments: [], monitor: [] }, store = { get: (k, d) => { try { return BTI.store ? BTI.store.get(k, d) : mem[k] || d; } catch (e) { return mem[k] || d; } }, set: (k, v) => { try { BTI.store ? BTI.store.set(k, v) : (mem[k] = v); } catch (e) { mem[k] = v; } } };

  /* ---- experiments: every run is recorded with what is needed to repeat it ---- */
  BTI.experiments = {
    list: () => store.get("experiments", []),
    add(e) {
      if (!e || !e.name) return { ok: false, error: "Give the experiment a name." };
      const rec = { id: "exp-" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), ts: new Date().toISOString(), name: e.name, model: e.model || "", dataset: e.dataset || "", datasetHash: e.datasetHash || "", seed: e.seed == null ? "" : e.seed, config: e.config || {}, metrics: e.metrics || {}, split: e.split || "", notes: e.notes || "", software: BTI.VERSION };
      const l = this.list(); l.push(rec); store.set("experiments", l); try { BTI.audit && BTI.audit("experiment.add", rec.id + " " + rec.name); } catch (x) { } return { ok: true, rec };
    },
    remove(id) { store.set("experiments", this.list().filter(x => x.id !== id)); },
    toCSV() { const rows = this.list(), cols = ["id", "ts", "name", "model", "dataset", "datasetHash", "seed", "split", "software", "notes"], mk = Array.from(new Set(rows.flatMap(r => Object.keys(r.metrics))));
      const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; return [cols.concat(mk.map(m => "metric:" + m)).map(q).join(",")].concat(rows.map(r => cols.map(c => q(r[c])).concat(mk.map(m => q(r.metrics[m]))).join(","))).join("\n"); },
    compare(ids) { const l = this.list().filter(x => ids.includes(x.id)), keys = Array.from(new Set(l.flatMap(r => Object.keys(r.metrics)))); return keys.map(k => ({ metric: k, values: l.map(r => ({ id: r.id, name: r.name, value: r.metrics[k] })) })); }
  };

  /* ---- dataset versioning: a manifest hash changes if any file name, size or checksum changes ---- */
  BTI.manifestText = rows => rows.map(r => [r.path, r.size == null ? "" : r.size, r.sha256 || ""].join("\t")).sort().join("\n");
  BTI.hashManifest = async function (rows) {
    const txt = BTI.manifestText(rows), data = new TextEncoder().encode(txt);
    if (typeof crypto !== "undefined" && crypto.subtle) return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), b => b.toString(16).padStart(2, "0")).join("");
    return require("crypto").createHash("sha256").update(txt).digest("hex");
  };

  /* ---- monitoring: confidence and referral behaviour of a deployed model, compared with a reference sample ---- */
  BTI.monitor = {
    log(modelId, conf, refer) { const l = store.get("monitor", []); l.push({ t: Date.now(), m: modelId, c: +conf, r: !!refer }); store.set("monitor", l.slice(-5000)); },
    entries: id => store.get("monitor", []).filter(x => !id || x.m === id),
    clear() { store.set("monitor", []); },
    /* ref: array of reference confidences (e.g. from validation). Thresholds are PROPOSALS (see docs/MONITORING_PLAN.md). */
    report(modelId, ref, referRefShare) {
      const cur = this.entries(modelId); if (cur.length < 30) return { enough: false, n: cur.length, note: "Need at least 30 logged classifications before drift can mean anything." };
      const c = cur.map(x => x.c), referShare = cur.filter(x => x.r).length / cur.length, psi = ref && ref.length ? BTI.stats.psi(ref, c) : null;
      const alerts = []; if (psi != null && psi > 0.25) alerts.push("Confidence distribution has shifted a lot (PSI > 0.25): inputs may differ from the training data."); else if (psi != null && psi > 0.1) alerts.push("Confidence distribution is drifting (PSI > 0.1): watch.");
      if (referRefShare != null && Math.abs(referShare - referRefShare) > 0.15) alerts.push("Referral rate differs from the reference by more than 15 points.");
      return { enough: true, n: cur.length, psi, referShare, alerts, status: alerts.length ? "review" : "no drift flag", note: "A drift flag says the inputs look different. It does not say whether accuracy changed." };
    }
  };

  /* ---- publication figures: standalone SVG strings (no external fonts or scripts) ---- */
  BTI.figures = {
    confusionSVG(m, classes, title) {
      const n = classes.length, cell = 38, L = 130, T = 40, W = L + n * cell + 10, H = T + n * cell + 90, rowSum = m.map(r => r.reduce((a, b) => a + b, 0));
      let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial,Helvetica,sans-serif" font-size="10"><rect width="${W}" height="${H}" fill="#fff"/><text x="${W / 2}" y="16" text-anchor="middle" font-size="12" font-weight="bold">${esc(title || "Confusion matrix (row %)")}</text>`;
      m.forEach((r, i) => { s += `<text x="${L - 6}" y="${T + i * cell + cell / 2 + 3}" text-anchor="end">${esc(classes[i])}</text>`; r.forEach((v, j) => { const p = rowSum[i] ? v / rowSum[i] : 0, g = Math.round(255 - p * 200); s += `<rect x="${L + j * cell}" y="${T + i * cell}" width="${cell}" height="${cell}" fill="rgb(${g},${g},255)" stroke="#999"/><text x="${L + j * cell + cell / 2}" y="${T + i * cell + cell / 2 + 3}" text-anchor="middle" fill="${p > 0.55 ? "#fff" : "#000"}">${rowSum[i] ? Math.round(p * 100) : ""}</text>`; }); });
      classes.forEach((c, j) => { s += `<text transform="translate(${L + j * cell + cell / 2},${T + n * cell + 8}) rotate(60)" font-size="9">${esc(c)}</text>`; });
      return s + `<text x="${L - 6}" y="${T - 8}" text-anchor="end" font-size="9" fill="#555">true \\ predicted</text></svg>`;
    },
    reliabilitySVG(bins, title) {
      const W = 260, H = 260, P = 36, X = v => P + v * (W - 2 * P), Y = v => H - P - v * (H - 2 * P);
      let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial,Helvetica,sans-serif" font-size="10"><rect width="${W}" height="${H}" fill="#fff"/><text x="${W / 2}" y="14" text-anchor="middle" font-size="12" font-weight="bold">${esc(title || "Reliability diagram")}</text><line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#aaa" stroke-dasharray="4"/><rect x="${X(0)}" y="${Y(1)}" width="${X(1) - X(0)}" height="${Y(0) - Y(1)}" fill="none" stroke="#666"/>`;
      const pts = bins.filter(b => b.n && b.confidence != null).map(b => [X(b.confidence), Y(b.accuracy), b.n]); if (pts.length > 1) s += `<polyline points="${pts.map(p => p[0] + "," + p[1]).join(" ")}" fill="none" stroke="#1f5fbf" stroke-width="2"/>`;
      pts.forEach(p => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#1f5fbf"><title>n=${p[2]}</title></circle>`; });
      return s + `<text x="${W / 2}" y="${H - 8}" text-anchor="middle">confidence</text><text transform="translate(12,${H / 2}) rotate(-90)" text-anchor="middle">accuracy</text></svg>`;
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
