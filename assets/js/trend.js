/* Longitudinal analysis of a patient's repeated results: slope, change versus the reference change value (RCV),
   and several parameters moving together. The biological variation values below are ILLUSTRATIVE defaults:
   replace them with values for your own method and population before relying on any "meaningful change" label. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  /* id: [analytical CV %, within-person biological CV %] */
  BTI.TREND_CV = { hb: [1.5, 2.8], rbc: [1.5, 3.2], hct: [1.5, 2.7], mcv: [0.8, 1.3], mch: [1.0, 1.4], rdw: [1.5, 3.5], wbc: [2.5, 11], neu: [3.5, 15], lym: [3.5, 11], plt: [4.0, 9.1], mpv: [2.0, 4.5], ferr: [5, 14], crp: [5, 40] };
  BTI.TREND_CV_NOTE = "Illustrative values, not from your laboratory. Verify against a biological-variation source and your own imprecision data.";

  const DAY = 864e5;
  /* series: [{t: ms timestamp, v: number}] sorted or not */
  BTI.trendOf = function (id, series, cvs) {
    const s = series.filter(p => isFinite(p.v) && isFinite(p.t)).sort((a, b) => a.t - b.t); if (s.length < 2) return { id, n: s.length, enough: false };
    const cv = (cvs || BTI.TREND_CV)[id], first = s[0], last = s[s.length - 1], pc = first.v ? (last.v - first.v) / Math.abs(first.v) * 100 : null;
    const step = s.length > 1 ? (s[s.length - 1].v - s[s.length - 2].v) : 0, prev = s[s.length - 2].v, stepPct = prev ? step / Math.abs(prev) * 100 : null;
    const slopeDay = BTI.stats.slope(s.map(p => p.t / DAY), s.map(p => p.v));
    const rcv = cv ? BTI.stats.rcv(cv[0], cv[1]) : null;
    const rl = cv ? BTI.stats.rcvLog(cv[0], cv[1]) : null;
    const sdW = cv ? s[0].v * Math.sqrt(cv[0] * cv[0] + cv[1] * cv[1]) / 100 : null, cp = sdW && s.length >= 6 ? BTI.stats.cusumShift(s.map(p => p.v), sdW, 3) : null;
    return { id, n: s.length, enough: true, first, last, percentChange: pc, lastStepPercent: stepPct, slopePerDay: slopeDay, rcvPercent: rcv,
      lastChangeExceedsRcv: rcv != null && stepPct != null ? Math.abs(stepPct) > rcv : null,
      rcvUpPercent: rl ? rl.up : null, rcvDownPercent: rl ? rl.down : null,
      lastChangeExceedsRcvDirectional: rl && stepPct != null ? (stepPct > 0 ? stepPct > rl.up : stepPct < rl.down) : null,
      shift: cp ? { at: s[cp.index].t, index: cp.index, direction: cp.direction, baseline: cp.baseline } : null,
      direction: Math.abs(pc || 0) < 1e-9 ? "flat" : pc > 0 ? "rising" : "falling" };
  };
  /* many parameters: which ones moved beyond RCV in the same direction as time goes on */
  BTI.trendReport = function (seriesById, cvs) {
    const items = Object.keys(seriesById).map(id => BTI.trendOf(id, seriesById[id], cvs)).filter(x => x.enough);
    const moved = items.filter(x => x.lastChangeExceedsRcv);
    return { items, moved: moved.map(x => x.id), together: moved.length >= 2,
      note: "A change beyond the reference change value means it is larger than expected from measurement and day-to-day variation. It does not say why it changed. " + BTI.TREND_CV_NOTE };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
