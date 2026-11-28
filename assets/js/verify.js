/* Method Verification Centre: the statistics laboratories use when verifying a method, with the working shown and the result stored as a record.
   It calculates; it does not decide. Acceptance limits are yours (from your SOP or the manufacturer) and are recorded with each study. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nums = t => String(t || "").split(/[\s,;]+/).filter(Boolean).map(Number).filter(x => isFinite(x));
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const sd = a => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1)); };
  const pairs = t => { const n = nums(t); const out = []; for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]); return out; };
  const r4 = x => (isFinite(x) ? +x.toFixed(4) : null);

  /* Every result must be a finite number, and a pass/fail is only ever given when the value and the limit are both finite. Otherwise: an error, never a pass. */
  const bad = (...xs) => xs.some(x => typeof x !== "number" || !isFinite(x));
  const ERR = m => ({ error: m });
  const verdict = (value, limit, higherIsWorse) => (bad(limit) ? null : bad(value) ? undefined : (higherIsWorse ? value <= limit + 1e-9 : value >= limit - 1e-9));
  const V = BTI.verify = {
    /* repeatability / within-run precision: mean, SD, CV% against a claimed CV% */
    precision(vals, claimCV) {
      if (vals.length < 2) return ERR("Need at least 2 replicates (20 is usual).");
      const m = mean(vals), s = sd(vals);
      if (!m) return ERR("The mean is zero, so a CV% cannot be calculated.");
      const cv = s / Math.abs(m) * 100; if (bad(m, s, cv)) return ERR("The data do not give a finite mean, SD and CV%.");
      const pass = verdict(cv, claimCV, true);
      return { n: vals.length, mean: r4(m), sd: r4(s), cv: r4(cv), claim: bad(claimCV) ? null : claimCV, pass: pass === undefined ? null : pass };
    },
    /* method comparison: pairs of (candidate, comparator). Mean difference, % bias, Bland-Altman limits, Pearson r, least-squares line */
    comparison(p, allowBiasPct) {
      if (p.length < 3) return ERR("Need at least 3 pairs (40 is usual).");
      const x = p.map(a => a[1]), y = p.map(a => a[0]), d = p.map(a => a[0] - a[1]), md = mean(d), sdd = sd(d), mx = mean(x), my = mean(y);
      let sxy = 0, sxx = 0, syy = 0; p.forEach(a => { sxy += (a[1] - mx) * (a[0] - my); sxx += (a[1] - mx) ** 2; syy += (a[0] - my) ** 2; });
      if (!sxx) return ERR("The comparator values do not vary, so a comparison line cannot be fitted.");
      if (!mx) return ERR("The mean comparator value is zero, so a % bias cannot be calculated.");
      const slope = sxy / sxx, bias = md / mx * 100, r = syy ? sxy / Math.sqrt(sxx * syy) : NaN;
      if (bad(md, sdd, slope, bias)) return ERR("The data do not give finite bias and agreement statistics.");
      const pass = verdict(Math.abs(bias), allowBiasPct, true);
      return { n: p.length, meanDiff: r4(md), biasPct: r4(bias), loa: [r4(md - 1.96 * sdd), r4(md + 1.96 * sdd)], r: bad(r) ? null : r4(r), slope: r4(slope), intercept: r4(my - slope * mx), allow: bad(allowBiasPct) ? null : allowBiasPct, pass: pass === undefined ? null : pass };
    },
    /* linearity: pairs of (expected, measured). % deviation is undefined where expected is 0, so those points are left out and reported. */
    linearity(p, allowDevPct) {
      if (p.length < 3) return ERR("Need at least 3 levels (5 is usual).");
      const x = p.map(a => a[0]), y = p.map(a => a[1]), mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; p.forEach(a => { sxy += (a[0] - mx) * (a[1] - my); sxx += (a[0] - mx) ** 2; syy += (a[1] - my) ** 2; });
      if (!sxx) return ERR("The expected values do not vary, so linearity cannot be assessed.");
      const usable = p.filter(a => a[0] !== 0); if (!usable.length) return ERR("Every expected value is zero, so a % deviation cannot be calculated.");
      const slope = sxy / sxx, icpt = my - slope * mx, r2 = syy ? sxy * sxy / (sxx * syy) : NaN, maxDev = Math.max(...usable.map(a => Math.abs((a[1] - a[0]) / a[0] * 100)));
      if (bad(slope, icpt, maxDev)) return ERR("The data do not give a finite slope, intercept and deviation.");
      const pass = verdict(maxDev, allowDevPct, true);
      return { n: p.length, slope: r4(slope), intercept: r4(icpt), r2: bad(r2) ? null : r4(r2), maxDevPct: r4(maxDev), skippedZeroExpected: p.length - usable.length, allow: bad(allowDevPct) ? null : allowDevPct, pass: pass === undefined ? null : pass };
    },
    /* carry-over from three high then three low replicates: (L1 - L3) / (H3 - L3) x 100 */
    carryover(h, l, allowPct) {
      if (h.length < 3 || l.length < 3) return ERR("Need three high and three low results, in run order.");
      const den = h[2] - l[2]; if (!den) return ERR("The third high and third low results are equal, so carry-over cannot be calculated.");
      const c = (l[0] - l[2]) / den * 100; if (bad(c)) return ERR("The data do not give a finite carry-over.");
      const pass = verdict(Math.abs(c), allowPct, true);
      return { carryoverPct: r4(c), allow: bad(allowPct) ? null : allowPct, pass: pass === undefined ? null : pass };
    },
    /* reference-interval verification: how many of the verification samples fall outside the interval being verified */
    refcheck(vals, lo, hi, maxOutsidePct) {
      if (vals.length < 20) return ERR("At least 20 samples from reference individuals are needed.");
      if (bad(lo, hi) || lo >= hi) return ERR("Enter a valid interval: low must be below high.");
      const out = vals.filter(v => v < lo || v > hi).length, pct = out / vals.length * 100, lim = bad(maxOutsidePct) ? 10 : maxOutsidePct;
      return { n: vals.length, outside: out, outsidePct: r4(pct), limitPct: lim, pass: pct <= lim, note: "The common 2-of-20 rule corresponds to 10%. If it fails, test another 20 samples before rejecting the interval." };
    }
  };

  const S = { kind: "precision", out: null, input: {}, record: null };
  const KINDS = {
    precision: { label: "Precision (repeatability)", fields: [["vals", "Replicate results (one level, same run)"], ["limit", "Claimed maximum CV %", "num"]], run: i => V.precision(nums(i.vals), i.limit === "" ? NaN : +i.limit) },
    comparison: { label: "Method comparison / bias", fields: [["pairs", "Pairs: candidate method then comparator, e.g. 13.1 13.0 8.2 8.0 …"], ["limit", "Allowable bias %", "num"]], run: i => V.comparison(pairs(i.pairs), i.limit === "" ? NaN : +i.limit) },
    linearity: { label: "Linearity", fields: [["pairs", "Pairs: expected then measured, e.g. 2 2.1 4 4.0 …"], ["limit", "Allowable deviation %", "num"]], run: i => V.linearity(pairs(i.pairs), i.limit === "" ? NaN : +i.limit) },
    carryover: { label: "Carry-over", fields: [["high", "Three high results, in run order"], ["low", "Three low results, in run order"], ["limit", "Allowable carry-over %", "num"]], run: i => V.carryover(nums(i.high), nums(i.low), i.limit === "" ? NaN : +i.limit) },
    refcheck: { label: "Reference interval check", fields: [["vals", "Results from at least 20 reference individuals"], ["lo", "Interval low", "num"], ["hi", "Interval high", "num"], ["limit", "Allowed outside % (default 10)", "num"]], run: i => V.refcheck(nums(i.vals), +i.lo, +i.hi, i.limit === "" ? NaN : +i.limit) }
  };
  const records = () => BTI.store.get("verifyRecords", []);
  function page(el) {
    const K = KINDS[S.kind], o = S.out, recs = records(), canE = BTI.can("enter");
    const fieldHTML = K.fields.map(f => f[2] === "num" ? `<label class="mini">${esc(f[1])}<input data-vf="${f[0]}" type="number" step="any" value="${esc(S.input[f[0]] || "")}" style="width:130px"></label>` : `<label class="mini" style="flex:1;min-width:280px">${esc(f[1])}<textarea data-vf="${f[0]}" rows="3" style="width:100%;font-family:monospace">${esc(S.input[f[0]] || "")}</textarea></label>`).join("");
    const res = o ? (o.error ? `<div class="alert warn"><b>Cannot calculate</b>${esc(o.error)}</div>` : `<div class="alert ${o.pass === false ? "crit" : o.pass === true ? "ok" : "info"}"><b>${o.pass === true ? "Within your limit" : o.pass === false ? "Outside your limit" : "Calculated (no limit given)"}</b><pre style="white-space:pre-wrap;margin:6px 0 0">${esc(Object.entries(o).filter(([k]) => k !== "pass").map(([k, v]) => k + ": " + (Array.isArray(v) ? v.join(" to ") : v)).join("\n"))}</pre></div>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:end"><label class="mini">Analyte / method<input id="vmN" placeholder="e.g. Hb, analyser A"></label><label class="mini">Protocol / SOP ref<input id="vmP"></label><label class="mini">Reviewer<input id="vmR"></label><button class="btn primary" id="vmSave" ${canE ? "" : "disabled"}>Save as verification record</button></div>`) : "";
    el.innerHTML = `<div class="card"><h2 class="card-title">Method Verification Centre</h2><p class="mini">Statistics for verifying a method before release. You supply the data and the acceptance limit from your SOP or the manufacturer; the software shows the calculation and the result. It does not decide whether a method is fit for use. Raw data is stored with each record.</p></div>
    <div class="card"><div class="row" style="gap:6px;flex-wrap:wrap">${Object.entries(KINDS).map(([k, v]) => `<button class="btn sm ${S.kind === k ? "primary" : ""}" data-k="${k}">${esc(v.label)}</button>`).join("")}</div>
      <div class="row" style="gap:10px;flex-wrap:wrap;align-items:end;margin-top:10px">${fieldHTML}<button class="btn primary" id="vmRun">Calculate</button></div>${res}</div>
    <div class="card"><div class="card-head"><h3 class="card-title">Verification records</h3><span class="mini">${recs.length}</span></div>${recs.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Study</th><th>Analyte / method</th><th>Result</th><th>Protocol</th><th>Reviewer</th></tr></thead><tbody>${recs.slice().reverse().map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.label)}</td><td>${esc(r.name)}</td><td class="mini">${esc(r.summary)}</td><td>${esc(r.protocol)}</td><td>${esc(r.reviewer)}</td></tr>`).join("")}</tbody></table></div><button class="btn sm" id="vmJson">Export records (JSON, with raw data)</button>` : '<p class="mini">None yet.</p>'}</div>`;
    el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { S.kind = b.dataset.k; S.out = null; S.input = {}; page(el); });
    el.querySelectorAll("[data-vf]").forEach(i => i.onchange = () => { S.input[i.dataset.vf] = i.value; });
    $("#vmRun", el).onclick = () => { el.querySelectorAll("[data-vf]").forEach(i => { S.input[i.dataset.vf] = i.value; }); S.out = K.run(Object.assign({ limit: "" }, S.input)); page(el); };
    const sv = $("#vmSave", el); if (sv) sv.onclick = () => { const n = $("#vmN", el).value.trim(), rv = $("#vmR", el).value.trim(); if (!n || !rv) { alert("Enter the analyte/method and the reviewer."); return; } const l = records(); l.push({ date: new Date().toISOString().slice(0, 10), kind: S.kind, label: K.label, name: n, protocol: $("#vmP", el).value, reviewer: rv, input: Object.assign({}, S.input), result: S.out, summary: S.out.pass === true ? "within limit" : S.out.pass === false ? "OUTSIDE limit" : "calculated" }); BTI.store.set("verifyRecords", l); BTI.audit("verify.record", K.label + " — " + n + " — " + (S.out.pass === false ? "outside limit" : "recorded")); S.out = null; page(el); };
    const js = $("#vmJson", el); if (js) js.onclick = () => BTI.util.download("verification_records.json", JSON.stringify(records(), null, 1), "application/json");
  }
  if (typeof document !== "undefined" && BTI.registerPage) BTI.registerPage("verify", "Method verification", page);
})(typeof window !== "undefined" ? window : globalThis);
