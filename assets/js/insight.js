/* Pattern-evidence engine: flags, derived indices, data-quality checks, alerts,
   weighted pattern matching and per-system overview. Transparent and rule-based. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const { fmt } = BTI;

  /* short-id view of the data object (engine uses short ids, app/JSON use original keys) */
  BTI.toShort = d => { const v = {}; BTI.PARAMS.forEach(p => { if (BTI.valid(d[p.key])) v[p.id] = d[p.key]; }); return v; };

  BTI.analyse = function (d, opts) {
    opts = opts || {};
    const v = BTI.toShort(d), sex = d.gender || "", age = BTI.valid(d.age) ? d.age : null;
    const over = opts.ranges || BTI.settings.ranges;
    const m = ((d.clinical_details || "") + " " + (opts.extraMorph || "")).toLowerCase();
    const has = id => v[id] != null;
    const flag = {}, rng = {};
    const refInfo = {};
    BTI.PARAMS.forEach(p => {
      const r = BTI.getRange(p, sex, age, over); rng[p.id] = r;
      refInfo[p.id] = BTI.refs && BTI.refs.ready ? BTI.refs.lookup(p, sex, age, over) : null;
      if (has(p.id)) flag[p.id] = !r ? "na" : v[p.id] < r[0] ? "low" : v[p.id] > r[1] ? "high" : "normal";
    });
    const L = id => flag[id] === "low", H = id => flag[id] === "high", N = id => flag[id] === "normal";
    const re = x => x.test(m);
    const mk = {
      pencil: re(/pencil|hypochrom/), target: re(/target/), toxic: re(/toxic|vacuol|d[oö]hle/), leftshift: re(/left shift|myelocyt|band/),
      sphero: re(/spherocyt/), schisto: re(/schistocyt|fragment|helmet/), polychr: re(/polychromas|bite cell|blister/),
      rouleaux: re(/rouleaux/), clump: re(/clump/), macroov: re(/macro-?ovalocyt|hypersegment/), reactive: re(/reactive|atypical lymph/),
      blast: re(/\bblasts?\b|auer rod/), malaria: re(/malaria|plasmodium|parasit/), travel: re(/travel|returned from|endemic/), fever: re(/fever|febrile/), stipple: re(/stippling/)
    };

    /* ----- derived indices (from the formula engine; measured vs calculated stay distinct) ----- */
    const fr = BTI.formulas ? BTI.formulas.run(d, { nrbc100: opts.nrbc100 }) : { values: {}, rows: [] };
    const dv = Object.assign({}, fr.values);
    const mentzerLow = dv.mentzer != null && dv.mentzer < 13, mentzerHigh = dv.mentzer != null && dv.mentzer > 13;
    const cytopenias = [L("hb"), L("neu") || L("wbc"), L("plt")].filter(Boolean).length;

    /* ----- data quality ----- */
    const q = [];
    BTI.PARAMS.forEach(p => { if (has(p.id) && (v[p.id] < p.pl[0] || v[p.id] > p.pl[1])) q.push(`${p.n} = ${fmt(v[p.id])} ${p.u} is outside the usual plausible range — check the value and unit.`); });
    if (has("hb") && v.hb > 30) q.push("Hb looks like g/L rather than g/dL — divide by 10 if so.");
    if (has("hct") && v.hct > 1.2) q.push("HCT looks like a percentage — enter as L/L (e.g. 0.42).");
    if (has("hb") && has("hct") && Math.abs(v.hct * 100 - 3 * v.hb) > 4) q.push("Hb and HCT don't fit the usual “rule of three” (HCT% ≈ 3 × Hb). Possible entry error or unusual red cells.");
    if (dv.mcvC != null && has("mcv") && Math.abs(dv.mcvC - v.mcv) / v.mcv > 0.06) q.push(`Reported MCV (${fmt(v.mcv)}) differs from HCT ÷ RBC (${fmt(dv.mcvC)}).`);
    if (dv.mchC != null && has("mch") && Math.abs(dv.mchC - v.mch) > 1.5) q.push(`Reported MCH (${fmt(v.mch)}) differs from Hb ÷ RBC (${fmt(dv.mchC)}).`);
    if (dv.mchcC != null && has("mchc") && Math.abs(dv.mchcC - v.mchc) > 1.8) q.push(`Reported MCHC (${fmt(v.mchc)}) differs from Hb ÷ HCT (${fmt(dv.mchcC)}).`);
    if (["neup", "lymp", "monp", "eosp", "basp"].every(has)) { const s = v.neup + v.lymp + v.monp + v.eosp + v.basp; if (Math.abs(s - 100) > 3) q.push(`Differential percentages add up to ${fmt(s)}%, not ~100%.`); }
    [["neu", "neup"], ["lym", "lymp"], ["mon", "monp"], ["eos", "eosp"], ["bas", "basp"]].forEach(([a, b]) => {
      if (has("wbc") && has(a) && has(b)) { const e = v.wbc * v[b] / 100; if (Math.abs(e - v[a]) > 0.15 + 0.12 * e) q.push(`${BTI.BY_ID[a].n} (${fmt(v[a])}) doesn't match WBC × % (${fmt(e)}).`); }
    });
    if (has("plt") && L("plt") && mk.clump) q.push("Low platelets with clumps noted: consider artefact — repeat in a citrate tube before acting on the number.");
    if (has("ferr") && (H("crp") || H("esr"))) q.push("Ferritin is an acute-phase protein: it can look normal or high during inflammation even when iron stores are low.");

    /* ----- alerts ----- */
    const alerts = [], CR = Object.assign({ hbLow: 7, hbHigh: 20, wbcLow: 1, wbcHigh: 30, neuSevere: 0.5, neuModerate: 1, pltVeryLow: 30, pltLow: 50, pltHigh: 1000 }, (BTI.settings.config || {}).critical);
    const A = (sev, t, why) => alerts.push({ sev, t, why });
    if (has("hb") && v.hb < CR.hbLow) A("crit", `Very low haemoglobin (${fmt(v.hb)} g/dL)`, "Commonly used alert threshold — same-day clinical review is usually advised.");
    if (has("hb") && v.hb > CR.hbHigh) A("crit", `Very high haemoglobin (${fmt(v.hb)} g/dL)`, "Check for sample or unit error; prompt clinical review.");
    if (has("wbc") && (v.wbc < CR.wbcLow || v.wbc > CR.wbcHigh)) A("crit", `Marked WBC abnormality (${fmt(v.wbc)} ×10⁹/L)`, "Often triggers urgent laboratory/clinical contact.");
    if (has("neu") && v.neu < CR.neuSevere) A("crit", `Severe neutropenia (${fmt(v.neu)} ×10⁹/L)`, "If feverish or unwell, urgent assessment is generally recommended.");
    else if (has("neu") && v.neu < CR.neuModerate) A("warn", `Moderate neutropenia (${fmt(v.neu)} ×10⁹/L)`, "Infection risk is increased; clinician review advised.");
    if (has("plt") && v.plt < CR.pltVeryLow) A("crit", `Very low platelets (${fmt(v.plt)} ×10⁹/L)`, "Bleeding risk; urgent review usually advised (after excluding clumping artefact).");
    else if (has("plt") && v.plt < CR.pltLow) A("warn", `Low platelets (${fmt(v.plt)} ×10⁹/L)`, "Clinician review advised.");
    if (has("plt") && v.plt > CR.pltHigh) A("crit", `Very high platelets (${fmt(v.plt)} ×10⁹/L)`, "Prompt clinical review is usually advised.");
    if (dv.cca != null && (dv.cca > 3 || dv.cca < 1.8)) A("crit", `Corrected calcium ${fmt(dv.cca)} mmol/L`, "Marked calcium abnormality — same-day review is usual.");
    else if (dv.cca != null && dv.cca > 2.6) A("warn", `Corrected calcium mildly raised (${fmt(dv.cca)} mmol/L)`, "Repeat and clinical correlation advised.");
    if (dv.egfr != null && dv.egfr < 30) A("warn", `eGFR ${fmt(dv.egfr)} mL/min/1.73m²`, "Substantially reduced estimated kidney function.");
    if (mk.malaria) A("crit", "Malaria parasites mentioned", "Suspected or confirmed malaria needs urgent same-day specialist handling.");
    else if (mk.travel && mk.fever) A("crit", "Fever after travel", "Malaria and other travel-related infections need urgent assessment, regardless of the blood count.");
    if (mk.blast) A("crit", "Blasts mentioned on the film", "Urgent haematology review is normally arranged.");
    if (cytopenias === 3) A("warn", "Pancytopenia-type picture (low Hb, WBC/neutrophils and platelets)", "Warrants prompt clinician review and further work-up.");

    /* ----- weighted patterns ----- */
    const C = (n, f, t, w, s) => ({ n, f, t, w, s: s || "for" });
    const pats = [
      { id: "iron", title: "Iron-restricted red-cell pattern (e.g. iron deficiency)", a: () => L("ferr") || L("mcv") || (L("hb") && L("mch")),
        c: [C(["hb"], () => L("hb"), "Low haemoglobin", 1.5), C(["mcv"], () => L("mcv"), "Low MCV (microcytosis)", 2), C(["mch"], () => L("mch"), "Low MCH", 1.5),
          C(["ferr"], () => L("ferr"), "Low ferritin", 3.5), C(["iron"], () => L("iron"), "Low serum iron", 1), C(["tibc"], () => H("tibc"), "High TIBC", 1),
          C(["iron", "tibc"], () => dv.tsat < 16, "Transferrin saturation below ~16%", 1.5), C(["rdw"], () => H("rdw"), "Raised RDW (mixed cell sizes)", 1),
          C(["mcv", "rbc"], () => mentzerHigh, "Mentzer index above 13", 1), C(["plt"], () => H("plt"), "Reactive thrombocytosis", .5), C([], () => mk.pencil, "Pencil/hypochromic cells on film", 1.5),
          C(["ferr"], () => N("ferr") || H("ferr"), "Ferritin normal/high (argues against, though inflammation can mask low stores)", 2, "against"),
          C(["mcv", "rbc"], () => dv.mentzer < 11.5, "Mentzer index well below 13 (favours a trait-type cause)", 1.5, "against")],
        steps: ["Confirm iron status with ferritin ± iron/TIBC (interpret ferritin alongside CRP).", "Discuss possible causes with a clinician — blood loss, diet/absorption, pregnancy — and whether GI assessment is needed in adults.", "Repeat FBC after any treatment to check response."] },
      { id: "thal", title: "Microcytosis with high red-cell count (trait-type pattern)", a: () => L("mcv") && mentzerLow,
        c: [C(["mcv"], () => L("mcv"), "Low MCV", 2), C(["mcv", "rbc"], () => mentzerLow, "Mentzer index below 13", 2.5), C(["rbc"], () => H("rbc") || (sex === "F" ? v.rbc > 4.8 : v.rbc > 5.2), "Relatively high RBC for the degree of anaemia", 1.5),
          C(["rdw"], () => N("rdw"), "Normal RDW (uniform small cells)", 1), C(["ferr"], () => !L("ferr"), "Ferritin not low", 1.5), C(["hb"], () => v.hb >= 9, "Only mild or no anaemia", .5), C([], () => mk.target || mk.stipple, "Target cells / basophilic stippling", 1),
          C(["ferr"], () => L("ferr"), "Low ferritin (iron deficiency more likely; can coexist)", 2, "against")],
        steps: ["Establish iron status first — iron deficiency can mimic or coexist.", "If microcytosis persists with normal iron, haemoglobinopathy screening (HPLC / electrophoresis) is the usual next step.", "Family history and ethnic background help guide testing."] },
      { id: "b12", title: "Macrocytic pattern (B12 / folate and other causes)", a: () => H("mcv") || L("b12") || L("fol"),
        c: [C(["mcv"], () => H("mcv"), "Raised MCV", 3), C(["b12"], () => L("b12"), "Low vitamin B12", 3), C(["fol"], () => L("fol"), "Low folate", 2.5), C(["hb"], () => L("hb"), "Anaemia", 1),
          C(["plt"], () => L("plt"), "Low platelets", 1), C(["neu"], () => L("neu"), "Low neutrophils", 1), C([], () => mk.macroov, "Macro-ovalocytes / hypersegmented neutrophils", 2.5), C(["rdw"], () => H("rdw"), "Raised RDW", .7)],
        steps: ["Check B12 and folate (and consider active B12 / methylmalonic acid if borderline).", "Review alcohol, medicines (e.g. methotrexate, hydroxycarbamide), thyroid and liver tests, and reticulocytes.", "If B12/folate are normal and macrocytosis persists, haematology advice may be considered."] },
      { id: "acd", title: "Anaemia with inflammation pattern", a: () => L("hb") && (H("crp") || H("esr")),
        c: [C(["hb"], () => L("hb"), "Anaemia", 2), C(["crp"], () => H("crp"), "Raised CRP", 2), C(["esr"], () => H("esr"), "Raised ESR", 1), C(["ferr"], () => N("ferr") || H("ferr"), "Normal/high ferritin", 2),
          C(["iron"], () => L("iron"), "Low serum iron", 1.5), C(["tibc"], () => L("tibc") || N("tibc"), "TIBC low or normal", 1.5), C(["mcv"], () => N("mcv") || L("mcv"), "Normal or low MCV", 1),
          C(["ferr"], () => L("ferr"), "Low ferritin (suggests true iron deficiency)", 2.5, "against")],
        steps: ["Look for the underlying inflammatory, infective or chronic condition with a clinician.", "Ferritin + transferrin saturation help separate this from true iron deficiency (they can coexist).", "Trend CRP/ESR and repeat the FBC."] },
      { id: "haem", title: "Possible increased red-cell breakdown (haemolysis-type pattern)", a: () => L("hb") && (H("bili") || H("ldh") || mk.sphero || mk.schisto || mk.polychr),
        c: [C(["hb"], () => L("hb"), "Anaemia", 2), C(["bili"], () => H("bili"), "Raised bilirubin", 2), C(["ldh"], () => H("ldh"), "Raised LDH", 2), C(["rdw"], () => H("rdw"), "Raised RDW", .7),
          C(["mcv"], () => N("mcv") || H("mcv"), "Normal/raised MCV (reticulocytes are large)", .5), C([], () => mk.sphero || mk.schisto || mk.polychr, "Spherocytes / fragments / polychromasia on film", 2.5)],
        steps: ["Reticulocyte count, direct antiglobulin test (DAT) and haptoglobin are the usual first-line tests.", "Split bilirubin (unconjugated vs conjugated) and review the film.", "Consider medicines, recent infection and family history."] },
      { id: "inf", title: "Neutrophil-predominant inflammatory / infective pattern", a: () => H("neu") || (H("crp") && H("wbc")),
        c: [C(["neu"], () => H("neu"), "Neutrophilia", 3), C(["crp"], () => H("crp"), "Raised CRP", 2), C(["wbc"], () => H("wbc"), "Raised WBC", 1), C(["esr"], () => H("esr"), "Raised ESR", 1),
          C(["neu", "lym"], () => dv.nlr > 5, "High neutrophil:lymphocyte ratio (>5)", 1), C([], () => mk.toxic || mk.leftshift, "Toxic changes / left shift on film", 2), C(["crp"], () => N("crp"), "Normal CRP (less supportive)", 1.5, "against")],
        steps: ["Correlate with symptoms, examination and cultures as clinically indicated.", "Other causes of neutrophilia include steroids, smoking, stress and pregnancy.", "Repeat FBC and CRP to follow the trend; persistent unexplained neutrophilia may merit review."] },
      { id: "neutropenia", title: "Neutropenia pattern", a: () => L("neu"),
        c: [C(["neu"], () => L("neu"), "Low neutrophil count", 4), C(["wbc"], () => L("wbc"), "Low total WBC", 1), C(["b12"], () => L("b12"), "Low B12 (a correctable cause)", 1), C(["plt"], () => L("plt"), "Low platelets too (multi-lineage)", 1.5), C(["hb"], () => L("hb"), "Anaemia too (multi-lineage)", 1.5)],
        steps: ["Repeat to confirm; compare with older results (some people have benign ethnic neutropenia).", "Review medicines, recent viral illness, B12/folate.", "If the count is under 1.0 and the person has a fever or is unwell, urgent same-day advice is generally recommended."] },
      { id: "lymph", title: "Lymphocytosis pattern", a: () => H("lym"),
        c: [C(["lym"], () => H("lym"), "Raised lymphocyte count", 4), C(["wbc"], () => H("wbc"), "Raised WBC", 1), C([], () => mk.reactive, "Reactive/atypical lymphocytes on film", 2), C(["lym", "age"], () => age >= 60, "Age 60+ (persistent lymphocytosis deserves more attention)", 1)],
        steps: ["Review the film: reactive (viral) versus a monomorphic population.", "Recent viral illness is the commonest explanation; repeat in a few weeks.", "Persistent or marked lymphocytosis in older adults may justify haematology review."] },
      { id: "eos", title: "Eosinophilia pattern", a: () => H("eos") || H("eosp"),
        c: [C(["eos"], () => H("eos"), "Raised eosinophil count", 4), C(["eosp"], () => H("eosp"), "Raised eosinophil %", 1), C([], () => mk.travel, "Travel history noted (parasitic causes)", 1.5), C(["eos"], () => v.eos > 1.5, "Marked (>1.5 ×10⁹/L)", 1.5)],
        steps: ["Look for allergic/atopic disease, drug reactions and skin conditions.", "Travel or exposure history may prompt parasite testing.", "Persistent marked eosinophilia deserves clinician review."] },
      { id: "tcp", title: "Low platelet pattern", a: () => L("plt"),
        c: [C(["plt"], () => L("plt"), "Low platelet count", 4), C(["mpv"], () => H("mpv"), "Raised MPV (larger young platelets — consumption/peripheral cause)", 1), C(["hb"], () => L("hb"), "Anaemia too", 1), C(["neu"], () => L("neu"), "Low neutrophils too", 1),
          C(["b12"], () => L("b12"), "Low B12", 1), C(["alp", "bili"], () => H("alp") || H("bili"), "Liver-related abnormality", 1), C([], () => mk.clump, "Platelet clumps (possible artefact)", 1.5)],
        steps: ["If clumps are seen or the result is unexpected, repeat in a citrate tube to exclude artefact.", "Review medicines, recent infection, alcohol, pregnancy and liver disease.", "Look for bruising/bleeding symptoms; low counts with other cytopenias or a very low value need prompt review."] },
      { id: "tcs", title: "High platelet pattern", a: () => H("plt"),
        c: [C(["plt"], () => H("plt"), "Raised platelet count", 4), C(["ferr"], () => L("ferr"), "Low ferritin (iron-deficiency-related)", 1.5), C(["crp"], () => H("crp"), "Raised CRP (reactive)", 1.5), C(["esr"], () => H("esr"), "Raised ESR (reactive)", 1),
          C(["wbc"], () => H("wbc"), "Raised WBC", .7), C(["bas"], () => H("bas"), "Basophilia (would prompt marrow-type work-up)", 1.5)],
        steps: ["Most raised counts are reactive (iron deficiency, inflammation, infection, after surgery).", "Check ferritin and CRP, then repeat the FBC.", "Persistent unexplained thrombocytosis, especially with other raised counts, may justify haematology review."] },
      { id: "ery", title: "Raised red-cell mass pattern (erythrocytosis-type)", a: () => H("hb") || H("hct"),
        c: [C(["hb"], () => H("hb"), "Raised Hb", 2.5), C(["hct"], () => H("hct"), "Raised haematocrit", 2.5), C(["rbc"], () => H("rbc"), "Raised RBC", 1.5), C(["plt"], () => H("plt"), "Raised platelets", 1), C(["wbc"], () => H("wbc"), "Raised WBC", 1), C(["bas"], () => H("bas"), "Basophilia", 1)],
        steps: ["Repeat when well hydrated; dehydration, smoking, sleep apnoea and some medicines are common causes.", "Consider clinician review of oxygenation and, if persistent, further tests per local pathway.", "Raised counts across several lineages deserve haematology input."] },
      { id: "pancyt", title: "Multi-lineage low counts (pancytopenia-type)", a: () => cytopenias === 3,
        c: [C(["hb"], () => L("hb"), "Low Hb", 2), C(["wbc"], () => L("wbc") || L("neu"), "Low WBC/neutrophils", 2), C(["plt"], () => L("plt"), "Low platelets", 2), C(["b12"], () => L("b12"), "Low B12", 1.5), C(["fol"], () => L("fol"), "Low folate", 1),
          C(["mcv"], () => H("mcv"), "Raised MCV", 1), C([], () => mk.blast, "Blasts on film", 3)],
        steps: ["Prompt clinician review is generally advised.", "B12/folate, reticulocytes, liver and renal tests, and film review are common first steps.", "Medicines, infection and marrow causes are considered by the reviewing clinician."] },
      { id: "renal", title: "Reduced kidney function signal", a: () => H("creat") || H("urea") || (dv.egfr != null && dv.egfr < 60),
        c: [C(["creat"], () => H("creat"), "Raised creatinine", 3), C(["urea"], () => H("urea"), "Raised urea", 2), C(["creat", "age"], () => dv.egfr < 60, "eGFR below 60", 2), C(["uric"], () => H("uric"), "Raised uric acid", 1),
          C(["ca"], () => L("ca"), "Low calcium", 1), C(["hb"], () => L("hb"), "Anaemia (normocytic anaemia often accompanies CKD)", 1)],
        steps: ["Repeat to confirm; hydration, medicines and acute illness change creatinine.", "Urine albumin:creatinine ratio and blood pressure are the usual companion checks.", "Persistent reduction is staged using eGFR over at least 3 months."] },
      { id: "hep", title: "Cholestatic / hepatobiliary signal", a: () => H("alp") || (H("bili") && !L("hb")),
        c: [C(["alp"], () => H("alp"), "Raised ALP", 3), C(["bili"], () => H("bili"), "Raised bilirubin", 2), C(["alb"], () => L("alb"), "Low albumin", 1), C(["plt"], () => L("plt"), "Low platelets (possible portal hypertension)", 1), C(["mcv"], () => H("mcv"), "Raised MCV (alcohol/liver)", 1),
          C(["hb", "ldh"], () => L("hb") && H("ldh"), "Anaemia with raised LDH (haemolysis more likely)", 1.5, "against")],
        steps: ["ALT/AST, GGT and split bilirubin help separate liver from bone or haemolytic sources of ALP/bilirubin.", "Review alcohol and medicines; imaging is a clinician decision.", "Raised ALP can also come from bone — GGT helps tell them apart."] },
      { id: "mm", title: "Cluster worth a protein-screen discussion (rouleaux / calcium / renal / anaemia)", a: () => mk.rouleaux || ((dv.cca > 2.6) && (H("creat") || L("hb"))) || (H("esr") && L("hb") && H("creat")),
        c: [C([], () => mk.rouleaux, "Rouleaux on film", 3), C(["esr"], () => H("esr"), "Raised ESR", 1.5), C(["ca", "alb"], () => dv.cca > 2.6, "Raised corrected calcium", 2), C(["creat"], () => H("creat"), "Raised creatinine", 1.5), C(["hb"], () => L("hb"), "Anaemia", 1.5), C(["alb"], () => L("alb"), "Low albumin", .7),
          C(["crp"], () => N("crp"), "Normal CRP with raised ESR (suggests non-inflammatory cause of high ESR)", 1)],
        steps: ["Many other conditions cause rouleaux and raised ESR — this is a prompt to ask about protein tests, not a conclusion.", "Serum protein electrophoresis and serum free light chains are the usual screening tests a clinician may order.", "Review bone pain, infections, and kidney function history."] },
      { id: "mal", title: "Travel-related / malaria consideration", a: () => mk.malaria || (mk.travel && (L("plt") || L("hb") || mk.fever)),
        c: [C([], () => mk.malaria, "Parasites mentioned on film", 6), C([], () => mk.travel, "Travel to an endemic area", 2), C([], () => mk.fever, "Fever", 1.5), C(["plt"], () => L("plt"), "Low platelets", 1.5), C(["hb"], () => L("hb"), "Anaemia", 1), C(["bili"], () => H("bili"), "Raised bilirubin", 1), C(["ldh"], () => H("ldh"), "Raised LDH", 1)],
        steps: ["Fever after travel to a malaria area needs same-day assessment with rapid test and thick/thin films — do not wait for routine results.", "A single negative film does not exclude malaria; repeat testing is standard.", "Consider other travel-related infections as directed by the clinician."] },
      { id: "blast", title: "Blast-cell concern", a: () => mk.blast,
        c: [C([], () => mk.blast, "Blasts mentioned on film", 6), C(["wbc"], () => H("wbc") || L("wbc"), "Abnormal WBC", 1), C(["hb"], () => L("hb"), "Anaemia", 1), C(["plt"], () => L("plt"), "Low platelets", 1)],
        steps: ["Urgent haematology discussion is normally arranged when blasts are suspected.", "Further tests (flow cytometry, coagulation screen) are directed by the specialist."] }
    ];

    const evalP = p => {
      let s = 0, tot = 0, ev = 0; const got = [], against = [], miss = new Set();
      p.c.forEach(c => {
        if (c.s === "for") tot += c.w;
        const need = c.n.filter(i => i === "age" ? age == null : !has(i));
        if (need.length) { if (c.s === "for") need.forEach(i => miss.add(i)); return; }
        if (c.s === "for") ev += c.w;
        if (c.f()) { if (c.s === "for") { s += c.w; got.push(c.t); } else { s -= c.w; against.push(c.t); } }
      });
      return { s, tot, ev, got, against, miss: [...miss].filter(i => i !== "age") };
    };
    const results = [];
    pats.forEach(p => {
      let ok = false; try { ok = !!p.a(); } catch (e) { }
      if (!ok) return;
      const r = evalP(p);
      if (r.s < 2.5) return;
      const level = r.s >= 7 && r.s / Math.max(r.ev, 1) >= .6 ? "strong" : r.s >= 4.5 ? "moderate" : "possible";
      results.push({ id: p.id, title: p.title, level, score: r.s, ev: r.ev, tot: r.tot, cover: r.tot ? r.ev / r.tot : 0, got: r.got, against: r.against,
        miss: r.miss.map(i => BTI.BY_ID[i] ? BTI.BY_ID[i].f : i), steps: p.steps, strength: Math.min(1, r.s / Math.max(r.ev, 1)) });
    });
    results.sort((a, b) => b.score - a.score);

    const steps = []; results.slice(0, 4).forEach(r => r.steps.forEach(s => { if (!steps.includes(s) && steps.length < 7) steps.push(s); }));
    const missCount = {}; results.slice(0, 4).forEach(r => r.miss.forEach(x => missCount[x] = (missCount[x] || 0) + 1));
    const wish = Object.entries(missCount).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    if (L("hb") || H("mcv") || L("mcv")) wish.push("Reticulocyte count");
    const wishlist = [...new Set(wish)].slice(0, 7);

    /* ----- per-system overview tiles ----- */
    const SYS = [
      ["Red cells", ["hb", "rbc", "hct", "mcv", "mch", "mchc", "rdw"]], ["White cells", ["wbc", "neu", "lym", "mon", "eos", "bas"]],
      ["Platelets", ["plt", "mpv"]], ["Iron & vitamins", ["ferr", "iron", "tibc", "b12", "fol"]],
      ["Kidney & metabolic", ["urea", "creat", "ca", "uric"]], ["Liver & bone", ["bili", "alp", "alb", "ldh"]], ["Inflammation", ["crp", "esr"]]
    ];
    const systems = SYS.map(([name, ids]) => {
      const present = ids.filter(i => has(i) && flag[i] !== "na"), off = present.filter(i => flag[i] !== "normal");
      return { name, status: !present.length ? "na" : off.length ? "attn" : "ok",
        detail: !present.length ? "No data" : off.length ? off.map(i => `${BTI.BY_ID[i].n} ${flag[i] === "low" ? "↓" : "↑"}`).join(" · ") : "All in range" };
    });

    const entered = BTI.PARAMS.filter(p => has(p.id)).length;
    const flagged = Object.entries(flag).filter(([, f]) => f !== "normal" && f !== "na").map(([id, f]) => ({ id, key: BTI.BY_ID[id].key, flag: f }));
    return { v, flag, rng, refInfo, profile: BTI.refs && BTI.refs.ready ? BTI.refs.current() : null, formulas: fr, derived: dv, quality: q, alerts, patterns: results, steps, wishlist, systems, entered, total: BTI.PARAMS.length, flagged, morphFlags: mk };
  };

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
