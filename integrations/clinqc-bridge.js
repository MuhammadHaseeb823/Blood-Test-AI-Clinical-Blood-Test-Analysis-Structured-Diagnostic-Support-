/* ClinQC -> Blood Test Insight bridge (read-only).  Add to ClinQC Pro:  <script src="clinqc-bridge.js"></script>
   It answers ONE question ("clinqc:status") from the origins listed below and does nothing else: no commands, no writes.
   EDIT provider() so it returns ClinQC's current QC state. Everything else can stay as it is. See docs/CLINQC_INTEGRATION.md. */
(function () {
  "use strict";
  var ALLOWED = ["https://muhammadhaseeb823.github.io"];   // origins that may ask. Add http://localhost:8000 for local tests.

  /* EDIT ME: return an array, one entry per analyte + control level.
     status must be one of: "in_control", "warning", "rejected", "no_data".  Times are ISO strings, e.g. new Date().toISOString().
     points = recent control results [{ts, value}] (oldest first, up to 2000) with mean and sd, so Blood Test Insight can redraw the chart. */
  function provider() {
    return [
      /* example shape (delete when wired to your data):
      { name: "Haemoglobin", code: "HGB", instrument: "Analyser 1", level: "Normal", lot: "L123", reagentLot: "R45",
        calibration: { date: "2026-12-01", status: "ok" }, status: "in_control", rules: [], lastRun: "2026-12-06T08:10:00Z",
        mean: 14.0, sd: 0.3, points: [{ ts: "2026-12-05T08:00:00Z", value: 14.1 }, { ts: "2026-12-06T08:10:00Z", value: 13.9 }] } */
    ];
  }

  window.addEventListener("message", function (e) {
    if (ALLOWED.indexOf(e.origin) < 0) return;                       // ignore everyone else
    var m = e.data;
    if (!m || m.source !== "bti" || m.type !== "clinqc:status" || m.version !== 1) return;
    var list = []; try { list = provider() || []; } catch (err) { list = []; }
    e.source.postMessage({ source: "clinqc-bridge", type: "clinqc:status", id: m.id, version: 1,
      generated: new Date().toISOString(), analytes: list }, e.origin);
  });
})();
