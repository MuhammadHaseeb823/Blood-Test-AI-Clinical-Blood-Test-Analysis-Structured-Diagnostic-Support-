/* Reference library + automatic age/sex/pregnancy profile selection.
   IMPORTANT: the seeded intervals are illustrative textbook-style defaults, NOT a validated source.
   Laboratories should load their own validated intervals (Reference library → import) before real use. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  BTI.PROFILES = {
    neonate: "Neonatal (0–28 days)", infant: "Infant (29 days – <1 year)", paediatric: "Paediatric (1 – <12 years)",
    adolescent_m: "Adolescent male (12 – <18 y)", adolescent_f: "Adolescent female (12 – <18 y)", adolescent_u: "Adolescent (sex not given)",
    adult_m: "Adult male", adult_f: "Adult female", adult_u: "Adult (sex not given)", pregnant: "Pregnancy (adult)"
  };
  const FALLBACK = { adolescent_m: ["adult_m"], adolescent_f: ["adult_f"], adolescent_u: ["adult_u"], pregnant: ["adult_f"], neonate: [], infant: [], paediatric: [] };
  const ADULT_FALLBACK_FOR_PAED = { neonate: "adult_u", infant: "adult_u", paediatric: "adult_u" };

  /* ---- age bands (editable in Administration) ---- */
  /* upper bounds are exclusive: neonate <29 d (0–28 d), infant <1 y, paediatric <12 y, adolescent <18 y */
  const DEFAULT_BANDS = [{ id: "neonate", maxDays: 29 }, { id: "infant", maxDays: 365.25 }, { id: "paediatric", maxDays: 365.25 * 12 }, { id: "adolescent", maxDays: 365.25 * 18 }];
  BTI.refs = { ready: false };
  const R = BTI.refs;
  R.bands = () => BTI.store.get("ageBands", DEFAULT_BANDS);

  R.ageToDays = function (value, unit) {
    if (!Number.isFinite(value) || value < 0) return null;
    return unit === "days" ? value : unit === "months" ? value * 30.4375 : value * 365.25;
  };
  R.daysToYears = d => d == null ? null : d / 365.25;

  /* ---- profile detection ---- */
  R.detect = function (o) {
    const days = o.ageDays, sex = o.sex || "", out = { id: "adult_u", auto: true, why: [] };
    if (days == null) { out.why.push("Age not entered — adult profile assumed (sex-neutral)."); out.id = sex === "M" ? "adult_m" : sex === "F" ? "adult_f" : "adult_u"; out.assumed = true; out.warnings = ["Age missing — adult profile assumed"]; if (!sex) out.warnings.push("Sex missing — combined interval used"); return out; }
    const band = R.bands().find(b => days < b.maxDays);
    if (!band) {
      out.id = sex === "M" ? "adult_m" : sex === "F" ? "adult_f" : "adult_u";
      if (o.pregnant && sex !== "M") { out.id = "pregnant"; out.why.push("Pregnancy recorded."); }
    } else if (band.id === "adolescent") out.id = sex === "M" ? "adolescent_m" : sex === "F" ? "adolescent_f" : "adolescent_u";
    else out.id = band.id;
    out.why.unshift(`Age ${days < 60 ? Math.round(days) + " days" : days < 730 ? (days / 30.4375).toFixed(1) + " months" : (days / 365.25).toFixed(1) + " years"}${sex ? ", sex " + sex : ""}.`);
    if (!sex && /^(adult|adolescent)/.test(out.id)) { out.why.push("Sex not given — combined interval used."); out.warnings = ["Sex missing — combined interval used"]; }
    if (o.pregnant && sex === "M") (out.warnings = out.warnings || []).push("Pregnancy ticked for a male patient — ignored");
    return out;
  };
  /* effective profile = manual override (if any) > automatic selection (if integration on) > adult default */
  R.current = function () {
    const c = BTI.ctx, ov = c.profileOverride;
    if (ov && ov.profile) return { id: ov.profile, auto: false, override: ov, why: ["Manually selected: " + (ov.reason || "no reason given")] };
    if (!BTI.integrations.on("autoRef")) return { id: null, auto: false, why: ["Automatic selection is switched off and no profile was chosen. Select a reference profile manually — until then results are shown as “not assessed” rather than assuming an adult profile."], manualNeeded: true, warnings: ["Reference profile must be selected manually"] };
    return R.detect({ ageDays: c.ageDays, sex: c.sex, pregnant: c.pregnant });
  };

  /* ---- internal (seed) library ---- */
  const IDS = ["hb", "rbc", "hct", "mcv", "mch", "mchc", "rdw", "wbc", "plt", "neu", "lym"];
  const SEED = {
    neonate: [[13.5, 21.5], [3.9, 5.9], [0.42, 0.65], [98, 118], [30, 37], [30, 36], [14.5, 20], [9, 30], [150, 450], [6, 26], [2, 11]],
    infant: [[9.5, 13.5], [3.1, 4.5], [0.29, 0.41], [70, 100], [24, 33], [31, 36], [11.5, 16], [6, 17.5], [150, 450], [1, 8.5], [4, 13.5]],
    paediatric: [[11.5, 14.5], [3.9, 5.3], [0.34, 0.43], [75, 92], [24, 30], [32, 36], [11.5, 14.5], [4.5, 15.5], [150, 450], [1.5, 8.5], [1.5, 7]],
    adolescent_m: [[13, 16], [4.5, 5.3], [0.37, 0.49], [78, 98], [25, 35], [31, 37], [11.5, 14.5], [4.5, 13.5], [150, 450], [1.8, 8], [1.2, 5.2]],
    adolescent_f: [[12, 16], [4.1, 5.1], [0.36, 0.46], [78, 98], [25, 35], [31, 37], [11.5, 14.5], [4.5, 13.5], [150, 450], [1.8, 8], [1.2, 5.2]]
  };
  const SEED_SRC = { name: "Internal defaults (illustrative, not validated)", source: "Illustrative defaults: adult values from the app's built-in table; paediatric/adolescent values are approximate textbook-style intervals. Not a validated source — replace with your laboratory's validated intervals.", year: 2026, lab: "—", effective: "2026-01-01", review: "2027-01-01", validated: false, population: "Generic adult/paediatric, unspecified method", specimen: "EDTA whole blood (CBC)" };

  function internalEntries() {
    const E = [];
    BTI.PARAMS.forEach(p => {
      if (p.id === "esr") return; /* ESR keeps its age/sex-adjusted formula (handled in lookup) */
      if (p.M && p.F) { E.push({ param: p.id, profile: "adult_m", lo: p.M[0], hi: p.M[1] }, { param: p.id, profile: "adult_f", lo: p.F[0], hi: p.F[1] }, { param: p.id, profile: "adult_u", lo: Math.min(p.M[0], p.F[0]), hi: Math.max(p.M[1], p.F[1]) }); }
      else if (p.r) E.push({ param: p.id, profile: "adult_m", lo: p.r[0], hi: p.r[1] }, { param: p.id, profile: "adult_f", lo: p.r[0], hi: p.r[1] }, { param: p.id, profile: "adult_u", lo: p.r[0], hi: p.r[1] });
    });
    Object.keys(SEED).forEach(prof => SEED[prof].forEach((r, i) => E.push({ param: IDS[i], profile: prof, lo: r[0], hi: r[1] })));
    IDS.forEach((id, i) => { const m = SEED.adolescent_m[i], f = SEED.adolescent_f[i]; E.push({ param: id, profile: "adolescent_u", lo: Math.min(m[0], f[0]), hi: Math.max(m[1], f[1]) }); });
    /* pregnancy: lower Hb limit by trimester (WHO/CDC-style cut-offs), other tests fall back to adult female */
    E.push({ param: "hb", profile: "pregnant", lo: 11.0, hi: 16, note: "trimester 1 & 3" }, { param: "hb", profile: "pregnant:2", lo: 10.5, hi: 16, note: "trimester 2" });
    return E;
  }
  R.internalSet = () => Object.assign({ id: "internal", entries: internalEntries() }, SEED_SRC);

  /* ---- user sets ---- */
  R.userSets = () => BTI.store.get("refSets", []);
  R.saveUserSets = s => BTI.store.set("refSets", s);
  R.activeSetId = () => (BTI.settings.refs || {}).activeSet || "internal";
  R.activeSet = () => { const id = R.activeSetId(); return id === "internal" ? null : R.userSets().find(s => s.id === id) || null; };

  /* ---- lookup: returns {range,[lo,hi], source, profile, fallback:boolean, set:id} or null ---- */
  let cache = null;
  const internalIndex = () => { if (!cache) { cache = {}; internalEntries().forEach(e => { cache[e.param + "|" + e.profile] = e; }); } return cache; };
  R.invalidate = () => { cache = null; };

  function find(entries, param, profile) { return entries.find(e => e.param === param && e.profile === profile); }

  R.lookup = function (p, sex, age, over) {
    const prof = R.current(), cur = BTI.ctx;
    if (!prof.id) return null; /* no profile chosen while automatic selection is off → "not assessed" */
    /* explicit user override (Settings → ranges) wins for adult profiles */
    if (over && over[p.id] && /^(adult|pregnant)/.test(prof.id)) { const r = BTI.legacyRange(p, sex, age, over); return { range: r, source: "Custom range (Settings)", profile: prof.id, fallback: false, set: "custom" }; }
    const tryProfiles = [prof.id].concat(FALLBACK[prof.id] || []);
    const pregKey = prof.id === "pregnant" && cur.trimester === 2 ? "pregnant:2" : null;
    const ext = R.activeSet(), internalOn = BTI.integrations.on("refLibrary");
    const tries = [];
    if (ext) tries.push({ entries: ext.entries, src: `${ext.name}${ext.source ? " — " + ext.source : ""}${ext.version ? " (v" + ext.version + ")" : ""}${ext.validated === "yes" ? "" : " [not marked as laboratory-validated]"}`, set: ext.id });
    if (internalOn) tries.push({ entries: Object.values(internalIndex()), src: SEED_SRC.name, set: "internal" });
    for (const t of tries) {
      for (let i = 0; i < tryProfiles.length; i++) {
        const pr = tryProfiles[i], e = (i === 0 && pregKey && find(t.entries, p.id, pregKey)) || find(t.entries, p.id, pr);
        if (e) return { range: [e.lo, e.hi], source: t.src, profile: pr, fallback: i > 0 || (!!ext && t.set !== ext.id), set: t.set, note: e.note };
      }
    }
    /* paediatric profiles with no age-specific interval for this test: adult interval, clearly flagged */
    if (ADULT_FALLBACK_FOR_PAED[prof.id]) {
      for (const t of tries) { const e = find(t.entries, p.id, "adult_u"); if (e) return { range: [e.lo, e.hi], source: t.src + " (ADULT interval — no age-specific interval available)", profile: "adult_u", fallback: true, ageMismatch: true, set: t.set }; }
    }
    if (p.id === "esr" && internalOn) return { range: BTI.legacyRange(p, sex, age, over), source: SEED_SRC.name + " (age/sex adjusted formula)", profile: prof.id, fallback: false, set: "internal" };
    return null;
  };

  /* sources actually used for an analysis (for display + reproducibility) */
  R.sourcesUsed = function (sex, age) {
    const out = {}; BTI.PARAMS.forEach(p => { const x = R.lookup(p, sex, age, BTI.settings.ranges); if (x) { const k = x.source + (x.ageMismatch ? " ⚠" : ""); (out[k] = out[k] || []).push(p.n); } });
    return out;
  };

  /* ---- CSV import of a lab-specific table: parameter,profile,lower,upper[,unit] ---- */
  R.parseTable = function (text) {
    const rows = (BTI.ml && BTI.ml.parseCSV ? BTI.ml.parseCSV(text) : text.split(/\r?\n/).map(l => l.split(",")));
    if (rows.length < 2) throw new Error("The table needs a header row and at least one data row.");
    const head = rows[0].map(h => h.toLowerCase().replace(/[^a-z]/g, ""));
    const col = (...names) => head.findIndex(h => names.includes(h));
    const cP = col("parameter", "test", "analyte"), cProf = col("profile", "population", "group"), cLo = col("lower", "low", "min", "lowerlimit"), cHi = col("upper", "high", "max", "upperlimit"), cU = col("unit", "units"), cN = col("citation", "source", "reference", "note", "notes");
    if (cP < 0 || cLo < 0 || cHi < 0) throw new Error("Columns required: parameter, lower, upper (profile and unit optional).");
    const entries = [], bad = [];
    rows.slice(1).forEach((r, i) => {
      const raw = String(r[cP] || "").trim(), n = raw.toLowerCase().replace(/[^a-z0-9%#]/g, "");
      const p = BTI.PARAMS.find(p => p.id === raw.toLowerCase() || p.alias.includes(n) || p.n.toLowerCase().replace(/[^a-z0-9%#]/g, "") === n);
      let lo = parseFloat(r[cLo]), hi = parseFloat(r[cHi]);
      if (!p || !Number.isFinite(lo) || !Number.isFinite(hi) || lo >= hi) { bad.push(`Row ${i + 2}: ${raw || "(blank)"} not imported`); return; }
      if (cU >= 0 && r[cU]) { const lab = BTI.units.recognise(p.id, r[cU]); if (!lab) { bad.push(`Row ${i + 2}: unit “${r[cU]}” not recognised for ${p.n}`); return; } lo = BTI.units.toInternal(p.id, lo, lab); hi = BTI.units.toInternal(p.id, hi, lab); }
      let prof = cProf >= 0 ? String(r[cProf] || "").trim().toLowerCase().replace(/[\s-]+/g, "_") : "adult_u";
      const alias = { adult: "adult_u", male: "adult_m", female: "adult_f", child: "paediatric", children: "paediatric", paediatric: "paediatric", pediatric: "paediatric", neonatal: "neonate", newborn: "neonate", adult_male: "adult_m", adult_female: "adult_f", adolescent: "adolescent_u", pregnancy: "pregnant" };
      prof = alias[prof] || prof; if (!BTI.PROFILES[prof]) { bad.push(`Row ${i + 2}: profile “${r[cProf]}” unknown`); return; }
      entries.push({ param: p.id, profile: prof, lo, hi, note: cN >= 0 ? String(r[cN] || "").trim() : "" });
    });
    return { entries, bad };
  };

  R.ready = true;
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
