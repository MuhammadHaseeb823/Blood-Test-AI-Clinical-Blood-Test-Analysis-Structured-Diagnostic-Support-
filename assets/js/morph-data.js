/* Manual morphology catalogue: findings, educational text, assessment protocols and ORIGINAL schematic drawings.
   The drawings are schematic teaching illustrations generated in code — they are NOT microscopy images and do not
   depict the patient's cells. Laboratories can attach their own properly licensed microscopy images per finding
   (with source/attribution) in the Manual morphology page. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});

  /* ---------- tiny drawing kit ---------- */
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const C = { bg: "#f3e8f0", rbc: "#e3949a", rim: "#bf6068", pal: "#f6d3d4", dense: "#c25661", blue: "#a597cc", nuc: "#4b3a95", nucD: "#2f2370", cyto: "#d6def2", gran: "#7a3d8f", plt: "#8e5fae", pltP: "#c9b3d8" };
  const circ = (x, y, r, f, s, sw) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${s ? ` stroke="${s}" stroke-width="${sw || 1}"` : ""}/>`;
  const ell = (x, y, rx, ry, rot, f, s) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot || 0} ${x} ${y})" fill="${f}"${s ? ` stroke="${s}" stroke-width="1"` : ""}/>`;
  const rbc = (x, y, r = 11, o = {}) => circ(x, y, r, o.fill || C.rbc, C.rim) + (o.pal === 0 ? "" : circ(x, y, r * (o.pal || 0.36), C.pal));
  const dots = (x, y, r, n, col, dr = 0.9) => Array.from({ length: n }, () => { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r; return circ((x + Math.cos(a) * d).toFixed(1), (y + Math.sin(a) * d).toFixed(1), dr, col); }).join("");
  const poly = (pts, f, s) => `<polygon points="${pts.map(p => p.join(",")).join(" ")}" fill="${f}" stroke="${s || C.rim}" stroke-width="1" stroke-linejoin="round"/>`;
  const spikes = (x, y, r, n, len, irregular) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + (irregular ? rnd() * 0.5 : 0), l = irregular ? len * (0.5 + rnd()) : len; return `<line x1="${(x + Math.cos(a) * r).toFixed(1)}" y1="${(y + Math.sin(a) * r).toFixed(1)}" x2="${(x + Math.cos(a) * (r + l)).toFixed(1)}" y2="${(y + Math.sin(a) * (r + l)).toFixed(1)}" stroke="${C.rim}" stroke-width="1.8" stroke-linecap="round"/>`; }).join("");
  const lobe = (x, y, r) => circ(x, y, r, C.nuc, C.nucD, 0.8);
  const link = (a, b) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${C.nucD}" stroke-width="1.6"/>`;
  const neut = (x, y, r, lobes, o = {}) => {
    let s = circ(x, y, r, o.cyto || C.cyto, "#9db0dc");
    if (o.gran) s += dots(x, y, r - 2, o.gran, C.gran, 1);
    const pts = Array.from({ length: lobes }, (_, i) => { const a = i / lobes * 6.283 + 0.4; const d = lobes === 1 ? 0 : r * 0.42; return [+(x + Math.cos(a) * d).toFixed(1), +(y + Math.sin(a) * d).toFixed(1)]; });
    if (lobes > 1) for (let i = 1; i < pts.length; i++) s += link(pts[i - 1], pts[i]);
    pts.forEach(p => { s += lobe(p[0], p[1], Math.max(2.6, r * 0.27)); });
    return s;
  };
  const plt = (x, y, r = 3.2, o = {}) => circ(x, y, r, o.pale ? C.pltP : C.plt) + (o.pale ? "" : dots(x, y, r * 0.6, 3, "#5e3782", 0.6));
  const bg = inner => `<svg viewBox="0 0 140 100" xmlns="http://www.w3.org/2000/svg" role="img"><rect width="140" height="100" rx="8" fill="${C.bg}"/>${inner}</svg>`;
  const scatter = (pts, f) => pts.map(p => f(p[0], p[1], p[2])).join("");
  const N = [[24, 28], [64, 24], [104, 30], [38, 68], [80, 72], [116, 66]];

  const SCENES = {
    normocytes: () => N.map(p => rbc(p[0], p[1])).join(""),
    microcytes: () => rbc(30, 30) + rbc(100, 70) + [[58, 24], [76, 44], [46, 54], [92, 22], [112, 46], [30, 74], [64, 78], [124, 80], [14, 52]].map(p => rbc(p[0], p[1], 6.3, { pal: 0.3 })).join(""),
    macrocytes: () => rbc(26, 26) + rbc(110, 76, 11) + rbc(68, 32, 17, { pal: 0.34 }) + rbc(34, 72, 16, { pal: 0.34 }) + rbc(106, 28, 9),
    anisocytosis: () => scatter([[22, 24, 6.5], [50, 30, 13], [90, 24, 9], [118, 34, 15], [28, 66, 11], [62, 72, 7], [100, 74, 13]], (x, y, r) => rbc(x, y, r)),
    target: () => scatter([[28, 32], [70, 26], [108, 38], [42, 72], [92, 74]], (x, y) => circ(x, y, 12, C.rbc, C.rim) + circ(x, y, 8.5, C.pal) + circ(x, y, 4.2, C.dense)) + rbc(124, 78, 8),
    spherocytes: () => scatter([[26, 28, 8], [58, 52, 7.5], [96, 26, 8.5], [118, 62, 7.5], [40, 76, 8], [84, 78, 7.5]], (x, y, r) => rbc(x, y, r, { fill: C.dense, pal: 0 })) + rbc(76, 22, 11),
    elliptocytes: () => scatter([[30, 28, 0], [72, 24, 20], [108, 34, -15], [40, 70, 10], [86, 72, -25], [120, 80, 5]], (x, y, r) => ell(x, y, 15, 7, r, C.rbc, C.rim) + ell(x, y, 8, 2.8, r, C.pal)),
    ovalocytes: () => scatter([[30, 30, 0], [70, 26, 30], [108, 36, -20], [42, 72, 15], [88, 72, -10]], (x, y, r) => ell(x, y, 12.5, 9, r, C.rbc, C.rim) + ell(x, y, 5.5, 3.5, r, C.pal)) + rbc(124, 78, 8),
    macroovalocytes: () => scatter([[34, 32, 20], [84, 26, -15], [108, 62, 10], [48, 72, -5]], (x, y, r) => ell(x, y, 17, 12.5, r, C.rbc, C.rim) + ell(x, y, 7, 5, r, C.pal)) + rbc(124, 24, 8),
    pencil: () => scatter([[30, 26, 15], [72, 24, -10], [108, 34, 25], [40, 66, 0], [86, 70, -20], [118, 80, 10]], (x, y, r) => ell(x, y, 17, 4.6, r, "#eab4b6", C.rim) + ell(x, y, 11, 1.8, r, "#fbe9e9")),
    schistocytes: () => rbc(26, 26, 9) + rbc(108, 76, 9) + poly([[52, 30], [66, 22], [72, 36], [58, 40]], C.dense) + poly([[88, 24], [102, 30], [92, 42]], C.dense) + poly([[30, 62], [46, 56], [48, 72], [36, 76]], C.dense) + poly([[66, 58], [80, 52], [78, 66], [70, 70]], C.dense) + circ(116, 36, 3.8, C.dense, C.rim) + poly([[14, 84], [26, 80], [24, 92]], C.dense),
    fragments: () => rbc(34, 30, 9) + poly([[60, 24], [72, 30], [64, 38]], C.dense) + circ(88, 28, 4.2, C.dense, C.rim) + circ(104, 52, 3.4, C.dense, C.rim) + poly([[36, 62], [50, 58], [52, 70], [40, 74]], C.dense) + circ(76, 66, 5, C.dense, C.rim) + poly([[96, 76], [110, 72], [106, 86]], C.dense) + circ(20, 78, 3.6, C.dense, C.rim),
    teardrop: () => scatter([[28, 30], [72, 26], [100, 64], [40, 72]], (x, y) => `<path d="M${x - 9},${y} a9,9 0 1,1 18,0 c0,6 -4,12 -9,22 c-5,-10 -9,-16 -9,-22z" fill="${C.rbc}" stroke="${C.rim}" stroke-width="1" transform="rotate(${(x * 7) % 60 - 30} ${x} ${y})"/>`) + rbc(120, 26, 8),
    sickle: () => scatter([[34, 34, -20], [88, 30, 15], [60, 70, 0], [112, 70, -30]], (x, y, r) => `<path d="M${x - 17},${y + 4} Q${x},${y - 22} ${x + 17},${y + 4} Q${x},${y - 9} ${x - 17},${y + 4}Z" fill="${C.dense}" stroke="${C.rim}" stroke-width="1" transform="rotate(${r} ${x} ${y})"/>`) + rbc(18, 74, 8),
    stomatocytes: () => scatter([[28, 30], [72, 26], [108, 38], [42, 72], [90, 72]], (x, y) => circ(x, y, 11, C.rbc, C.rim) + ell(x, y, 7, 1.8, (x * 3) % 40 - 20, "#fbe6e7")),
    acanthocytes: () => scatter([[34, 32, 9], [82, 28, 9.5], [56, 72, 9], [108, 68, 9]], (x, y, r) => spikes(x, y, r - 1, 7, 6, true) + circ(x, y, r, C.dense, C.rim)) + rbc(120, 22, 8),
    echinocytes: () => scatter([[34, 32], [82, 28], [56, 72], [108, 68]], (x, y) => spikes(x, y, 10, 14, 4, false) + circ(x, y, 10.5, C.rbc, C.rim) + circ(x, y, 3.6, C.pal)),
    hypochromia: () => scatter(N, (x, y) => circ(x, y, 12, "#eab7b9", C.rim) + circ(x, y, 8.8, "#fbe9e9")),
    hyperchromia: () => N.map(p => rbc(p[0], p[1], 11, { fill: "#b53f4b", pal: 0 })).join("") + circ(70, 50, 0.1, "none"),
    polychromasia: () => rbc(26, 28) + rbc(112, 30) + rbc(60, 74) + [[66, 28, 13], [100, 70, 13], [28, 66, 12]].map(p => circ(p[0], p[1], p[2], "#b3a4d4", "#8f80b8")).join(""),
    nrbc: () => rbc(26, 28) + rbc(112, 30) + rbc(40, 74) + rbc(106, 76) + circ(70, 50, 11.5, "#7f77c2", "#5a52a0") + circ(70, 50, 7, C.nucD) + circ(68, 48, 1.4, "#6a5fc0"),
    stippling: () => scatter([[34, 30], [78, 26], [108, 56], [48, 70]], (x, y) => rbc(x, y, 12, { pal: 0.3 }) + dots(x, y, 9, 14, "#3a2f86", 0.9)),
    howell: () => scatter([[34, 30], [80, 28], [110, 60], [50, 72]], (x, y) => rbc(x, y, 11, { pal: 0.3 }) + circ(x + 5, y - 4, 2.2, C.nucD)),
    pappenheimer: () => scatter([[34, 30], [80, 28], [110, 60], [50, 72]], (x, y) => rbc(x, y, 11.5, { pal: 0.3 }) + circ(x + 6, y - 2, 1.4, "#2a2a7a") + circ(x + 8, y + 1, 1.4, "#2a2a7a") + circ(x + 7, y + 4, 1.4, "#2a2a7a")),
    rouleaux: () => [[14, 22], [14, 52], [14, 82], [80, 22], [80, 52], [80, 82]].map(([x, y]) => Array.from({ length: 4 }, (_, i) => ell(x + i * 8, y, 4.6, 11, 0, i % 2 ? "#dc8d93" : C.rbc, C.rim)).join("")).join(""),
    agglutination: () => [[52, 38], [64, 30], [74, 42], [60, 50], [82, 54], [48, 56], [70, 62], [90, 36], [96, 48]].map(p => circ(p[0], p[1], 11, C.rbc, C.rim)).join("") + rbc(18, 24, 10) + rbc(120, 78, 10) + rbc(24, 78, 10),
    toxic: () => neut(46, 50, 27, 3, { gran: 70 }) + neut(112, 28, 15, 3, {}) + rbc(110, 76, 9) + rbc(18, 14, 8),
    dohle: () => neut(60, 50, 28, 3, {}) + ell(40, 66, 7, 3.4, 20, "#8bb0da") + ell(78, 72, 6, 3, -20, "#8bb0da") + ell(86, 34, 5.5, 3, 30, "#8bb0da") + rbc(120, 22, 9) + rbc(120, 78, 9),
    vacuoles: () => neut(60, 50, 28, 3, {}) + [[44, 62, 3.6], [58, 74, 3], [76, 66, 3.6], [82, 40, 3]].map(p => circ(p[0], p[1], p[2], "#faf6fb", "#b6c3e6")).join("") + rbc(120, 22, 9) + rbc(120, 78, 9),
    hyperseg: () => neut(52, 50, 25, 6, {}) + rbc(106, 26, 9) + rbc(112, 74, 9) + rbc(16, 16, 8),
    hyposeg: () => circ(56, 50, 26, C.cyto, "#9db0dc") + link([46, 50], [66, 50]) + lobe(44, 50, 8) + lobe(68, 50, 8) + rbc(112, 28, 9) + rbc(112, 76, 9),
    atypical: () => `<path d="M30,52 q0,-26 28,-27 q10,-7 22,0 q22,2 24,24 q4,16 -14,26 q-8,10 -22,6 q-10,6 -22,-4 q-16,-6 -16,-25z" fill="#9fb1e0" stroke="#6f84c4"/>` + ell(62, 50, 14, 16, 25, C.nuc, C.nucD) + rbc(14, 16, 8) + rbc(120, 82, 9),
    reactive: () => circ(60, 50, 30, "#8da4dc", "#6f84c4") + circ(60, 50, 30, "none", "#4f66ad") + ell(58, 48, 13, 15, 20, C.nuc, C.nucD) + rbc(100, 28, 10) + rbc(104, 74, 10) + rbc(24, 80, 8),
    immature: () => circ(60, 50, 27, "#c9d3ee", "#8da0d4") + dots(60, 50, 24, 40, "#a35db0", 0.9) + `<path d="M48,38 q22,-8 26,10 q2,16 -16,20 q-12,-2 -6,-12 q-10,-6 -4,-18z" fill="${C.nuc}" stroke="${C.nucD}"/>` + rbc(112, 26, 9) + rbc(114, 76, 9),
    blast: () => circ(60, 50, 26, "#9fb3e2", "#6f84c4") + circ(60, 50, 21, C.nuc, C.nucD) + [[54, 46], [64, 54], [60, 42]].map(p => circ(p[0], p[1], 2.2, "#b7acf0")).join("") + rbc(108, 26, 9) + rbc(112, 76, 9) + rbc(18, 18, 8),
    parasites: () => scatter([[34, 32], [84, 28], [56, 72], [108, 66]], (x, y) => rbc(x, y, 12, { pal: 0.34 }) + circ(x + 3, y - 2, 4.6, "none", "#5b4aa8", 1.6) + circ(x + 7, y - 4, 1.8, "#5b4aa8")),
    pltGiant: () => rbc(30, 30) + rbc(106, 28) + rbc(40, 74) + circ(76, 52, 12, C.plt, "#6f4390") + dots(76, 52, 9, 22, "#4f2a72", 0.9) + plt(100, 74, 3) + rbc(116, 78, 8),
    pltLarge: () => N.map(p => rbc(p[0], p[1])).join("") + [[48, 48, 6.5], [96, 50, 7], [72, 88, 6]].map(p => plt(p[0], p[1], p[2])).join(""),
    pltClump: () => rbc(24, 26) + rbc(112, 28) + rbc(26, 76) + rbc(116, 76) + [[62, 44], [70, 40], [78, 46], [66, 52], [74, 54], [58, 50], [82, 38], [70, 60], [64, 36]].map(p => plt(p[0], p[1], 4.3)).join(""),
    pltAgranular: () => N.map(p => rbc(p[0], p[1])).join("") + [[48, 46], [96, 50], [70, 86], [20, 48]].map(p => circ(p[0], p[1], 5, "#d3e0f0", "#a9bfdc")).join(""),
    pltDistrib: () => N.map(p => rbc(p[0], p[1])).join("") + [[10, 44], [14, 52], [10, 60], [16, 40], [20, 56], [14, 66], [22, 46], [12, 34]].map(p => plt(p[0], p[1], 3.4)).join("")
  };

  /* ---------- protocol definitions (editable defaults) ---------- */
  const GRADES = ["Not seen", "Rare", "Mild", "Moderate", "Marked"];
  BTI.MORPH_PROTOCOLS = {
    grade: { label: "Overall grading", fields: ["grade"], hint: "Judge across representative areas of the film (thin area, where cells just touch but do not overlap) and grade the overall impression." },
    count: { label: "Count + fields", fields: ["observed", "fields", "positive", "counted", "grade"], hint: "Record cells seen, the number of fields examined and positive fields. “Counted” is optional (total cells of that type assessed) to give a percentage. There is no universal minimum number of fields — follow your laboratory's validated procedure." },
    schisto: { label: "ICSH-based schistocyte count", fields: ["counted", "observed", "fields", "grade"], minCounted: 1000, hint: "ICSH-based approach: count schistocytes among at least 1,000 red cells (100× oil) and report as a percentage of red cells. Values are interpreted together with platelet count, renal function and clinical context; a count alone is not diagnostic. Use your laboratory's validated cut-offs." },
    nrbc: { label: "NRBC per 100 WBC", fields: ["observed", "counted"], defaultCounted: 100, hint: "Count nucleated red cells while counting 100 white cells (or your laboratory's method). The white-cell count is then corrected for NRBC." },
    lobes: { label: "Neutrophil lobe assessment", fields: ["counted", "observed", "grade"], hint: "Assess a set number of neutrophils (e.g. 100) and record how many have five or more lobes; report as a percentage." },
    distrib: { label: "Distribution / clumping", fields: ["grade", "distribution", "fields"], hint: "Assess the whole film including the feathered edge for clumps; clumping can produce a falsely low automated count (repeat in citrate if suspected)." }
  };

  /* [id, group, subgroup, label, scene, protocol, keyword(for rule engines), concept, description, features[], mimics[], urgent?] */
  const R = (...a) => a;
  const T = [
    R("normocytes", "Red blood cells", "Cell size", "Normocytes", "normocytes", "grade", "", "", "Red cells of normal size (about 7–8 µm), roughly the size of a small lymphocyte nucleus, with central pallor about one third of the cell diameter.", ["Uniform size", "Central pallor ≈ ⅓ of diameter"], ["Slightly small cells in a thick area", "Drying artefact"]),
    R("microcytes", "Red blood cells", "Cell size", "Microcytes", "microcytes", "grade", "microcytes", "microcytosis", "Red cells smaller than normal (clearly smaller than a small lymphocyte nucleus), often with reduced haemoglobin content.", ["Cells smaller than normal", "Often accompanied by hypochromia"], ["Spherocytes (dense, no pallor)", "Fragments"]),
    R("macrocytes", "Red blood cells", "Cell size", "Macrocytes", "macrocytes", "grade", "macrocytes", "macrocytosis", "Red cells larger than normal; may be round or oval (macro-ovalocytes) and can include young cells (polychromatic).", ["Larger than a small lymphocyte nucleus ×1.5", "Round or oval"], ["Polychromatic cells (blue-grey)", "Smear thickness artefact"]),
    R("anisocytosis", "Red blood cells", "Cell size", "Anisocytosis", "anisocytosis", "grade", "anisocytosis", "anisocytosis", "Marked variation in red-cell size within the same film; corresponds to a raised RDW.", ["Mixed small and large cells", "Matches raised RDW"], ["Normal variation", "Poor smear technique"]),
    R("target", "Red blood cells", "Cell shape", "Target cells (codocytes)", "target", "count", "target cells", "target_cells", "Red cells with a central haemoglobinised area surrounded by a pale zone and a peripheral rim, giving a bull's-eye appearance.", ["Central dark spot", "Pale ring", "Peripheral rim"], ["Drying artefact (many cells uniformly affected)", "Stomatocytes"]),
    R("spherocytes", "Red blood cells", "Cell shape", "Spherocytes", "spherocytes", "count", "spherocytes", "spherocytes", "Small, dense, round red cells without central pallor.", ["Dense staining", "No central pallor", "Smaller diameter"], ["Microcytes", "Thick-area cells", "Hyperchromic cells"]),
    R("elliptocytes", "Red blood cells", "Cell shape", "Elliptocytes", "elliptocytes", "count", "elliptocytes", "", "Elongated, cigar-shaped red cells (long axis more than twice the short axis).", ["Elongated", "Central pallor stretched"], ["Pencil cells (thinner, hypochromic)", "Smear stretching artefact"]),
    R("ovalocytes", "Red blood cells", "Cell shape", "Ovalocytes", "ovalocytes", "count", "ovalocytes", "", "Egg-shaped red cells (long axis less than twice the short axis).", ["Oval outline", "Preserved pallor"], ["Elliptocytes", "Macro-ovalocytes"]),
    R("macroovalocytes", "Red blood cells", "Cell shape", "Macro-ovalocytes", "macroovalocytes", "count", "macro-ovalocytes", "macrocytosis", "Large oval red cells typical of megaloblastic change; often with hypersegmented neutrophils.", ["Large oval cells", "Often raised MCV"], ["Ovalocytes (smaller)", "Polychromatic cells"]),
    R("pencil", "Red blood cells", "Cell shape", "Pencil cells", "pencil", "count", "pencil cells", "hypochromia", "Thin, elongated, hypochromic elliptocytes; often seen in iron deficiency.", ["Narrow rod-like cells", "Pale centre"], ["Elliptocytes", "Smear artefact"]),
    R("schistocytes", "Red blood cells", "Cell shape", "Schistocytes", "schistocytes", "schisto", "schistocytes", "schistocytes", "Fragmented red cells with sharp angles or spicules (helmet, triangular, small crescents); may have no central pallor.", ["Sharp angles", "Helmet / triangle shapes", "Smaller than intact cells"], ["Microspherocytes (round)", "Artefactual fragments", "Crenated cells"], true),
    R("fragments", "Red blood cells", "Cell shape", "Fragmented red cells", "fragments", "count", "fragmented red cells", "schistocytes", "Non-specific red-cell fragments, including small round microspherocytes; distinguish from true schistocytes using the ICSH definition.", ["Small irregular pieces", "Microspherocytes"], ["Schistocytes (strict ICSH shapes)", "Platelets or debris"]),
    R("teardrop", "Red blood cells", "Cell shape", "Tear-drop cells (dacrocytes)", "teardrop", "count", "teardrop cells", "", "Red cells with a single elongated or pointed tail, like a tear.", ["Single tail", "Tail points in varied directions"], ["Smear-tail artefact (all tails point the same way)", "Fragments"]),
    R("sickle", "Red blood cells", "Cell shape", "Sickle cells", "sickle", "count", "sickle cells", "sickle", "Crescent-shaped or elongated cells with pointed ends and no central pallor.", ["Crescent shape", "Pointed ends"], ["Elliptocytes", "Folded cells", "Drying artefact"], true),
    R("stomatocytes", "Red blood cells", "Cell shape", "Stomatocytes", "stomatocytes", "count", "stomatocytes", "", "Red cells with a slit-like (mouth-shaped) central pallor.", ["Slit-like pallor"], ["Artefact in thick areas", "Target cells"]),
    R("acanthocytes", "Red blood cells", "Cell shape", "Acanthocytes", "acanthocytes", "count", "acanthocytes", "", "Dense red cells with a few irregular, unevenly spaced spicules of varying length.", ["Irregular spicules", "Dense, no central pallor"], ["Echinocytes (regular, evenly spaced spicules)"]),
    R("echinocytes", "Red blood cells", "Cell shape", "Echinocytes (burr cells)", "echinocytes", "count", "echinocytes", "", "Red cells with 10–30 short, regular, evenly spaced projections and preserved central pallor.", ["Regular short spicules", "Central pallor kept"], ["Acanthocytes", "Storage or drying artefact"]),
    R("hypochromia", "Red blood cells", "Cell colour", "Hypochromia", "hypochromia", "grade", "hypochromic", "hypochromia", "Increased central pallor (more than half of the cell diameter) from reduced haemoglobin content.", ["Pallor > ½ diameter", "Thin ring of haemoglobin"], ["Thin areas of the film", "Stomatocytes"]),
    R("hyperchromia", "Red blood cells", "Cell colour", "Hyperchromia", "hyperchromia", "grade", "hyperchromic", "", "Densely stained cells without central pallor; true hyperchromia is mostly due to spherocytes.", ["Dense colour", "No pallor"], ["Thick-area cells", "Spherocytes"]),
    R("polychromasia", "Red blood cells", "Cell colour", "Polychromasia", "polychromasia", "grade", "polychromasia", "polychromasia", "Bluish-grey, slightly larger red cells (reticulocytes) indicating marrow response.", ["Blue-grey tint", "Slightly larger", "No central pallor"], ["Stain precipitate", "Thick areas"]),
    R("nrbc", "Red blood cells", "Other findings", "Nucleated red blood cells (NRBC)", "nrbc", "nrbc", "nucleated red cells", "nrbc", "Immature red cells with a round, dense nucleus and blue-pink cytoplasm. They are normally absent from adult blood.", ["Round dense nucleus", "Red-cell-sized"], ["Small lymphocytes", "Platelets over a red cell"]),
    R("stippling", "Red blood cells", "Other findings", "Basophilic stippling", "stippling", "count", "basophilic stippling", "", "Multiple fine to coarse blue-purple granules scattered through red cells.", ["Many small blue dots"], ["Stain precipitate", "Pappenheimer bodies"]),
    R("howell", "Red blood cells", "Other findings", "Howell-Jolly bodies", "howell", "count", "howell-jolly", "", "Single small round nuclear remnants (purple) inside red cells.", ["Single round dot", "Usually one per cell"], ["Platelet on a red cell", "Stain precipitate"]),
    R("pappenheimer", "Red blood cells", "Other findings", "Pappenheimer bodies", "pappenheimer", "count", "pappenheimer", "", "Small iron-containing granules in clusters at the cell periphery (confirmed with an iron stain).", ["Small clustered dots near the edge"], ["Basophilic stippling", "Howell-Jolly bodies"]),
    R("rouleaux", "Red blood cells", "Other findings", "Rouleaux formation", "rouleaux", "grade", "rouleaux", "rouleaux", "Red cells stacked like coins, usually in the thicker part of the film.", ["Stacks of cells", "Blue background may be seen"], ["Thick-area overlap", "Agglutination (irregular clusters)"]),
    R("agglutination", "Red blood cells", "Other findings", "Agglutination", "agglutination", "grade", "agglutination", "", "Irregular clumps (“bunches of grapes”) of red cells, not stacked.", ["Irregular clusters"], ["Rouleaux", "Overlap in thick area"]),
    R("parasites", "Red blood cells", "Other findings", "Intracellular parasites (e.g. malaria)", "parasites", "count", "parasites", "malaria", "Ring forms or other stages inside red cells. Suspected parasites need urgent confirmation by an experienced observer and appropriate testing.", ["Ring with dot", "Cell may be enlarged or stippled"], ["Platelets overlying cells", "Stain precipitate", "Howell-Jolly bodies"], true),
    R("toxic", "White blood cells", "Neutrophils", "Toxic granulation", "toxic", "grade", "toxic granulation", "toxic_changes", "Coarse, dark purple granules in neutrophil cytoplasm.", ["Dark coarse granules", "Often with Döhle bodies / vacuoles"], ["Stain precipitate", "Basophil granules"]),
    R("dohle", "White blood cells", "Neutrophils", "Döhle bodies", "dohle", "grade", "döhle bodies", "toxic_changes", "Pale blue-grey cytoplasmic inclusions near the periphery of neutrophils.", ["Pale blue patches"], ["Stain precipitate", "Platelet overlying a cell"]),
    R("vacuoles", "White blood cells", "Neutrophils", "Cytoplasmic vacuolation", "vacuoles", "grade", "vacuolation", "toxic_changes", "Clear, round spaces in the cytoplasm of neutrophils or monocytes.", ["Clear round holes"], ["Storage artefact (EDTA delay)", "Lysed cells"]),
    R("hyperseg", "White blood cells", "Neutrophils", "Hypersegmented neutrophils", "hyperseg", "lobes", "hypersegmented neutrophils", "megaloblastic", "Neutrophils with six or more nuclear lobes (or many cells with five or more).", ["≥ 6 lobes"], ["Normal ageing neutrophils", "Smear artefact"]),
    R("hyposeg", "White blood cells", "Neutrophils", "Hyposegmented neutrophils", "hyposeg", "count", "pelger", "", "Neutrophils with a bilobed (“spectacle-like”) or round nucleus and condensed chromatin (Pelger–Huët-type).", ["Bilobed nucleus", "Coarse chromatin"], ["Band neutrophils (left shift)", "Drug effect"]),
    R("atypical", "White blood cells", "Lymphocytes", "Atypical lymphocytes", "atypical", "count", "atypical lymphocytes", "reactive_lymphocytes", "Large lymphoid cells with abundant, often basophilic cytoplasm and variable nuclei.", ["Large cell", "Irregular outline", "Basophilic cytoplasm"], ["Monocytes", "Blasts"]),
    R("reactive", "White blood cells", "Lymphocytes", "Reactive lymphocytes", "reactive", "count", "reactive lymphocytes", "reactive_lymphocytes", "Enlarged lymphocytes with abundant blue cytoplasm that indents neighbouring red cells; common in viral infection.", ["Abundant blue cytoplasm", "Indents red cells"], ["Atypical/malignant lymphocytes", "Monocytes"]),
    R("immature", "White blood cells", "Immature cells", "Immature granulocytes", "immature", "count", "left shift", "left_shift", "Band forms, metamyelocytes, myelocytes or promyelocytes in the blood.", ["Kidney-shaped / round nuclei", "Granular cytoplasm"], ["Monocytes", "Toxic neutrophils"]),
    R("blast", "White blood cells", "Immature cells", "Blast-like cells", "blast", "count", "blasts", "blasts", "Large cells with a high nuclear:cytoplasmic ratio, fine chromatin and nucleoli. Their presence needs urgent expert review.", ["High N:C ratio", "Fine chromatin", "Nucleoli"], ["Reactive lymphocytes", "Monocytes", "Plasma cells"], true),
    R("pltGiant", "Platelets", "Size", "Giant platelets", "pltGiant", "count", "giant platelets", "", "Platelets as large as or larger than a red cell.", ["Red-cell-sized platelet with granules"], ["Lymphocyte fragments", "Stain precipitate"]),
    R("pltLarge", "Platelets", "Size", "Large platelets", "pltLarge", "count", "large platelets", "", "Platelets about half to one red-cell diameter.", ["Larger-than-normal platelets"], ["Giant platelets", "Overlying platelets"]),
    R("pltClump", "Platelets", "Distribution", "Platelet clumping", "pltClump", "distrib", "platelet clumps", "platelet_clumps", "Aggregates of platelets, which may cause a falsely low automated count.", ["Clusters of platelets"], ["Fibrin strands", "Stain debris"]),
    R("pltAgranular", "Platelets", "Granularity", "Reduced platelet granularity", "pltAgranular", "grade", "hypogranular platelets", "", "Pale grey-blue platelets with few or no granules.", ["Pale, grey-blue, agranular"], ["Stain variation", "Immature platelets"]),
    R("pltDistrib", "Platelets", "Distribution", "Abnormal platelet distribution", "pltDistrib", "distrib", "", "", "Uneven distribution, such as platelets accumulating at the film edges or in clusters.", ["Uneven spread across the film"], ["Normal feathered-edge variation", "Clumping"])
  ];

  BTI.MORPH = T.map(a => ({ id: a[0], group: a[1], sub: a[2], label: a[3], scene: a[4], protocol: a[5], keyword: a[6], concept: a[7], desc: a[8], features: a[9], mimics: a[10], urgent: !!a[11] }));
  BTI.MORPH_BY_ID = Object.fromEntries(BTI.MORPH.map(m => [m.id, m]));
  BTI.MORPH_GROUPS = ["Red blood cells", "White blood cells", "Platelets"];
  BTI.morphSvg = function (id) { seed = 7 + id.length * 13; const sc = SCENES[BTI.MORPH_BY_ID[id] ? BTI.MORPH_BY_ID[id].scene : id]; return sc ? bg(sc()) : ""; };
  BTI.morphGrades = () => (BTI.store.get("morphGrades", null) || GRADES);
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
