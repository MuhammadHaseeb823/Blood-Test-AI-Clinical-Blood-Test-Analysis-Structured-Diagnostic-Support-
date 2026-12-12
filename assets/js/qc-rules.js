/* QC failure investigation prompts (pure data and one function; no page code). */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  /* Where to look when a Westgard rule fires. Standard QC teaching: 1-3s and R-4s mainly point to random error; 2-2s, 4-1s and 10x to systematic error
     (a 1-3s can also be a large systematic shift). These are prompts for the person who owns the QC, NOT causes, and are unreviewed (QCI-01 to QCI-02 in the register). */
  BTI.QC_INVESTIGATION = {
    random: ["Control material: mixed and warmed as instructed, not expired, no bubbles or clots", "Sample or reagent handling: pipetting, probe, dispensing, short sample, carry-over", "Instrument stability: aspiration, mixing, temperature or electrical fluctuation, recent error flags", "Transcription: was the value entered or transferred correctly?"],
    systematic: ["Calibration: date of last calibration, calibrator lot, any recent re-calibration", "Reagent: new lot or bottle opened, reagent age and storage", "Control material: new lot, deterioration or a wrong target mean", "Instrument: recent maintenance, parts changed, temperature or optics drift", "Recent change: operator, procedure, software or environment"] };
  BTI.qcInvestigate = function (rules) {
    const r = (rules || []).filter(x => x !== "1-2s"), random = r.some(x => x === "1-3s" || x === "R-4s"), sys = r.some(x => x === "2-2s" || x === "4-1s" || x === "10x");
    if (!r.length) return { type: (rules || []).length ? "warning only" : "none", areas: [], note: (rules || []).length ? "A 1-2s warning alone is not a rejection; check the next points." : "" };
    const type = random && sys ? "random and systematic signals" : random ? "mainly random error" : "systematic error";
    return { type, rules: r, areas: (random ? BTI.QC_INVESTIGATION.random : []).concat(sys || r.indexOf("1-3s") >= 0 ? BTI.QC_INVESTIGATION.systematic : []).filter((v, i, a) => a.indexOf(v) === i),
      note: "These are areas to check, not causes. The rule pattern cannot say what went wrong; follow your laboratory's QC procedure." };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
