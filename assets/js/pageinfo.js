/* Hover / focus / tap "i" icon next to each page title: what the page is for and what to keep in mind. */
(function (root) {
  "use strict";
  const I = {
    home: ["The starting point: a short tour, the example case and shortcuts into the main pages.", "Everything here is for research and education."],
    dashboard: ["A summary of the analyses saved in this browser: counts, abnormal rate, critical flags, what is waiting for review and which engines are on.", "Click any tile or card title to open the page behind it. The numbers only reflect cases saved on this device."],
    input: ["Enter or paste one patient's blood results, add clinical context and a blood film note, then run the analysis.", "Values stay in this browser unless you connect an AI service or a middleware server."],
    import: ["Load many results at once from CSV, Excel, JSON or FHIR files and map their columns.", "Check the column mapping and units before you import. Nothing is clinically verified."],
    results: ["The analysis of the current case: findings from the rule engines, patterns, calculated indices, evidence and suggested next steps. The second tab holds the Clinical explanations.", "Findings are decision support for a professional to check. They are not a diagnosis."],
    explain: ["Searchable educational notes on each pattern the engine can raise.", "Research and education only."],
    fusion: ["Brings every engine, the manual morphology, AI and ML findings into one view, with contradictions and missing information.", "Several engines reading the same number are not counted as independent evidence."],
    aiinterp: ["An optional written interpretation from an AI service you connect, checked against the supplied data.", "Off by default. AI text can be wrong; it never replaces a professional."],
    compare: ["Compares two analyses of the same person side by side.", "A difference is only meaningful relative to normal biological and analytical variation."],
    trends: ["Shows how results change over time for one patient, with reference-change and delta checks.", "Needs at least two saved analyses for the same patient."],
    records: ["Patients and saved cases kept in this browser, with search, favourites and export.", "Browser storage is not a secure patient database."],
    morph: ["Record the cells you see on a blood film by hand, with counts and notes.", "Manual morphology, AI morphology and the Blood film pipeline are the three tabs of the Morphology group."],
    aimorph: ["A model suggests a candidate label for one cropped cell; a person confirms or rejects it.", "Research only. Models failed some outside tests. See Trained models."],
    film: ["Finds the cells in one whole blood-film image and labels them in bulk with a trained model.", "Counts are candidate labels, not a differential count and not a diagnosis."],
    gallery: ["A gallery of blood film pictures you saved or that come from open datasets, with their sources.", "Check each picture's licence before reusing it."],
    qc: ["Quality control: Levey-Jennings charts, Westgard rules and prompts for what to investigate.", "The prompts are areas to check, not proven causes."],
    clinqc: ["Exchange control data with the ClinQC Pro companion app.", "Read-only link by file; not a live instrument connection."],
    analyzers: ["Set up analyser profiles and test how an HL7 message would be read.", "Live instrument links need a separate gateway service."],
    verify: ["Method verification: compare methods, check precision and bias, with Bland-Altman style summaries.", "Statistical help for a laboratory's own verification; it does not accredit a method."],
    converter: ["Convert results between common units.", "Check the conversion factor for the analyte before you rely on it."],
    dictionary: ["Map the test names your analyser or LIS uses onto the names this app understands.", "A wrong mapping changes the analysis, so check each alias."],
    labprofiles: ["Reference-range profiles for a laboratory, age and sex.", "The built-in ranges are illustrative. Use your own laboratory's ranges."],
    models: ["The trained image models with their cards: test results, limits and training data.", "Research only. Not validated for clinical use."],
    benchmark: ["How each model did on outside datasets that were never used for training.", "Outside results matter more than the model's own test score."],
    train: ["Bring a dataset, train a lightweight model in your browser or export data for outside training.", "An experimental second opinion; it never replaces the rule engines."],
    research: ["The research centre: dataset register, annotations and the plans fixed before each experiment.", "Dataset licences and ethics readings are not legal advice."],
    readers: ["Compare how different readers, or a reader and a model, labelled the same cells (agreement statistics).", "Agreement is not the same as being correct."],
    experiments: ["A log of experiments with settings, results and figures.", "Keeps negative results visible."],
    evidence: ["The evidence register: which statements in the app have a source and whether anyone has reviewed them.", "Entries marked unreviewed have not been checked by an expert."],
    sandbox: ["Try rules, formulas and reference intervals on test values without touching saved cases.", "Nothing here is saved to a patient."],
    reports: ["Build, review and export structured reports (print, Word, Excel, CSV, JSON).", "Reports mark what was automatic, AI-written or reviewed by a person."],
    formulas: ["The formulas the app uses for calculated indices, with their sources.", "Formulas can be shown for checking; some indices are screening aids only."],
    reflib: ["A library of reference-interval sets and sources.", "Pick the set that matches your population and method."],
    admin: ["Switch features and engines on or off and set the operating profile.", "Changing these changes what the app shows to everyone using this browser."],
    settings: ["Appearance, AI services, middleware, reference ranges and data tools.", "API keys stay in this browser. Do not use real patient data with an outside AI service unless you are allowed to."],
    reference: ["Reference ranges and a glossary of terms.", "Ranges are illustrative."],
    manual: ["The full user manual.", "Use the tabs to jump between topics."],
    selftest: ["Runs the app's built-in checks in your browser.", "Passing checks mean the software behaves as written. They do not validate clinical accuracy."],
    about: ["What the app includes, its rule sources and its limits.", "Research and education platform, not a diagnostic product."]
  };
  let tip = null, cur = null;
  function ensure() { if (tip) return tip; tip = document.createElement("div"); tip.id = "pgTip"; tip.setAttribute("role", "tooltip"); tip.hidden = true; document.body.appendChild(tip); return tip; }
  function put(btn) {
    const t = ensure(), d = I[btn.dataset.pginfo]; if (!d) return; cur = btn;
    t.innerHTML = `<b>What this page is for</b><p>${d[0]}</p><b>Good to know</b><p>${d[1]}</p>`; t.hidden = false;
    const r = btn.getBoundingClientRect(), w = Math.min(340, innerWidth - 24);
    t.style.width = w + "px"; t.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left)) + "px"; t.style.top = (r.bottom + 8) + "px";
    const b = t.getBoundingClientRect(); if (b.bottom > innerHeight - 8) t.style.top = Math.max(8, r.top - b.height - 8) + "px";
  }
  function hide() { if (tip) tip.hidden = true; cur = null; }
  function decorate() {
    document.querySelectorAll("section.page").forEach(sec => {
      let hs = sec.querySelectorAll(".page-head h2, h2.card-title, .d-hero h2, .page-head h1"); if (!hs.length) { const f = sec.querySelector("h1,h2"); hs = f ? [f] : []; }
      hs.forEach(h => {
        if (h.querySelector(".pg-info")) return;
        const key = (h.closest("[data-info-key]") || {}).dataset ? h.closest("[data-info-key]").dataset.infoKey : sec.id;
        if (!I[key]) return;
        const b = document.createElement("button"); b.type = "button"; b.className = "pg-info"; b.dataset.pginfo = key; b.setAttribute("aria-label", "What this page is for"); b.textContent = "i"; h.appendChild(b);
      });
    });
  }
  document.addEventListener("mouseover", e => { const b = e.target.closest && e.target.closest(".pg-info"); if (b) put(b); });
  document.addEventListener("mouseout", e => { if (e.target.closest && e.target.closest(".pg-info")) hide(); });
  document.addEventListener("focusin", e => { if (e.target.classList && e.target.classList.contains("pg-info")) put(e.target); });
  document.addEventListener("focusout", hide);
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest(".pg-info"); if (b) { e.preventDefault(); e.stopPropagation(); cur === b ? hide() : put(b); } else hide(); }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
  let timer = null;
  const mo = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => { mo.disconnect(); decorate(); mo.observe(document.querySelector("main.container") || document.body, { childList: true, subtree: true }); }, 150); });
  function start() { decorate(); mo.observe(document.querySelector("main.container") || document.body, { childList: true, subtree: true }); }
  (root.BTI || (root.BTI = {})).pageInfo = I;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
