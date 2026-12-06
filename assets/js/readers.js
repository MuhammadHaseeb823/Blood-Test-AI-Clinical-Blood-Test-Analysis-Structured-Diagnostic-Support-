/* Multi-reader annotation and human-AI reader-study analysis. Pure functions; the page stores the data locally.
   Agreement statistics show consistency between readers, not that any reader is right. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {}), R = (BTI.readers = {});
  /* study: { items:[id...], labels:[...], raters:{ name: { itemId: label } }, reference?:{ itemId: label } } */
  R.agreement = function (study) {
    const names = Object.keys(study.raters), pair = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const both = study.items.filter(id => study.raters[names[i]][id] != null && study.raters[names[j]][id] != null), a = both.map(id => study.raters[names[i]][id]), b = both.map(id => study.raters[names[j]][id]);
      const k = BTI.stats.cohenKappa(a, b); pair.push({ a: names[i], b: names[j], n: both.length, kappa: k.kappa, agreement: k.agreement, word: BTI.stats.kappaWord(k.kappa) });
    }
    const all = study.items.filter(id => names.every(n => study.raters[n][id] != null)), fk = names.length >= 2 && all.length ? BTI.stats.fleissKappa(all.map(id => names.map(n => study.raters[n][id]))) : { kappa: NaN, items: 0 };
    const disagreements = study.items.filter(id => { const s = new Set(names.map(n => study.raters[n][id]).filter(x => x != null)); return s.size > 1; });
    return { pairs: pair, fleiss: Object.assign({ word: BTI.stats.kappaWord(fk.kappa) }, fk), itemsRatedByAll: all.length, disagreements };
  };
  /* majority label per item (ties are returned as null so a person has to settle them) */
  R.consensus = function (study) {
    const names = Object.keys(study.raters), out = {};
    study.items.forEach(id => { const c = {}; names.forEach(n => { const l = study.raters[n][id]; if (l != null) c[l] = (c[l] || 0) + 1; }); const e = Object.entries(c).sort((x, y) => y[1] - x[1]); out[id] = e.length && (e.length === 1 || e[0][1] > e[1][1]) ? e[0][0] : null; });
    return out;
  };
  /* rows: [{ ref, before, ai, after }] human before seeing AI, AI suggestion, human after. Quantifies help, harm and automation bias. */
  R.assistEffect = function (rows) {
    const n = rows.length, acc = f => rows.filter(r => r[f] === r.ref).length / (n || 1);
    const helped = rows.filter(r => r.before !== r.ref && r.after === r.ref).length, harmed = rows.filter(r => r.before === r.ref && r.after !== r.ref).length;
    const followedWrong = rows.filter(r => r.before === r.ref && r.ai !== r.ref && r.after === r.ai).length, aiWrongBeforeRight = rows.filter(r => r.before === r.ref && r.ai !== r.ref).length;
    const mc = BTI.stats.mcnemar(rows.filter(r => r.before === r.ref && r.after !== r.ref).length, rows.filter(r => r.before !== r.ref && r.after === r.ref).length);
    return { n, accuracyHumanAlone: acc("before"), accuracyAI: acc("ai"), accuracyAssisted: acc("after"), helped, harmed, automationBiasCases: followedWrong, automationBiasRate: aiWrongBeforeRight ? followedWrong / aiWrongBeforeRight : null, mcnemarP: mc.p,
      note: "Small studies have wide uncertainty. Whether AI helps depends on the readers, the cases and the interface." };
  };
  R.toCSV = function (study) { const names = Object.keys(study.raters); return ["item," + names.join(",")].concat(study.items.map(id => id + "," + names.map(n => (study.raters[n][id] == null ? "" : String(study.raters[n][id]).replace(/,/g, ";"))).join(","))).join("\n"); };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
