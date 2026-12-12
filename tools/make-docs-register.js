/* Regenerates docs/CLINICAL_RULE_EVIDENCE_REGISTER.csv from the code. Every item starts UNREVIEWED: a clinical reviewer fills in the last columns.
   Run: node tools/make-docs-register.js */
const fs = require("fs"), path = require("path"); global.window = global; const J = f => path.join(__dirname, "..", "assets", "js", f + ".js");
require(J("core")); ["rules-supplied", "units", "refs", "formulas", "fusion"].forEach(f => require(J(f))); const B = global.BTI; if (B.refs.init) B.refs.init();
const rows = [], q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"', STATUS = "UNREVIEWED - expert review pending";
B.formulas.DEFAULTS.forEach(f => rows.push(["formula", f.id, f.name, (f.requires || []).join(" "), f.expr, f.source || "none stated", f.validity || "", "version " + f.version + ", code review date " + f.reviewed, STATUS, "", ""]));
const sets = [B.refs.internalSet()].concat(B.refs.userSets ? B.refs.userSets() : []).filter(Boolean);
sets.forEach(s => rows.push(["reference_set", s.id || "internal", s.name, "", (s.entries ? s.entries.length : 0) + " age/sex band entries", s.source || "none stated", "validated=" + s.validated + "; population: " + s.population + "; specimen: " + s.specimen, "effective " + s.effective + ", review due " + s.review, STATUS, "", ""]));
(B.SUPPLIED_RULE_TABLE || []).forEach((r, i) => rows.push(["supplied_rule", "SUP-" + String(i + 1).padStart(2, "0"), r[0], "", r[2], "Rule table supplied with the project (author-defined thresholds); no literature source stated in code", "severity " + r[1], "", STATUS, "", ""]));
(B.FUSION_DISCRIMINATORS || []).forEach(d => rows.push(["discriminator_rule", d.id, d.a + " vs " + d.b, d.tests.join(" "), "teaching prompt: lists which of these tests are entered and which are missing", "Standard haematology teaching pattern; no literature source stated in code", d.lean, "added 2026-12-12", STATUS, "", ""]));
const out = ["type,id,concept,required_parameters,calculation_as_coded,source_as_stated_in_code,applicability_or_limits,version_info,review_status,reviewer,review_date"].concat(rows.map(r => r.map(q).join(","))).join("\n");
fs.writeFileSync(path.join(__dirname, "..", "docs", "CLINICAL_RULE_EVIDENCE_REGISTER.csv"), out + "\n"); console.log("rows:", rows.length, "formulas:", B.formulas.DEFAULTS.length, "ref sets:", sets.length);
