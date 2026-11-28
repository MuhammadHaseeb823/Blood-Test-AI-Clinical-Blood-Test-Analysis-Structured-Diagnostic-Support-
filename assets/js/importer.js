/* Batch-import engine (no DOM): turns CSV / TSV / TXT / JSON / XML / XLSX / DOCX / PDF / images into candidate records.
   Every extracted value carries its original text, unit, confidence and validation flags; nothing is imported silently.
   - CSV/TXT/JSON/XML/XLSX/DOCX parsing is fully local and unit-tested.
   - PDF text (PDF.js) and OCR (Tesseract.js) are loaded from a CDN at run time; they are NOT available offline and have
     not been validated against real scanned reports — OCR output is always marked "verify". */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9%#]/g, "");

  /* ---------- parameter name resolution ---------- */
  const FAM = { /* differential families: abs param id + percent param id */
    neutrophil: { abs: "neu", pct: "neup", names: ["neutrophils", "neutrophil", "neut", "neu", "polymorphs", "polys", "segmentedneutrophils", "absoluteneutrophilcount", "anc", "neutrophilcount"] },
    lymphocyte: { abs: "lym", pct: "lymp", names: ["lymphocytes", "lymphocyte", "lymph", "lym", "lymphs", "absolutelymphocytecount", "alc", "lymphocytecount"] },
    monocyte: { abs: "mon", pct: "monp", names: ["monocytes", "monocyte", "mono", "mon", "absolutemonocytecount", "monocytecount"] },
    eosinophil: { abs: "eos", pct: "eosp", names: ["eosinophils", "eosinophil", "eos", "eosin", "absoluteeosinophilcount", "aec", "eosinophilcount"] },
    basophil: { abs: "bas", pct: "basp", names: ["basophils", "basophil", "baso", "bas", "absolutebasophilcount", "basophilcount"] },
    retic: { abs: "reta", pct: "retp", names: ["reticulocytes", "reticulocyte", "retic", "retics", "reticulocytecount", "reticcount"] }
  };
  const SIMPLE = {
    wbc: ["wbc", "whitebloodcell", "whitebloodcells", "whitecellcount", "whitebloodcellcount", "whitecells", "totalwbc", "totalwbccount", "totalleucocytecount", "totalleukocytecount", "tlc", "leucocytes", "leukocytes", "leucocytecount", "leukocytecount", "totalwhitecellcount", "wbccount", "whitecount"],
    rbc: ["rbc", "redbloodcell", "redbloodcells", "redcellcount", "redbloodcellcount", "erythrocytes", "rbccount", "redcells", "totalrbc"],
    hb: ["hb", "hgb", "haemoglobin", "hemoglobin", "hbg", "hgbconc"],
    hct: ["hct", "pcv", "haematocrit", "hematocrit", "packedcellvolume"],
    mcv: ["mcv", "meancellvolume", "meancorpuscularvolume"],
    mch: ["mch", "meancellhaemoglobin", "meancellhemoglobin", "meancorpuscularhemoglobin", "meancorpuscularhaemoglobin"],
    mchc: ["mchc", "meancellhaemoglobinconcentration", "meancorpuscularhemoglobinconcentration", "meancorpuscularhaemoglobinconcentration"],
    rdw: ["rdw", "rdwcv", "rdw-cv", "redcelldistributionwidth", "rdwcv%"],
    rdwsd: ["rdwsd", "rdw-sd"],
    plt: ["plt", "platelets", "platelet", "plateletcount", "thrombocytes", "pltcount", "totalplatelets"],
    mpv: ["mpv", "meanplateletvolume"],
    bandp: ["bands", "band", "bandneutrophils", "stabs", "bandforms", "band%", "bands%"],
    ferr: ["ferritin", "serumferritin"], iron: ["iron", "serumiron", "feserum"], tibc: ["tibc", "totalironbindingcapacity"],
    b12: ["b12", "vitaminb12", "cobalamin", "serumb12", "vitb12"], fol: ["folate", "serumfolate", "folicacid", "vitaminb9"],
    urea: ["urea", "bun", "bloodurea", "bloodureanitrogen"], creat: ["creatinine", "creat", "scr", "serumcreatinine"],
    ca: ["calcium", "ca", "serumcalcium", "totalcalcium"], uric: ["uricacid", "urate", "serumuricacid"], bili: ["bilirubin", "bili", "totalbilirubin", "tbil"],
    alp: ["alp", "alkalinephosphatase", "alkphos"], alb: ["albumin", "alb", "serumalbumin"], crp: ["crp", "creactiveprotein", "c-reactiveprotein"], ldh: ["ldh", "lactatedehydrogenase", "lactatedehydrogenaseldh"], esr: ["esr", "erythrocytesedimentationrate", "sedrate"]
  };
  const ALIAS = {}; Object.entries(SIMPLE).forEach(([id, l]) => l.forEach(a => { ALIAS[norm(a)] = id; }));
  try { const ca = BTI.store.get("aliases", {}); Object.keys(ca).forEach(k => { if (BTI.BY_ID[ca[k]]) ALIAS[norm(k)] = ca[k]; }); } catch (e) { } /* user-defined test aliases (Test dictionary page) */
  const FAMIDX = {}; Object.entries(FAM).forEach(([f, d]) => d.names.forEach(n => { FAMIDX[norm(n)] = f; }));
  const PCT_HINT = /%|percent|pct|relative/i, ABS_HINT = /#|abs|absolute|count|\bno\b|number/i;

  /* returns { id, inferred? } | null */
  function resolveName(rawName, unitStr, value) {
    const text = String(rawName || ""), inner = (text.match(/\(([^)]+)\)/g) || []).map(s => s.slice(1, -1)), outer = text.replace(/\([^)]*\)/g, " ");
    const cands = [outer].concat(inner, [text]);
    const pctWord = PCT_HINT.test(text) || /^\s*%/.test(unitStr || ""), absWord = ABS_HINT.test(text.replace(/\bno\.?\s*$/i, ""));
    for (const c of cands) {
      const base = norm(c.replace(/%|#|percent|pct|absolute|abs\b|count|relative/gi, "")), full = norm(c);
      if (ALIAS[full] && !FAMIDX[full]) return { id: ALIAS[full] };
      const fam = FAMIDX[base] || FAMIDX[full];
      if (fam) {
        const f = FAM[fam]; if (/^(anc|alc|aec)$/.test(base)) return { id: f.abs };
        if (pctWord || (unitStr && /^\s*%/.test(unitStr))) return { id: f.pct };
        if (absWord) return { id: f.abs };
        if (unitStr && BTI.units.recognise(f.abs, unitStr)) return { id: f.abs };
        if (value != null) return { id: value >= 30 ? f.pct : f.abs, inferred: `${f.abs === "reta" ? "Reticulocyte" : "Differential"} reported without % or absolute marker — treated as ${value >= 30 ? "percentage" : "absolute count"} from the value; confirm.` };
        return { id: f.abs, inferred: "Differential type not stated — absolute count assumed; confirm." };
      }
      if (ALIAS[base]) return { id: ALIAS[base] };
      if (ALIAS[full]) return { id: ALIAS[full] };
    }
    return null;
  }

  /* ---------- unit + row building ---------- */
  function mkRow(p, rawName, raw, unitStr, extra) {
    return Object.assign({ id: p.id, rawName: String(rawName || "").trim(), raw, unitStr: String(unitStr || "").trim(), unitLabel: null, value: null, flags: [], conf: 1 }, extra || {});
  }
  const confLevel = c => c >= 0.85 ? "high" : c >= 0.6 ? "medium" : "low";
  const flag = (row, t, m) => { if (!row.flags.some(f => f.m === m)) row.flags.push({ t, m }); };
  /* policy: "ask" (default) | "assume" */
  function finalizeRow(row, policy, ocr) {
    const p = BTI.BY_ID[row.id]; row.flags = row.flags.filter(f => f.keep); row.value = null; row.unitLabel = null;
    if (!Number.isFinite(row.raw)) { flag(row, "err", "Value is not a number."); return row; }
    if (row.unitStr) {
      row.unitLabel = BTI.units.recognise(p.id, row.unitStr);
      if (!row.unitLabel) flag(row, "err", `Unit “${row.unitStr}” is not recognised for ${p.n}. Choose the correct unit.`);
    } else if (row.chosenUnit) row.unitLabel = row.chosenUnit;
    else if (policy === "assume") { row.unitLabel = BTI.units.internal(p.id); flag(row, "warn", `Unit not stated — standard unit (${row.unitLabel}) assumed; confirm.`); }
    else flag(row, "err", "Unit not stated — choose the unit (nothing is assumed).");
    if (row.chosenUnit) row.unitLabel = row.chosenUnit;
    if (row.unitLabel) {
      row.value = BTI.units.toInternal(p.id, row.raw, row.unitLabel);
      if (row.value != null && (row.value < p.pl[0] || row.value > p.pl[1])) {
        const alt = BTI.units.list(p.id).filter(u => u !== row.unitLabel).find(u => { const v = BTI.units.toInternal(p.id, row.raw, u); return v >= p.pl[0] && v <= p.pl[1]; });
        flag(row, "warn", `Implausible value (${BTI.fmt(row.value)} ${p.u})${alt ? ` — looks more like ${alt}` : ""}. Check units and entry.`);
      }
    }
    if (row.inferred) flag(row, "warn", row.inferred);
    if (ocr) flag(row, "warn", "Read by OCR — verify against the source.");
    /* confidence: starts high; each uncertainty lowers it. Low-confidence results must be verified by a person before import. */
    let c = 1;
    if (row.inferred) c = Math.min(c, 0.8);
    if (row.flags.some(f => /standard unit .* assumed/.test(f.m))) c = Math.min(c, 0.6);
    if (row.flags.some(f => /^Implausible/.test(f.m))) c = Math.min(c, 0.4);
    if (ocr) c = Math.min(c, 0.7) - (c < 1 ? 0.2 : 0);
    row.conf = Math.max(0.1, Math.round(c * 100) / 100); row.confLevel = confLevel(row.conf);
    if (row.confLevel === "low" && !row.verified && !row.excluded) flag(row, "err", "Low confidence — check against the source, then tick “verified”.");
    return row;
  }

  /* ---------- patient fields ---------- */
  const normDate = s => {
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (m) return s;
    m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s); if (!m) return "";
    let [, d, mo, y] = m; if (y.length === 2) y = (+y > 69 ? "19" : "20") + y; if (+mo > 12 && +d <= 12) [d, mo] = [mo, d]; /* dd/mm/yyyy assumed unless impossible */
    if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return ""; return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  const ageUnit = u => !u ? "years" : /^d/i.test(u) ? "days" : /^m/i.test(u) ? "months" : "years";
  const sexOf = s => { s = String(s || "").trim().toLowerCase(); return /^(m|male|man|boy)$/.test(s) ? "M" : /^(f|female|woman|girl)$/.test(s) ? "F" : ""; };
  const ID_RX = /(?:patient\s*id|\bpid\b|\bmrn\b|hospital\s*(?:no|number)\.?|\buhid\b|\blab\s*(?:no|number)\.?|\bid)\s*(?:no\.?)?\s*[:#=]\s*([A-Za-z0-9][A-Za-z0-9\-_\/]{1,24})/ig;
  function textPatient(t) {
    const p = {}; let m;
    ID_RX.lastIndex = 0; m = ID_RX.exec(t); if (m) p.id = m[1];
    m = /(?:patient\s*name|\bname)\s*[:=]\s*([A-Za-z][A-Za-z .'\-]{1,48}?)(?=\s{2,}|\t|\||,|;|\r|\n|$|\s+(?:age|sex|gender|id|dob|date|mrn|pid))/i.exec(t); if (m) p.name = m[1].trim();
    m = /\bage\b\s*(?:\/\s*sex)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(years?|yrs?|y|months?|mos?|m|days?|d)?\b(?:\s*\/\s*(male|female|m|f)\b)?/i.exec(t);
    if (m) { p.age_value = parseFloat(m[1]); p.age_unit = ageUnit(m[2]); if (m[3]) p.gender = sexOf(m[3]); }
    if (!p.gender) { m = /(?:\bsex|\bgender)\s*[:=]\s*(male|female|m|f)\b/i.exec(t); if (m) p.gender = sexOf(m[1]); }
    if (!p.gender) { m = /\b\d+\s*(?:y|yrs?|years?)\s*\/\s*(male|female|m|f)\b/i.exec(t); if (m) p.gender = sexOf(m[1]); }
    m = /(?:sample|specimen|collect\w*|received|reported|\bdate)(?:\s*(?:date|on|time))?\s*[:=]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i.exec(t); if (m) p.sample_date = normDate(m[1]);
    m = /(?:laborator(?:y|ies)|\blab|centre|center)\s*(?:name)?\s*[:=]\s*([^\r\n|;\t]{2,60})/i.exec(t); if (m) p.laboratory = m[1].trim();
    return p;
  }
  const HDR_PAT = { id: ["patientid", "id", "mrn", "pid", "uhid", "labno", "patientno", "hospitalno", "patient"], name: ["name", "patientname"], age: ["age", "ageyears", "ageyrs"], ageunit: ["ageunit"], gender: ["sex", "gender"], date: ["date", "sampledate", "collectiondate", "collected", "collecteddate", "datecollected", "testdate", "samplecollectiondate"], lab: ["lab", "laboratory", "labname"] };
  const patKey = h => { const n = norm(h); return Object.keys(HDR_PAT).find(k => HDR_PAT[k].includes(n)) || null; };
  function setPat(p, k, v) {
    if (v == null || String(v).trim() === "") return; v = String(v).trim();
    if (k === "id") p.id = v; else if (k === "name") p.name = v; else if (k === "gender") p.gender = sexOf(v) || p.gender;
    else if (k === "age") { const m = /^(\d+(?:\.\d+)?)\s*(years?|yrs?|y|months?|mos?|m|days?|d)?$/i.exec(v); if (m) { p.age_value = parseFloat(m[1]); if (m[2]) p.age_unit = ageUnit(m[2]); else p.age_unit = p.age_unit || "years"; } }
    else if (k === "ageunit") p.age_unit = ageUnit(v); else if (k === "date") p.sample_date = normDate(v) || ""; else if (k === "lab") p.laboratory = v;
  }
  const num = v => { if (typeof v === "number") return v; if (v == null) return NaN; const s = String(v).trim().replace(/^[<>≤≥]\s*/, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, ""); return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN; };

  /* ---------- text report → rows ---------- */
  const NUMTOK = /(?:^|[\s:=\t|])([<>]?\s?-?\d+(?:[.,]\d+)?)(?=$|[\s\t|(\[*]|[A-Za-z%\/µμ×])/;
  function parseLine(line, ctx) {
    const l = line.replace(/ /g, " ").trim(); if (l.length < 3) return null;
    const m = NUMTOK.exec(l); if (!m) return null;
    const idx = m.index + m[0].indexOf(m[1]), name = l.slice(0, idx).replace(/[:=|\t]+\s*$/, "").trim(), rest = l.slice(idx + m[1].length).trim();
    if (!name || !/[A-Za-z]/.test(name) || name.length > 60) return null;
    const value = num(m[1]); if (!Number.isFinite(value)) return null;
    /* unit: try 1–3 tokens against the unit tables once the parameter is known */
    const toks = rest.replace(/^[|\t]+/, "").split(/[\s\t|]+/).filter(Boolean);
    let unitStr = ""; const r0 = resolveName(name, toks[0], value); if (!r0) return { unmatched: l };
    for (let n = Math.min(3, toks.length); n >= 1; n--) { const cand = toks.slice(0, n).join(" "); if (BTI.units.recognise(r0.id, cand)) { unitStr = cand; break; } }
    if (!unitStr && toks[0] && /^[A-Za-zµμ%×\/^\d]+[\/%][A-Za-zµμ\d^]*$|^%$/.test(toks[0]) && !/^[\d.\-–]+$/.test(toks[0])) unitStr = toks[0];
    const r = resolveName(name, unitStr, value); const p = BTI.BY_ID[r.id];
    return { row: mkRow(p, name, value, unitStr, { inferred: r.inferred, line: l }) };
  }
  function recordsFromText(text, file, opts) {
    opts = opts || {}; const out = [];
    /* split into several patients if more than one distinct ID appears */
    const ids = []; ID_RX.lastIndex = 0; let m; while ((m = ID_RX.exec(text))) ids.push({ id: m[1], at: m.index });
    const distinct = Array.from(new Set(ids.map(x => x.id)));
    let segs = [text];
    if (distinct.length > 1) { segs = []; const starts = []; ids.forEach(x => { if (!starts.length || ids.find(y => y.at === x.at).id !== (starts[starts.length - 1].id)) starts.push(x); }); starts.forEach((s, i) => segs.push(text.slice(i === 0 ? 0 : s.at, i + 1 < starts.length ? starts[i + 1].at : undefined))); }
    segs.forEach((seg, si) => {
      const rec = { file, ocr: !!opts.ocr, patient: textPatient(seg), rows: [], unrecognised: [], warnings: [], source: opts.source || "text" };
      if (distinct.length > 1) rec.warnings.push(`File contains ${distinct.length} patient identifiers — split into separate records (part ${si + 1}).`);
      seg.split(/\r?\n/).forEach(line => { const r = parseLine(line, rec); if (!r) return; if (r.row) rec.rows.push(r.row); else if (r.unmatched && /\d/.test(r.unmatched) && !/(?:patient|name|age|sex|gender|date|\bid\b|mrn|page|phone|tel|lab\b|ref)/i.test(r.unmatched)) rec.unrecognised.push(r.unmatched.slice(0, 90)); });
      if (rec.rows.length || Object.keys(rec.patient).length) out.push(rec);
    });
    return out;
  }

  /* ---------- tables (CSV / XLSX) ---------- */
  function parseDelimited(text) {
    const first = text.split(/\r?\n/, 5).join("\n"), delim = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === delim) { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; } else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); } return rows.filter(r => r.some(x => String(x).trim() !== ""));
  }
  function headerInfo(h) {
    const raw = String(h == null ? "" : h).trim(), pk = patKey(raw); if (pk) return { pat: pk };
    let unit = "", name = raw, m = /^(.*?)\s*[\(\[]\s*([^\)\]]+)\s*[\)\]]\s*$/.exec(raw);
    if (m && BTI.units && m[2]) { const r0 = resolveName(m[1], m[2], null); if (r0 && BTI.units.recognise(r0.id, m[2])) { name = m[1]; unit = m[2]; } }
    if (!unit) { m = /^(.*?)\s*[,\/]\s*((?:g|x|×|10|fl|pg|%|µ|mmol|umol|ng|mg|u|iu)[^,]*)$/i.exec(raw); if (m) { const r0 = resolveName(m[1], m[2], null); if (r0 && BTI.units.recognise(r0.id, m[2])) { name = m[1]; unit = m[2]; } } }
    const r = resolveName(name, unit, null); return r ? { id: r.id, unit, name, inferred: r.inferred } : { unknown: raw };
  }
  function recordsFromTable(rows, file, opts) {
    opts = opts || {}; if (rows.length < 2) return rows.length ? recordsFromText(rows.map(r => r.join("\t")).join("\n"), file, opts) : [];
    /* find header row among first 6 rows: the one with most recognised headers */
    let hi = 0, best = -1; rows.slice(0, 6).forEach((r, i) => { const s = r.filter(c => { const h = headerInfo(c); return h.id || h.pat; }).length; if (s > best) { best = s; hi = i; } });
    const head = rows[hi].map(headerInfo), data = rows.slice(hi + 1), names = rows[hi].map(h => norm(h));
    const col = (...keys) => { for (const k of keys) { const i = names.indexOf(k); if (i >= 0) return i; } return -1; }; /* earlier keys win: a “Name” (patient) column must not beat a “Test” column */
    const cT = col("test", "parameter", "analyte", "testname", "name", "investigation"), cV = col("value", "result", "results", "observedvalue"), cU = col("unit", "units"), cR = col("reference", "referencerange", "range", "normalrange", "refrange");
    const longFmt = cT >= 0 && cV >= 0 && head.filter(h => h.id).length < 2;
    const recs = [];
    if (longFmt) {
      const byKey = new Map();
      data.forEach(r => {
        const pat = {}; head.forEach((h, i) => { if (h.pat && h.pat !== "name") setPat(pat, h.pat, r[i]); else if (h.pat === "name" && i !== cT) setPat(pat, "name", r[i]); });
        const key = pat.id || pat.name || "_"; if (!byKey.has(key)) byKey.set(key, { file, ocr: !!opts.ocr, patient: pat, rows: [], unrecognised: [], warnings: [], source: opts.source || "table" });
        const rec = byKey.get(key); Object.keys(pat).forEach(k => { if (rec.patient[k] == null) rec.patient[k] = pat[k]; });
        const nm = r[cT], vv = num(r[cV]), us = cU >= 0 ? r[cU] : "";
        if (!String(nm || "").trim() || !Number.isFinite(vv)) return;
        const rr = resolveName(nm, us, vv); if (!rr) { rec.unrecognised.push(`${String(nm).slice(0, 40)} ${r[cV]} ${us || ""}`.trim()); return; }
        rec.rows.push(mkRow(BTI.BY_ID[rr.id], nm, vv, us, { inferred: rr.inferred }));
      });
      byKey.forEach(r => recs.push(r)); return recs;
    }
    if (head.filter(h => h.id).length >= 1) {
      data.forEach(r => {
        const rec = { file, ocr: !!opts.ocr, patient: {}, rows: [], unrecognised: [], warnings: [], source: opts.source || "table" };
        head.forEach((h, i) => {
          const c = r[i]; if (c == null || String(c).trim() === "") return;
          if (h.pat) setPat(rec.patient, h.pat, c);
          else if (h.id) { let v = num(c), us = h.unit; if (!Number.isFinite(v)) { const m = /^\s*([<>]?\s*-?\d+(?:[.,]\d+)?)\s*(\S.*)?$/.exec(String(c)); if (m) { v = num(m[1]); if (!us && m[2]) us = m[2]; } } if (Number.isFinite(v)) { const rr = resolveName(h.name, us, v) || { id: h.id }; rec.rows.push(mkRow(BTI.BY_ID[rr.id], rows[hi][i], v, us, { inferred: rr.inferred })); } }
          else if (h.unknown && Number.isFinite(num(c))) rec.unrecognised.push(`${h.unknown} ${c}`);
        });
        if (rec.rows.length) recs.push(rec);
      });
      return recs;
    }
    return recordsFromText(rows.map(r => r.join("\t")).join("\n"), file, opts);
  }

  /* ---------- JSON ---------- */
  function objToRecord(o, file) {
    const rec = { file, patient: {}, rows: [], unrecognised: [], warnings: [], source: "json" };
    const put = (name, v, unit) => {
      let val = v, us = unit || ""; if (v && typeof v === "object") { val = v.value != null ? v.value : v.result; us = v.unit || v.units || us; }
      const n = num(val); if (!Number.isFinite(n)) return; const r = resolveName(name, us, n);
      if (!r) { rec.unrecognised.push(`${String(name).slice(0, 40)} ${val}`); return; } rec.rows.push(mkRow(BTI.BY_ID[r.id], name, n, us, { inferred: r.inferred }));
    };
    const scan = (obj, depth) => {
      Object.keys(obj).forEach(k => {
        const v = obj[k], pk = patKey(k);
        if (pk && (typeof v !== "object" || v == null)) { setPat(rec.patient, pk, v); return; }
        if (k.toLowerCase() === "patient" && v && typeof v === "object") { scan(v, depth + 1); return; }
        if (Array.isArray(v) && v.every(x => x && typeof x === "object")) { v.forEach(it => { const nm = it.test || it.name || it.parameter || it.analyte || it.code, vv = it.value != null ? it.value : it.result; if (nm != null && vv != null) put(nm, vv, it.unit || it.units); }); return; }
        if (v && typeof v === "object" && !Array.isArray(v)) { if (v.value != null || v.result != null) put(k, v); else if (depth < 3) scan(v, depth + 1); return; }
        if (typeof v === "number" || (typeof v === "string" && Number.isFinite(num(v)))) put(k, v);
      });
    };
    scan(o, 0); return rec;
  }
  /* ---------- FHIR R4 (Bundle / Observation / DiagnosticReport JSON) ---------- */
  const LOINC = { "718-7": "hb", "789-8": "rbc", "4544-3": "hct", "787-2": "mcv", "785-6": "mch", "786-4": "mchc", "788-0": "rdw", "21000-5": "rdwsd", "6690-2": "wbc", "777-3": "plt", "751-8": "neu", "731-0": "lym", "742-7": "mon", "711-2": "eos", "704-7": "bas", "770-8": "neup", "736-9": "lymp", "5905-5": "monp", "713-8": "eosp", "706-2": "basp", "32623-1": "mpv", "17849-1": "retp", "2276-4": "ferr", "2498-4": "iron", "2500-7": "tibc" };
  function recordsFromFHIR(j, file) {
    const res = []; (function walk(x) { if (!x) return; if (x.resourceType === "Bundle") (x.entry || []).forEach(e => walk(e.resource)); else if (x.resourceType) res.push(x); })(j);
    const pats = {}; res.filter(r => r.resourceType === "Patient").forEach(p => { pats[p.id] = p; pats["Patient/" + p.id] = p; });
    const byKey = {}, out = [];
    res.filter(r => r.resourceType === "Observation" && r.valueQuantity && Number.isFinite(+r.valueQuantity.value)).forEach(o => {
      const ref = (o.subject && o.subject.reference) || "unknown", date = String(o.effectiveDateTime || (o.effectivePeriod && o.effectivePeriod.start) || "").slice(0, 10), key = ref + "|" + date;
      let rec = byKey[key]; if (!rec) { rec = byKey[key] = { file, patient: {}, rows: [], unrecognised: [], warnings: [], source: "fhir" }; out.push(rec);
        const p = pats[ref]; const idv = (p && ((p.identifier || [])[0] || {}).value) || ref.replace(/^Patient\//, ""); setPat(rec.patient, "id", idv);
        if (p) { const nm = (p.name || [])[0]; if (nm) setPat(rec.patient, "name", [(nm.given || []).join(" "), nm.family].filter(Boolean).join(" ") || nm.text || ""); setPat(rec.patient, "gender", p.gender === "male" ? "M" : p.gender === "female" ? "F" : ""); rec.dob = p.birthDate; }
        if (date) setPat(rec.patient, "date", date);
        if (rec.dob && date) { const y = (Date.parse(date) - Date.parse(rec.dob)) / 31557600000; if (y >= 0 && y < 130) { rec.patient.age_value = y < 2 ? Math.round(y * 12) : Math.round(y * 10) / 10; rec.patient.age_unit = y < 2 ? "months" : "years"; } }
      }
      const codings = (o.code && o.code.coding) || [], lo = codings.find(c => LOINC[c.code]), v = +o.valueQuantity.value, us = o.valueQuantity.unit || o.valueQuantity.code || "";
      const label = (o.code && (o.code.text || (codings[0] || {}).display)) || (codings[0] || {}).code || "";
      let id = lo ? LOINC[lo.code] : null; if (!id) { const r = resolveName(label, us, v); id = r ? r.id : null; }
      if (id && BTI.BY_ID[id]) rec.rows.push(mkRow(BTI.BY_ID[id], label || (lo && lo.code), v, us, lo ? {} : { inferred: "Test matched by name (no known LOINC code) — confirm." })); else rec.unrecognised.push({ name: label, value: v, unit: us });
    });
    return out.filter(r => r.rows.length || r.unrecognised.length);
  }

  function recordsFromJSON(j, file) {
    if (j && !Array.isArray(j) && (j.resourceType === "Bundle" || j.resourceType === "Observation")) return recordsFromFHIR(j.resourceType === "Observation" ? { resourceType: "Bundle", entry: [{ resource: j }] } : j, file);
    let list; if (Array.isArray(j)) list = j.filter(x => x && typeof x === "object");
    else { const k = ["patients", "records", "reports", "samples", "cases", "data", "entries"].find(x => Array.isArray(j[x]) && j[x].every(y => y && typeof y === "object")); list = k ? j[k] : [j]; }
    return list.map(o => objToRecord(o, file)).filter(r => r.rows.length || r.unrecognised.length);
  }

  /* ---------- XML (small tolerant parser) ---------- */
  function parseXML(src) {
    const root = { tag: "#root", attrs: {}, children: [], text: "" }, stack = [root]; const rx = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g; let m;
    const dec = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    while ((m = rx.exec(src))) {
      if (m[1] !== undefined) stack[stack.length - 1].text += m[1];
      else if (m[2]) { if (stack.length > 1) stack.pop(); }
      else if (m[3]) { const el = { tag: m[3].replace(/^.*:/, ""), attrs: {}, children: [], text: "" }; (m[4] || "").replace(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, (_, k, a, b) => { el.attrs[k.replace(/^.*:/, "")] = dec(a != null ? a : b); }); stack[stack.length - 1].children.push(el); if (!m[5]) stack.push(el); }
      else if (m[6] !== undefined && stack.length) stack[stack.length - 1].text += dec(m[6]);
    }
    return root;
  }
  function recordsFromXML(src, file) {
    const tree = parseXML(src), RECTAGS = /^(patient|record|report|sample|case|specimen|result[s]?set|labreport|order)$/i, recs = [];
    const collect = el => {
      const rec = { file, patient: {}, rows: [], unrecognised: [], warnings: [], source: "xml" };
      const walk = (n, top) => {
        const tag = n.tag, leaf = !n.children.length, txt = n.text.trim();
        Object.keys(n.attrs).forEach(a => { const pk = patKey(a); if (pk) setPat(rec.patient, pk, n.attrs[a]); });
        if (leaf) {
          const pk = patKey(tag); if (pk && txt) { setPat(rec.patient, pk, txt); return; }
          const v = num(txt); if (Number.isFinite(v) && !top) { const us = n.attrs.unit || n.attrs.units || ""; const r = resolveName(tag, us, v); if (r) rec.rows.push(mkRow(BTI.BY_ID[r.id], tag, v, us, { inferred: r.inferred })); else if (!/^(age|id|page|count)$/i.test(tag)) rec.unrecognised.push(`${tag} ${txt}`); }
          return;
        }
        const kid = nm => n.children.find(c => nm.includes(norm(c.tag)) && !c.children.length), t = kid(["test", "name", "parameter", "analyte", "code"]) || (n.attrs.name ? { text: n.attrs.name } : null), vv = kid(["value", "result"]) || (n.attrs.value != null ? { text: n.attrs.value } : null), un = kid(["unit", "units"]);
        if (t && vv && num(String(vv.text).trim()) === num(String(vv.text).trim())) { const nm = String(t.text).trim(), v = num(String(vv.text).trim()), us = un ? un.text.trim() : (n.attrs.unit || (vv.attrs && vv.attrs.unit) || ""); if (Number.isFinite(v)) { const r = resolveName(nm, us, v); if (r) rec.rows.push(mkRow(BTI.BY_ID[r.id], nm, v, us, { inferred: r.inferred })); else rec.unrecognised.push(`${nm} ${v}`); return; } }
        n.children.forEach(c => walk(c, false));
      };
      walk(el, true); return rec;
    };
    const find = (n, acc) => { if (RECTAGS.test(n.tag) && n.children.length) acc.push(n); n.children.forEach(c => find(c, acc)); return acc; };
    const contains = (o, n) => o.children.some(c => c === n || contains(c, n));
    let cand = find(tree, []).map(n => ({ n, r: collect(n) })).filter(x => x.r.rows.length || x.r.unrecognised.length);
    cand = cand.filter(x => !cand.some(y => y !== x && contains(x.n, y.n))); /* innermost record nodes that hold results */
    if (!cand.length) { const r = collect(tree.children[0] || tree); if (r.rows.length || r.unrecognised.length) cand = [{ n: tree, r }]; }
    cand.forEach(x => recs.push(x.r));
    /* patient fields sitting in an ancestor of the record nodes */
    if (recs.length && !recs.some(r => r.patient.id)) { const top = collect({ tag: "#top", attrs: {}, children: tree.children.filter(c => !RECTAGS.test(c.tag)), text: "" }); recs.forEach(r => { Object.keys(top.patient).forEach(k => { if (r.patient[k] == null) r.patient[k] = top.patient[k]; }); }); }
    return recs;
  }


  /* ---------- HL7 v2 (ORU^R01 style) ---------- */
  function recordsFromHL7(src, file) {
    const segs = String(src).replace(/\r\n|\n/g, "\r").split("\r").map(x => x.trim()).filter(Boolean), recs = []; let cur = null, mapFor = null;
    const analyzers = BTI.store.get("analyzers", []);
    const comp = (f, i) => ((f || "").split("^")[i] || "").trim(), fld = (a, i) => a[i] != null ? a[i] : "";
    segs.forEach(seg => {
      const a = seg.split("|"), t = a[0];
      if (t === "MSH") { cur = { file, patient: {}, rows: [], unrecognised: [], warnings: [], source: "hl7" }; recs.push(cur); const app = comp(fld(a, 2), 0); mapFor = analyzers.find(x => x.sendingApp && x.sendingApp.toLowerCase() === app.toLowerCase()) || null; cur.analyzer = mapFor ? mapFor.name : (app || ""); if (!mapFor && app) cur.warnings.push("Sending application “" + app + "” is not registered in Analyzer integration; test names were matched by dictionary only."); }
      else if (!cur) return;
      else if (t === "PID") { setPat(cur.patient, "id", comp(fld(a, 3), 0) || comp(fld(a, 2), 0)); const nm = fld(a, 5).split("^"); setPat(cur.patient, "name", [nm[1], nm[0]].filter(Boolean).join(" ")); setPat(cur.patient, "gender", fld(a, 8)); const dob = String(fld(a, 7)).slice(0, 8); if (/^\d{8}$/.test(dob)) cur.dob = dob.slice(0, 4) + "-" + dob.slice(4, 6) + "-" + dob.slice(6, 8); }
      else if (t === "OBR") { const d = String(fld(a, 7) || fld(a, 14)).slice(0, 8); if (/^\d{8}$/.test(d)) setPat(cur.patient, "date", d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8)); }
      else if (t === "OBX") {
        const code = comp(fld(a, 3), 0), text = comp(fld(a, 3), 1), v = num(fld(a, 5)), us = comp(fld(a, 6), 0) || fld(a, 6); if (!Number.isFinite(v)) return;
        const mapped = mapFor && mapFor.map && (mapFor.map[code] || mapFor.map[code.toUpperCase()]);
        let id = mapped || null; if (!id) { const r = resolveName(text || code, us, v) || resolveName(code, us, v); id = r ? r.id : null; }
        if (id && BTI.BY_ID[id]) cur.rows.push(mkRow(BTI.BY_ID[id], text || code, v, (mapped && mapFor.units && mapFor.units[code]) || us, mapped ? { viaAnalyzer: true } : {})); else cur.unrecognised.push({ name: (text || code) + (code && text ? " [" + code + "]" : ""), value: fld(a, 5), unit: us });
      }
    });
    if (cur && cur.dob && cur.patient.sample_date) { const y = (Date.parse(cur.patient.sample_date) - Date.parse(cur.dob)) / 31557600000; if (y >= 0 && y < 130) { cur.patient.age_value = y < 2 ? Math.round(y * 12) : Math.round(y * 10) / 10; cur.patient.age_unit = y < 2 ? "months" : "years"; } }
    recs.forEach(r => { if (r.dob && r.patient.sample_date && r.patient.age_value == null) { const y = (Date.parse(r.patient.sample_date) - Date.parse(r.dob)) / 31557600000; if (y >= 0 && y < 130) { r.patient.age_value = y < 2 ? Math.round(y * 12) : Math.round(y * 10) / 10; r.patient.age_unit = y < 2 ? "months" : "years"; } } });
    return recs.filter(r => r.rows.length || r.unrecognised.length);
  }

  /* ---------- ASTM E1394 (file import; live serial/TCP links need a gateway) ---------- */
  function recordsFromASTM(src, file) {
    const lines = String(src).replace(/\r\n|\n/g, "\r").split("\r").map(x => x.replace(/[\x02\x04\x05\x06\x15]/g, "").replace(/\x03[0-9A-Fa-f]{2}$/, "").replace(/\x17[0-9A-Fa-f]{2}$/, "").trim()).map(x => /^\d[HPORCLM]\|/.test(x) ? x.slice(1) : x).filter(Boolean);
    const analyzers = BTI.store.get("analyzers", []), comp = (f, i) => ((f || "").split("^")[i] || "").trim(), fld = (a, i) => a[i] != null ? a[i] : "";
    const dt = v => { const d = String(v || "").slice(0, 8); return /^\d{8}$/.test(d) ? d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8) : ""; };
    const recs = []; let cur = null, mapFor = null, sender = "", sampleDate = "";
    lines.forEach(line => {
      const a = line.split("|"), t = a[0];
      if (t === "H") { sender = comp(fld(a, 4), 0); mapFor = analyzers.find(x => x.sendingApp && x.sendingApp.toLowerCase() === sender.toLowerCase()) || null; sampleDate = dt(fld(a, 13)); }
      else if (t === "P") { cur = { file, patient: {}, rows: [], unrecognised: [], warnings: [], source: "astm", analyzer: mapFor ? mapFor.name : sender }; recs.push(cur); if (!mapFor && sender) cur.warnings.push("Sender “" + sender + "” is not registered in Analyzer integration; test names were matched by dictionary only."); setPat(cur.patient, "id", fld(a, 3) || fld(a, 2)); const nm = fld(a, 5).split("^"); setPat(cur.patient, "name", [nm[1], nm[0]].filter(Boolean).join(" ") || nm[0]); setPat(cur.patient, "gender", fld(a, 8)); const b = dt(fld(a, 7)); if (b) cur.dob = b.slice(0, 4) + "-" + b.slice(5, 7) + "-" + b.slice(8, 10); if (sampleDate) setPat(cur.patient, "date", sampleDate); }
      else if (t === "O" && cur) { const d = dt(fld(a, 7)); if (d) setPat(cur.patient, "date", d); }
      else if (t === "R" && cur) {
        const code = comp(fld(a, 2), 3) || comp(fld(a, 2), 0), v = num(fld(a, 3)), us = comp(fld(a, 4), 0) || fld(a, 4); if (!Number.isFinite(v)) return;
        const mapped = mapFor && mapFor.map && (mapFor.map[code] || mapFor.map[code.toUpperCase()]);
        let id = mapped || null; if (!id) { const r = resolveName(code, us, v); id = r ? r.id : null; }
        if (id && BTI.BY_ID[id]) cur.rows.push(mkRow(BTI.BY_ID[id], code, v, (mapped && mapFor.units && mapFor.units[code]) || us, mapped ? { viaAnalyzer: true } : {})); else cur.unrecognised.push({ name: code, value: fld(a, 3), unit: us });
      }
    });
    recs.forEach(r => { if (r.dob && r.patient.sample_date && r.patient.age_value == null) { const y = (Date.parse(r.patient.sample_date) - Date.parse(r.dob)) / 31557600000; if (y >= 0 && y < 130) { r.patient.age_value = y < 2 ? Math.round(y * 12) : Math.round(y * 10) / 10; r.patient.age_unit = y < 2 ? "months" : "years"; } } });
    return recs.filter(r => r.rows.length || r.unrecognised.length);
  }

  /* ---------- legacy .xls (OLE2 compound file + BIFF8) ---------- */
  function gridsFromXLS(ab) {
    const u8 = new Uint8Array(ab), dv = new DataView(ab.buffer ? ab.buffer : ab), u32 = o => dv.getUint32(o, true), u16 = o => dv.getUint16(o, true);
    if (u8.length < 512 || u32(0) !== 0xE011CFD0) throw new Error("Not a valid .xls (OLE2) file.");
    const ss = 1 << u16(30), mss = 1 << u16(32), nFat = u32(44), dirStart = u32(48), cutoff = u32(56), miniStart = u32(60), nMiniFat = u32(64), difStart = u32(68), nDif = u32(72);
    const sec = i => 512 + i * ss, fatSecs = []; for (let i = 0; i < 109 && fatSecs.length < nFat; i++) { const v = u32(76 + i * 4); if (v < 0xFFFFFFF0) fatSecs.push(v); }
    let dif = difStart; for (let d = 0; d < nDif && dif < 0xFFFFFFF0; d++) { const base = sec(dif); for (let i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) { const v = u32(base + i * 4); if (v < 0xFFFFFFF0) fatSecs.push(v); } dif = u32(base + ss - 4); }
    const fat = []; fatSecs.forEach(f => { for (let i = 0; i < ss / 4; i++) fat.push(u32(sec(f) + i * 4)); });
    const chain = (start, tbl) => { const out = []; let c = start, g = 0; while (c < 0xFFFFFFF0 && g++ < 1e6) { out.push(c); c = tbl[c]; } return out; };
    const readBig = (start, size) => { const out = new Uint8Array(size); let p = 0; chain(start, fat).forEach(c => { const n = Math.min(ss, size - p); if (n > 0) { out.set(u8.subarray(sec(c), sec(c) + n), p); p += n; } }); return out; };
    const dirB = readBig(dirStart, chain(dirStart, fat).length * ss), dd = new DataView(dirB.buffer), ents = [];
    for (let o = 0; o + 128 <= dirB.length; o += 128) { const nl = dd.getUint16(o + 64, true); if (!nl) continue; let nm = ""; for (let i = 0; i < nl / 2 - 1; i++) nm += String.fromCharCode(dd.getUint16(o + i * 2, true)); ents.push({ nm, type: dirB[o + 66], start: dd.getUint32(o + 116, true), size: dd.getUint32(o + 120, true) }); }
    const root = ents.find(e => e.type === 5), wbE = ents.find(e => /^(Workbook|Book)$/i.test(e.nm)); if (!wbE) throw new Error("No workbook stream found — this may be an encrypted or non-Excel file.");
    let wb;
    if (wbE.size >= cutoff) wb = readBig(wbE.start, wbE.size);
    else { const mini = readBig(root.start, root.size), mfat = []; chain(miniStart, fat).forEach(c => { for (let i = 0; i < ss / 4; i++) mfat.push(u32(sec(c) + i * 4)); }); wb = new Uint8Array(wbE.size); let p = 0; chain(wbE.start, mfat).forEach(c => { const n = Math.min(mss, wbE.size - p); if (n > 0) { wb.set(mini.subarray(c * mss, c * mss + n), p); p += n; } }); }
    /* BIFF records (CONTINUE records are kept separate for the shared-string table) */
    const w = new DataView(wb.buffer, wb.byteOffset, wb.byteLength), recs = []; for (let o = 0; o + 4 <= wb.length;) { const id = w.getUint16(o, true), len = w.getUint16(o + 2, true); recs.push({ id, o: o + 4, len }); o += 4 + len; }
    const sst = [];
    const si = recs.findIndex(r => r.id === 0xFC);
    if (si >= 0) {
      const parts = [recs[si]]; for (let k = si + 1; k < recs.length && recs[k].id === 0x3C; k++) parts.push(recs[k]);
      let pi = 0, off = parts[0].o + 8, end = parts[0].o + parts[0].len; const total = w.getUint32(parts[0].o + 4, true);
      const nextPart = () => { pi++; if (pi >= parts.length) return false; off = parts[pi].o; end = off + parts[pi].len; return true; };
      for (let n = 0; n < total && pi < parts.length; n++) {
        if (off + 3 > end && !nextPart()) break;
        const cch = w.getUint16(off, true), fl = wb[off + 2]; off += 3; let rt = 0, ex = 0;
        if (fl & 8) { rt = w.getUint16(off, true); off += 2; } if (fl & 4) { ex = w.getUint32(off, true); off += 4; }
        let hi = !!(fl & 1), str = "", rem = cch;
        while (rem > 0) {
          if (off >= end) { if (!nextPart()) break; hi = !!(wb[off] & 1); off += 1; }
          const bytes = hi ? 2 : 1, can = Math.min(rem, Math.floor((end - off) / bytes));
          for (let i = 0; i < can; i++) str += String.fromCharCode(hi ? w.getUint16(off + i * 2, true) : wb[off + i]); off += can * bytes; rem -= can;
        }
        off += rt * 4 + ex; while (off > end && nextPart()) off = off; sst.push(str);
      }
    }
    const rk = v => { let x; if (v & 2) x = v >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setUint32(4, v & 0xFFFFFFFC, true); x = b.getFloat64(0, true); } return (v & 1) ? x / 100 : x; };
    const sheets = []; let cur = null, bofDepth = 0;
    recs.forEach(r => {
      if (r.id === 0x809) { const t = w.getUint16(r.o + 2, true); bofDepth++; if (t === 0x10) { cur = []; sheets.push(cur); } }
      else if (r.id === 0x0A) bofDepth = Math.max(0, bofDepth - 1);
      else if (!cur) return;
      else { const set = (row, col, v) => { (cur[row] = cur[row] || [])[col] = v; };
        if (r.id === 0xFD) set(w.getUint16(r.o, true), w.getUint16(r.o + 2, true), sst[w.getUint32(r.o + 6, true)] || "");
        else if (r.id === 0x203) set(w.getUint16(r.o, true), w.getUint16(r.o + 2, true), String(w.getFloat64(r.o + 6, true)));
        else if (r.id === 0x27E) set(w.getUint16(r.o, true), w.getUint16(r.o + 2, true), String(rk(w.getUint32(r.o + 6, true))));
        else if (r.id === 0xBD) { const row = w.getUint16(r.o, true), c0 = w.getUint16(r.o + 2, true), n = (r.len - 6) / 6; for (let i = 0; i < n; i++) set(row, c0 + i, String(rk(w.getUint32(r.o + 4 + i * 6 + 2, true)))); }
        else if (r.id === 0x204) { const cch = w.getUint16(r.o + 6, true), f = wb[r.o + 8]; let t = ""; for (let i = 0; i < cch; i++) t += String.fromCharCode(f & 1 ? w.getUint16(r.o + 9 + i * 2, true) : wb[r.o + 9 + i]); set(w.getUint16(r.o, true), w.getUint16(r.o + 2, true), t); }
        else if (r.id === 0x06 && !(wb[r.o + 12] === 0xFF && wb[r.o + 13] === 0xFF)) set(w.getUint16(r.o, true), w.getUint16(r.o + 2, true), String(w.getFloat64(r.o + 6, true))); }
    });
    return sheets.map(g => Array.from(g, row => Array.from(row || [], v => v == null ? "" : v))).filter(g => g.length);
  }

  /* ---------- XLSX / DOCX ---------- */
  const xdec = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref), s = m[1]; let n = 0; for (let i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n - 1; };
  async function gridsFromXLSX(buf) {
    const z = await BTI.zip.read(buf), T = k => z[k] ? BTI.zip.text(z[k]) : "";
    const sst = []; (T("xl/sharedStrings.xml").match(/<si[\s>][\s\S]*?<\/si>/g) || []).forEach(si => sst.push(xdec((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, "")).join(""))));
    const names = Object.keys(z).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
    return names.map(n => {
      const grid = []; (T(n).match(/<row[\s>][\s\S]*?<\/row>/g) || []).forEach(rw => {
        const row = []; (rw.match(/<c\s[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
          const ref = /r="([A-Z]+\d+)"/.exec(c), t = (/t="(\w+)"/.exec(c) || [])[1], v = (/<v>([\s\S]*?)<\/v>/.exec(c) || [])[1], is = (/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(c) || [])[1];
          let val = ""; if (t === "s" && v != null) val = sst[+v] || ""; else if (t === "inlineStr") val = xdec(is || ""); else if (v != null) val = xdec(v);
          if (ref) row[colIdx(ref[1])] = val;
        });
        grid.push(Array.from(row, x => x == null ? "" : x));
      });
      return grid.filter(r => r.some(x => String(x).trim() !== ""));
    });
  }
  async function textFromDOCX(buf) {
    const z = await BTI.zip.read(buf), x = z["word/document.xml"]; if (!x) throw new Error("This does not look like a Word (.docx) file.");
    let s = BTI.zip.text(x);
    s = s.replace(/<\/w:p>\s*<\/w:tc>/g, "\t").replace(/<w:tab\/>/g, "\t").replace(/<w:br[^>]*\/>/g, "\n").replace(/<\/w:tc>/g, "\t").replace(/<\/w:tr>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "");
    return xdec(s);
  }

  /* ---------- record-level validation (run again after the user edits) ---------- */
  function validate(rec, ctx) {
    ctx = ctx || {}; const policy = ctx.policy || "ask", errs = [], warns = [], p = rec.patient;
    rec.rows.forEach(r => finalizeRow(r, policy, rec.ocr));
    const by = {}; rec.rows.forEach(r => { (by[r.id] = by[r.id] || []).push(r); });
    Object.keys(by).forEach(id => { const L = by[id]; if (L.length > 1) { const vals = new Set(L.map(r => r.value == null ? "x" : Math.round(r.value * 1000))); if (vals.size > 1) L.forEach(r => flag(r, "err", `Conflicting duplicate results for ${BTI.BY_ID[id].n} — remove one.`)); else L.slice(1).forEach(r => flag(r, "warn", "Exact duplicate of another row — will be imported once.")); } });
    if (!rec.rows.length) errs.push("No laboratory results were found.");
    if (!p.id) errs.push("Patient ID is missing — enter one (or generate an import ID)."); else if (!/^[A-Za-z0-9][A-Za-z0-9\-_\/]*$/.test(p.id)) warns.push("Patient ID contains unusual characters.");
    if (p.age_value == null) warns.push("Age not found — reference profile will default to adult."); else if (p.age_value < 0 || (p.age_unit === "years" && p.age_value > 120)) errs.push("Age is implausible.");
    if (!p.gender) warns.push("Sex not found — sex-specific intervals and rules cannot be applied.");
    if (!p.sample_date) warns.push("Sample date not found."); else if (p.sample_date > new Date().toISOString().slice(0, 10)) warns.push("Sample date is in the future.");
    rec.rows.forEach(r => r.flags.filter(f => f.t === "err").length && errs.push(`${BTI.BY_ID[r.id].n}: ${r.flags.find(f => f.t === "err").m}`));
    if (rec.unrecognised.length) warns.push(`${rec.unrecognised.length} line(s) looked like results but were not recognised: ${rec.unrecognised.slice(0, 3).join(" | ")}${rec.unrecognised.length > 3 ? " …" : ""}`);
    if (rec.ocr) warns.push("Extracted by OCR — every value needs checking against the source image.");
    (rec.warnings || []).forEach(w => warns.push(w));
    /* patient matching + duplicates */
    rec.match = null;
    if (p.id && ctx.existing) {
      const prior = ctx.existing.filter(r => r.patientId === p.id);
      if (prior.length) {
        const last = prior[prior.length - 1], nameDiff = p.name && last.patientName && norm(p.name) !== norm(last.patientName), sexDiff = p.gender && last.data.gender && p.gender !== last.data.gender;
        rec.match = { id: p.id, count: prior.length, conflict: !!(nameDiff || sexDiff), why: [nameDiff ? `name “${last.patientName}” on file` : "", sexDiff ? `sex ${last.data.gender} on file` : ""].filter(Boolean).join(", ") };
        if (rec.match.conflict && !rec.matchConfirmed) errs.push(`ID ${p.id} matches an existing patient but ${rec.match.why} — confirm it is the same patient or change the ID.`);
      }
    }
    const data = recordData(rec);
    if (ctx.existing && ctx.existing.some(r => r.hash === BTI.db.hashOf(data))) { rec.duplicate = true; warns.push("Duplicate: an identical record already exists — excluded by default."); } else rec.duplicate = false;
    if (ctx.batchHashes) { const h = BTI.db.hashOf(data); if (ctx.batchHashes.has(h)) { rec.duplicate = true; warns.push("Duplicate of another record in this batch."); } ctx.batchHashes.add(h); }
    rec.errors = errs; rec.warns = warns; return rec;
  }
  /* internal-unit data object for the analysis engine */
  function recordData(rec) {
    const p = rec.patient, d = { patient_id: p.id || "", patient_name: p.name || "", gender: p.gender || "", sample_date: p.sample_date || "", laboratory: p.laboratory || "", age_value: p.age_value != null ? p.age_value : null, age_unit: p.age_unit || "years", clinical_details: "", entered: {} };
    BTI.PARAMS.forEach(q => { d[q.key] = null; });
    rec.rows.forEach(r => { const q = BTI.BY_ID[r.id]; if (r.value != null && !r.excluded && !r.flags.some(f => f.t === "err")) { if (d[q.key] == null) { d[q.key] = r.value; if (r.unitLabel && r.unitLabel !== BTI.units.internal(q.id)) d.entered[q.key] = { value: r.raw, unit: r.unitLabel }; } } });
    return d;
  }

  /* ---------- entry points ---------- */
  const loadScript = url => new Promise((res, rej) => { try { BTI.net.guard(url, "OCR and PDF reading libraries (loaded from a CDN)"); } catch (e) { return rej(e); } if (document.querySelector(`script[src="${url}"]`)) return res(); const s = document.createElement("script"); s.src = url; s.onload = res; s.onerror = () => rej(new Error("Could not load " + url + " — an internet connection to the CDN is required for this file type.")); document.head.appendChild(s); });
  async function ocrImage(source, onProgress) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.0.5/tesseract.min.js");
    const r = await root.Tesseract.recognize(source, "eng", { logger: m => { if (onProgress && m.status === "recognizing text") onProgress(m.progress); } });
    return { text: r.data.text, conf: r.data.confidence };
  }
  async function pdfText(buf, onProgress) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"); const lib = root.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf = await lib.getDocument({ data: buf }).promise; let text = "", ocr = false;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i), tc = await page.getTextContent(), lines = {};
      tc.items.forEach(it => { const y = Math.round(it.transform[5] / 3); (lines[y] = lines[y] || []).push([it.transform[4], it.str]); });
      let pt = Object.keys(lines).sort((a, b) => b - a).map(y => lines[y].sort((a, b) => a[0] - b[0]).map(x => x[1]).join("  ")).join("\n");
      if (pt.replace(/\s/g, "").length < 40) { /* scanned page → OCR */
        const vp = page.getViewport({ scale: 2 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        const o = await ocrImage(cv, onProgress); pt = o.text; ocr = true;
      }
      text += pt + "\n";
    }
    return { text, ocr };
  }
  BTI.importer = {
    resolveName, confLevel, finalizeRow, validate, recordData, parseDelimited, parseXML, textPatient, normDate, mkRow,
    text: recordsFromText, table: recordsFromTable, json: recordsFromJSON, xml: recordsFromXML, hl7: recordsFromHL7, astm: recordsFromASTM, fhir: recordsFromFHIR, addAlias(a, id) { ALIAS[norm(a)] = id; }, gridsFromXLSX, gridsFromXLS, textFromDOCX,
    /* file: browser File (or {name, arrayBuffer(), text()}) → [records] */
    async parseFile(file, onProgress) {
      const name = file.name || "file", ext = (name.split(".").pop() || "").toLowerCase(), type = file.type || "";
      if (["csv", "tsv"].includes(ext)) return recordsFromTable(parseDelimited(await file.text()), name);
      if (ext === "txt") { const t = await file.text(); if (/^[\x02\d]*H\|\\\^&/.test(t.trim())) return recordsFromASTM(t, name); const rows = parseDelimited(t); return (rows.length > 1 && rows[0].length > 2 && rows[0].filter(c => headerInfo(c).id || headerInfo(c).pat).length >= 2) ? recordsFromTable(rows, name) : recordsFromText(t, name); }
      if (ext === "json") { let j; try { j = JSON.parse(await file.text()); } catch (e) { throw new Error("Invalid JSON: " + e.message); } return recordsFromJSON(j, name); }
      if (ext === "xml") return recordsFromXML(await file.text(), name);
      if (ext === "astm" || ext === "ast") return recordsFromASTM(await file.text(), name);
      if (ext === "hl7" || ext === "oru") return recordsFromHL7(await file.text(), name);
      if (ext === "xlsx") { const grids = await gridsFromXLSX(await file.arrayBuffer()); let out = []; grids.forEach(g => { out = out.concat(recordsFromTable(g, name)); }); return out; }
      if (ext === "zip") {
        const z = await BTI.zip.read(await file.arrayBuffer()), names = Object.keys(z).filter(k => !k.endsWith("/") && !/(^|\/)(__MACOSX|\.)/.test(k) && !/\.zip$/i.test(k));
        if (!names.length) throw new Error("The ZIP archive contains no readable files.");
        if (names.length > 200) throw new Error("The ZIP archive has more than 200 files — split it into smaller batches.");
        if (names.reduce((a, k) => a + (z[k] ? z[k].length : 0), 0) > 80e6) throw new Error("The ZIP archive expands to more than 80 MB — split it.");
        let out = [];
        for (const k of names) {
          if (!z[k]) continue; const data = z[k], base = k.split("/").pop();
          const f = { name: name + " ▸ " + k, type: "", text: async () => new TextDecoder().decode(data), arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) };
          try { out = out.concat(await this.parseFile(Object.assign(f, { name: f.name }), onProgress)); } catch (e) { out.push({ file: f.name, patient: {}, rows: [], unrecognised: [], source: "error", warnings: ["Could not read this file: " + String(e.message || e)] }); }
        }
        return out;
      }
      if (ext === "xls") { const grids = gridsFromXLS(await file.arrayBuffer()); let out = []; grids.forEach(g => { out = out.concat(recordsFromTable(g, name)); }); return out; }
      if (ext === "docx") return recordsFromText(await textFromDOCX(await file.arrayBuffer()), name);
      if (ext === "pdf") { const r = await pdfText(await file.arrayBuffer(), onProgress); return recordsFromText(r.text, name, { ocr: r.ocr, source: r.ocr ? "pdf-ocr" : "pdf" }); }
      if (/^image\//.test(type) || ["jpg", "jpeg", "png", "webp", "bmp"].includes(ext)) { const o = await ocrImage(file, onProgress); const recs = recordsFromText(o.text, name, { ocr: true, source: "image-ocr" }); recs.forEach(r => { r.ocrConfidence = o.conf; if (o.conf < 70) r.warnings.push(`OCR confidence is low (${Math.round(o.conf)}%).`); }); return recs; }
      throw new Error(`Unsupported file type “.${ext}”. Supported: PDF, XLSX, CSV, TXT, JSON, XML, HL7, DOCX, JPG/PNG, ZIP of these.`);
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
