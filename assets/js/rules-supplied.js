/* Supplied rule table (ported 1:1 from the original runAnalysis() in index.html).
   Thresholds and wording are unchanged so results match the original app.
   `extraMorph` lets the app add tags from uploaded blood-film images to the morphology text. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const valid = v => v !== null && v !== undefined && Number.isFinite(v);

  BTI.runSupplied = function (d, extraMorph) {
    const out = [];
    const add = (condition, severity, explanation, suggestion, suggestion2) =>
      out.push({ condition, severity, explanation, suggestion, suggestion2, source: "rule-table" });

    /* IRON DEFICIENCY ANAEMIA */
    const idaMale = d.gender === "M" && valid(d.rbc) && valid(d.hb) && valid(d.mcv) && valid(d.ferritin) &&
      d.rbc < 4.5 && d.hb < 13 && d.mcv < 80 && d.ferritin < 30;
    const idaFemale = d.gender === "F" && valid(d.rbc) && valid(d.hb) && valid(d.mcv) && valid(d.ferritin) &&
      d.rbc < 4.5 && d.hb < 12 && d.mcv < 80 && d.ferritin < 30;
    if (idaMale || idaFemale) {
      add("Iron Deficiency Anaemia", "High",
        "Low haemoglobin/RBC with microcytosis and ferritin below the supplied threshold.",
        "Blood morphology to support assessment of iron deficiency.",
        "Consider further investigation if there is no improvement with appropriate iron replacement.");
    }

    /* B12 / FOLATE */
    const b12Def = valid(d.b12) && d.b12 < 200;
    const folateDef = valid(d.folate) && d.folate < 3;
    if (valid(d.rbc) && valid(d.hb) && d.rbc < 4.5 && (b12Def || folateDef)) {
      const hbThreshold = d.gender === "M" ? 13 : 12;
      if (d.hb < hbThreshold) {
        add("Vitamin B12/Folate Deficiency Anaemia", "High",
          "Anaemia with B12 and/or folate below the supplied rule threshold.",
          "Consider serum methylmalonic acid (MMA) testing where appropriate for B12 assessment.",
          "Blood morphology may provide additional supportive information.");
      }
    }

    /* MICROCYTIC ANAEMIA */
    if (valid(d.rbc) && valid(d.mcv) && d.rbc < 4.5 && d.mcv < 80) {
      add("Microcytic Anaemia", "Moderate",
        "RBC below the supplied threshold with MCV below 80 fL.",
        "Consider serum iron, TIBC, ferritin and blood morphology.",
        "Further investigation may be appropriate if the cause remains unexplained.");
    }

    /* MACROCYTIC ANAEMIA */
    if (valid(d.rbc) && valid(d.mcv) && d.rbc < 4.5 && d.mcv > 100) {
      add("Macrocytic Anaemia", "Moderate",
        "RBC below the supplied threshold with MCV above 100 fL.",
        "Consider B12, folate, MMA, homocysteine and blood-film assessment.",
        "Review medication, liver disease and other causes where clinically appropriate.");
    }

    /* ANAEMIA OF CHRONIC DISEASE */
    const chronicMale = d.gender === "M" && valid(d.rbc) && valid(d.hb) && valid(d.mcv) && valid(d.iron) &&
      d.rbc < 4.5 && d.hb < 13 && d.mcv >= 80 && d.mcv <= 100 && d.iron >= 30;
    const chronicFemale = d.gender === "F" && valid(d.rbc) && valid(d.hb) && valid(d.mcv) && valid(d.iron) &&
      d.rbc < 4 && d.hb < 12 && d.mcv >= 80 && d.mcv <= 100 && d.iron >= 30;
    if (chronicMale || chronicFemale) {
      add("Anaemia of Chronic Disease", "Moderate",
        "Normocytic anaemia with iron at or above the supplied threshold.",
        "Consider reticulocyte count and blood morphology.",
        "Erythropoietin assessment or marrow investigation may be considered where clinically indicated.");
    }

    /* ACUTE INFECTION */
    const hbLow = d.gender === "M" ? d.hb < 13 : d.hb < 12;
    if (valid(d.wbc) && valid(d.rbc) && valid(d.hb) && valid(d.crp) && d.wbc > 11 && d.rbc < 4.5 && hbLow && d.crp > 5) {
      add("Acute Infection / Inflammation Pattern", "Moderate",
        "Raised WBC and CRP with anaemia according to the supplied rule.",
        "Clinical assessment and appropriate cultures/pathogen testing may be considered.", "");
    }

    /* CHRONIC INFECTION */
    if (valid(d.wbc) && valid(d.lymph_pct) && valid(d.esr) && d.wbc > 11 && d.lymph_pct > 20 && d.esr > 20) {
      add("Chronic Infection / Inflammatory Pattern", "Moderate",
        "Raised WBC, lymphocyte proportion and ESR meet the supplied rule pattern.",
        "Consider targeted pathogen testing based on clinical context.", "");
    }

    /* EOSINOPHILIA */
    if (valid(d.eos_abs) && d.eos_abs > 0.5) {
      add("Eosinophilia", "Moderate",
        "Absolute eosinophil count is above the typical adult upper reference limit used here.",
        "Review allergic, drug-related, parasitic and other clinical causes.",
        "Persistent unexplained eosinophilia warrants professional assessment.");
    }

    /* THROMBOCYTOPENIA */
    if (valid(d.plt) && d.plt < 150) {
      let severity = "Moderate";
      if (d.plt < 50) severity = "High";
      if (d.plt < 20) severity = "Critical";
      add("Thrombocytopenia", severity,
        "Platelet count is below 150 ×10⁹/L.",
        "Consider coagulation assessment and blood-film review.",
        "Unexpected low results should be checked for platelet clumping and clinical context.");
    }

    /* THROMBOCYTOSIS */
    if (valid(d.plt) && d.plt > 450) {
      add("Thrombocytosis", d.plt > 1000 ? "High" : "Moderate",
        "Platelet count is above 450 ×10⁹/L.",
        "Consider reactive causes including infection, inflammation and iron deficiency.",
        "Persistent unexplained thrombocytosis may warrant haematology assessment.");
    }

    /* DEHYDRATION */
    const dehydrationMale = d.gender === "M" && valid(d.hct) && valid(d.urea) && valid(d.creatinine) &&
      d.hct > 0.52 && d.urea > 20 && d.creatinine > 110;
    const dehydrationFemale = d.gender === "F" && valid(d.hct) && valid(d.urea) && valid(d.creatinine) &&
      d.hct > 0.47 && d.urea > 20 && d.creatinine > 97;
    if (dehydrationMale || dehydrationFemale) {
      add("Possible Dehydration Pattern", "Moderate",
        "Raised haematocrit, urea and creatinine meet the supplied dehydration rule.",
        "Consider serum electrolytes and clinical hydration assessment.",
        "Urinalysis and osmolality may be useful depending on clinical circumstances.");
    }

    /* LEUKAEMIA SCREENING RULE */
    if (valid(d.wbc) && valid(d.rbc) && valid(d.hb) && valid(d.ldh) && d.wbc > 11 && d.rbc < 4.5 && hbLow && d.ldh > 300) {
      add("Leukaemia Pattern — Requires Further Investigation", "High",
        "The supplied Excel screening rule is positive.",
        "Blood morphology, immunophenotyping and appropriate molecular/cytogenetic investigation may be required.",
        "Bone marrow examination may be considered by the treating clinical team.");
    }

    /* MULTIPLE MYELOMA PATTERN */
    if (valid(d.rbc) && valid(d.wbc) && valid(d.plt) && valid(d.calcium) && valid(d.ldh) && valid(d.esr) &&
      d.rbc < 4.5 && d.wbc < 4 && d.plt < 150 && d.calcium > 2.5 && d.ldh > 300 && d.esr > 20) {
      add("Multiple Myeloma Pattern — Requires Further Investigation", "High",
        "The supplied rule combines anaemia/cytopenia with hypercalcaemia, raised LDH and ESR.",
        "Serum protein electrophoresis and other myeloma investigations may be considered.",
        "Bone marrow examination may be required for confirmation.");
    }

    /* NUTRITIONAL ANAEMIA */
    if (valid(d.rbc) && valid(d.wbc) && valid(d.plt) && valid(d.iron) && valid(d.hb) &&
      d.wbc < 10 && d.plt < 150 && d.iron < 60 && d.rbc < 4.5 && d.hb < (d.gender === "M" ? 13 : 12)) {
      add("Nutritional Anaemia Pattern", "Moderate",
        "Anaemia with low iron and reduced platelet count meets the supplied screening rule.",
        "Consider dietary assessment and appropriate nutritional investigations.", "");
    }

    /* HAEMOLYTIC ANAEMIA */
    if (valid(d.rbc) && valid(d.plt) && valid(d.bilirubin) && d.rbc < 4.5 && d.plt <= 150 && d.bilirubin > 21) {
      add("Possible Haemolytic Anaemia", "High",
        "Anaemia with thrombocytopenia and raised bilirubin may fit the supplied haemolysis pattern.",
        "Consider reticulocyte count and direct antiglobulin testing (DAT).",
        "Blood-film review and clinical assessment are important.");
    }

    /* APLASTIC ANAEMIA SCREEN */
    if (valid(d.rbc) && valid(d.wbc) && valid(d.plt) && valid(d.ferritin) &&
      d.rbc < 4.5 && d.wbc < 4 && d.plt < 150 && d.ferritin >= 300) {
      add("Aplastic Anaemia Pattern — Requires Further Investigation", "High",
        "The supplied screening rule is positive.",
        "Reticulocyte assessment may be appropriate.",
        "Bone marrow assessment requires specialist clinical consideration.");
    }

    /* NEUTROPENIA */
    if (valid(d.neut_abs) && d.neut_abs < 1.5) {
      let severity = "Moderate";
      if (d.neut_abs < 1.0) severity = "High";
      if (d.neut_abs < 0.5) severity = "Critical";
      add("Neutropenia", severity,
        "Absolute neutrophil count is below 1.5 ×10⁹/L.",
        "Review medication, infection, clinical history and previous results.",
        d.neut_abs < 1.0 ? "Prompt clinical assessment is appropriate, particularly if fever or infection is present." : "");
    }

    /* NEUTROPHILIA */
    if (valid(d.neut_abs) && d.neut_abs > 7.5) {
      add("Neutrophilia", "Moderate",
        "Absolute neutrophil count is above the typical adult reference range.",
        "Consider infection, inflammation, medication effects and clinical context.", "");
    }

    /* LYMPHOCYTOSIS */
    if (valid(d.lymph_abs) && d.lymph_abs > 4.0) {
      add("Lymphocytosis", "Moderate",
        "Absolute lymphocyte count is above the typical adult reference range.",
        "Consider reactive infection and persistent lymphoproliferative causes.",
        "Blood-film review may be useful when clinically indicated.");
    }

    /* MONOCYTOSIS */
    if (valid(d.mono_abs) && d.mono_abs > 0.8) {
      add("Monocytosis", "Moderate",
        "Absolute monocyte count is above the typical adult reference range.",
        "Consider infection/inflammation and review persistence over time.",
        "Persistent unexplained monocytosis warrants clinical assessment.");
    }

    /* BASOPHILIA */
    if (valid(d.baso_abs) && d.baso_abs > 0.1) {
      add("Basophilia", "Moderate",
        "Absolute basophil count is above the typical adult reference range.",
        "Manual differential/blood-film confirmation may be appropriate.",
        "Persistent marked basophilia requires professional evaluation.");
    }

    /* HIGH HAEMOGLOBIN */
    const highHbMale = d.gender === "M" && valid(d.hb) && d.hb > 18;
    const highHbFemale = d.gender === "F" && valid(d.hb) && d.hb > 16.5;
    if (highHbMale || highHbFemale) {
      add("Polycythaemia / Raised Haemoglobin", "High",
        "Haemoglobin exceeds the threshold supplied in the morphology SOP.",
        "Review hydration, smoking, respiratory disease, medications and other secondary causes.",
        "Persistent unexplained elevation may require specialist assessment.");
    }

    /* HIGH RDW / POSSIBLE HAEMOLYSIS */
    if (valid(d.rdw) && d.rdw > 20 && valid(d.bilirubin) && d.bilirubin > 21) {
      add("Possible Haemolysis / Increased Red-Cell Variation", "High",
        "Marked RDW elevation together with raised bilirubin may support further haemolysis assessment.",
        "Consider reticulocyte count, DAT and blood-film review.", "");
    }

    /* LIVER-RELATED PATTERN */
    if (valid(d.mcv) && d.mcv > 100 && valid(d.albumin) && d.albumin < 35) {
      add("Possible Liver-Related Macrocytic Pattern", "Moderate",
        "Macrocytosis with low albumin may warrant consideration of liver disease among other causes.",
        "Review LFTs, clinical history, medication and alcohol history where appropriate.", "");
    }

    /* MORPHOLOGY-BASED RULES */
    const morphology = ((d.clinical_details || "") + " " + (extraMorph || "")).toLowerCase();

    if (morphology.includes("microcyt") || morphology.includes("hypochrom") || morphology.includes("pencil cell")) {
      add("Microcytic / Hypochromic Blood-Film Pattern", "Moderate",
        "The supplied clinical/morphology information contains features associated with microcytosis or hypochromia.",
        "Consider ferritin and iron studies.",
        "Blood-film findings should be interpreted alongside CBC and clinical information.");
    }

    if (morphology.includes("schistocyte") || morphology.includes("fragment")) {
      add("Red-Cell Fragmentation", "High",
        "Schistocytes/fragments are reported in the supplied morphology information.",
        "Prompt professional review is appropriate; correlate with platelet count, renal function and clinical status.",
        "The morphology may occur in several conditions and is not diagnostic by itself.");
    }

    if (morphology.includes("blast") || morphology.includes("auer rod")) {
      add("Blasts Reported", "Critical",
        "Blast cells or Auer rods are mentioned in the supplied morphology information.",
        "Urgent professional/haematology assessment is required.",
        "Manual differential and appropriate confirmatory investigations may be required.");
    }

    if (morphology.includes("malaria") || morphology.includes("plasmodium")) {
      add("Possible / Reported Malaria", "Critical",
        "The clinical or morphology information mentions malaria/Plasmodium.",
        "Urgent professional assessment and appropriate parasitological testing are required.",
        "Positive malaria findings require urgent clinical management.");
    }

    if (morphology.includes("schistocyte") && valid(d.plt) && d.plt < 100 && valid(d.creatinine) && d.creatinine > 110) {
      add("Thrombocytopenia + Fragmentation + Renal Abnormality", "Critical",
        "The supplied data contain thrombocytopenia, red-cell fragmentation and raised creatinine.",
        "Urgent professional assessment is required to exclude serious microangiopathic processes.", "");
    }

    return out;
  };

  /* Safety / escalation flags (same logic as the original renderResults()) */
  BTI.suppliedSafety = function (d, extraMorph) {
    const safety = [];
    const morph = ((d.clinical_details || "") + " " + (extraMorph || "")).toLowerCase();
    if (d.plt !== null && d.plt < 50) safety.push("Platelets are below 50 ×10⁹/L.");
    if (d.neut_abs !== null && d.neut_abs < 1.0) safety.push("Absolute neutrophil count is below 1.0 ×10⁹/L.");
    if (d.neut_abs !== null && d.neut_abs < 0.5) safety.push("Absolute neutrophil count is below 0.5 ×10⁹/L.");
    if (d.hb !== null && ((d.gender === "M" && d.hb < 6) || (d.gender === "F" && d.hb < 6))) safety.push("Haemoglobin is below 6 g/dL.");
    if (morph.includes("blast") || morph.includes("malaria") || morph.includes("auer rod"))
      safety.push("Potential urgent blood-film finding reported in clinical/morphology information.");
    return safety;
  };

  /* Human-readable table of the supplied rules (shown on the Reference page) */
  BTI.SUPPLIED_RULE_TABLE = [
    ["Iron Deficiency Anaemia", "High", "RBC < 4.5, Hb < 13 (M) / < 12 (F), MCV < 80, ferritin < 30"],
    ["B12 / Folate Deficiency Anaemia", "High", "RBC < 4.5, Hb below sex threshold, and B12 < 200 or folate < 3"],
    ["Microcytic Anaemia", "Moderate", "RBC < 4.5 and MCV < 80"],
    ["Macrocytic Anaemia", "Moderate", "RBC < 4.5 and MCV > 100"],
    ["Anaemia of Chronic Disease", "Moderate", "RBC < 4.5 (M) / < 4.0 (F), Hb below sex threshold, MCV 80–100, iron ≥ 30"],
    ["Acute Infection / Inflammation", "Moderate", "WBC > 11, RBC < 4.5, Hb low, CRP > 5"],
    ["Chronic Infection / Inflammatory", "Moderate", "WBC > 11, lymphocyte % > 20, ESR > 20"],
    ["Eosinophilia", "Moderate", "Eosinophils (abs) > 0.5"],
    ["Thrombocytopenia", "Moderate / High / Critical", "Platelets < 150 (High < 50, Critical < 20)"],
    ["Thrombocytosis", "Moderate / High", "Platelets > 450 (High > 1000)"],
    ["Possible Dehydration", "Moderate", "HCT > 0.52 (M) / 0.47 (F), urea > 20, creatinine > 110 (M) / 97 (F)"],
    ["Leukaemia pattern", "High", "WBC > 11, RBC < 4.5, Hb low, LDH > 300"],
    ["Multiple myeloma pattern", "High", "RBC < 4.5, WBC < 4, PLT < 150, Ca > 2.5, LDH > 300, ESR > 20"],
    ["Nutritional Anaemia", "Moderate", "WBC < 10, PLT < 150, iron < 60, RBC < 4.5, Hb low"],
    ["Possible Haemolytic Anaemia", "High", "RBC < 4.5, PLT ≤ 150, bilirubin > 21"],
    ["Aplastic Anaemia pattern", "High", "RBC < 4.5, WBC < 4, PLT < 150, ferritin ≥ 300"],
    ["Neutropenia", "Moderate / High / Critical", "Neutrophils (abs) < 1.5 (High < 1.0, Critical < 0.5)"],
    ["Neutrophilia", "Moderate", "Neutrophils (abs) > 7.5"],
    ["Lymphocytosis", "Moderate", "Lymphocytes (abs) > 4.0"],
    ["Monocytosis", "Moderate", "Monocytes (abs) > 0.8"],
    ["Basophilia", "Moderate", "Basophils (abs) > 0.1"],
    ["Raised Haemoglobin", "High", "Hb > 18 (M) / > 16.5 (F)"],
    ["Increased red-cell variation / haemolysis", "High", "RDW > 20 and bilirubin > 21"],
    ["Liver-related macrocytic pattern", "Moderate", "MCV > 100 and albumin < 35"],
    ["Microcytic / hypochromic film pattern", "Moderate", "Film text: microcyt, hypochrom, pencil cell"],
    ["Red-cell fragmentation", "High", "Film text: schistocyte, fragment"],
    ["Blasts reported", "Critical", "Film text: blast, Auer rod"],
    ["Malaria reported", "Critical", "Film text: malaria, plasmodium"],
    ["Thrombocytopenia + fragmentation + renal", "Critical", "Schistocytes, PLT < 100, creatinine > 110"]
  ];

  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
