/* Local retrieval over the knowledge cards and evidence entries, plus a citation checker for AI text.
   Retrieval is keyword ranking (BM25); it finds passages, it does not prove a claim. The checker confirms that every cited
   source id exists and that numbers quoted next to a citation appear in that source or in the supplied data. */
(function (root) {
  "use strict";
  const BTI = (root.BTI = root.BTI || {});
  const tok = s => String(s || "").toLowerCase().replace(/[^a-z0-9µ.%\- ]+/g, " ").split(/\s+/).filter(w => w.length > 1);

  BTI.kbDocs = function () {
    return (BTI.KB || []).map(k => ({ id: "KB:" + k.id, title: k.title, text: [k.title, k.tldr, k.what].concat(k.assoc || [], k.clues || [], k.next || []).join(" . ") }));
  };
  BTI.retrieve = function (query, k, docs) {
    docs = docs || BTI.kbDocs(); const q = tok(query), N = docs.length || 1, toks = docs.map(d => tok(d.text)), avg = toks.reduce((a, t) => a + t.length, 0) / N;
    const df = {}; toks.forEach(t => new Set(t).forEach(w => (df[w] = (df[w] || 0) + 1)));
    const sc = docs.map((d, i) => { const tf = {}; toks[i].forEach(w => (tf[w] = (tf[w] || 0) + 1)); let s = 0;
      q.forEach(w => { if (!tf[w]) return; const idf = Math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5)); s += idf * tf[w] * 2.2 / (tf[w] + 1.2 * (0.25 + 0.75 * toks[i].length / avg)); }); return { doc: d, score: s }; });
    return sc.filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, k || 3);
  };
  /* text: AI answer containing citations like [KB:microcytosis]. docs: list from kbDocs. allowedNumbers: numbers present in the supplied data. */
  BTI.checkCitations = function (text, docs, allowedNumbers) {
    docs = docs || BTI.kbDocs(); const byId = Object.fromEntries(docs.map(d => [d.id, d])), problems = [], used = [];
    const num = new Set((allowedNumbers || []).map(n => String(+n)));
    String(text).split(/(?<=[.!?])\s+/).forEach(sent => {
      const cites = Array.from(sent.matchAll(/\[(KB:[A-Za-z0-9_\-]+)\]/g)).map(m => m[1]);
      cites.forEach(c => { if (!byId[c]) problems.push({ kind: "unknown-source", cite: c, sentence: sent }); else used.push(c); });
      const nums = Array.from(sent.replace(/\[[^\]]*\]/g, "").matchAll(/-?\d+(?:\.\d+)?/g)).map(m => String(+m[0]));
      nums.forEach(n => { const inSrc = cites.some(c => byId[c] && tok(byId[c].text).includes(n)); if (cites.length && !inSrc && !num.has(n)) problems.push({ kind: "number-not-in-source", number: n, sentence: sent }); });
      if (/\b(is|are|indicates|confirms|diagnos)/i.test(sent) && !cites.length && sent.length > 60) problems.push({ kind: "uncited-claim", sentence: sent });
    });
    return { ok: !problems.length, problems, cited: Array.from(new Set(used)), note: "Passing this check means the citations exist and the numbers match; it does not mean the claim is correct." };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = BTI;
})(typeof window !== "undefined" ? window : globalThis);
