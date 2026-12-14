/* Sub-header tabs: a page with several sections gets a tab bar, one tab per section.
   Nothing is removed or changed: every section stays in the page, the tabs only choose which one is shown.
   "All" shows the whole page as before. */
(function (root) {
  "use strict";
  const BTI = root.BTI || (root.BTI = {});
  const SKIP = new Set(["home", "dashboard", "selftest", "morph", "reference", "records", "compare", "trends", "converter", "film", "explain", "models"]);
  const IGNORE = c => c.classList.contains("page-head") || c.classList.contains("alert") || c.classList.contains("tabs") || c.classList.contains("subtabs") || c.classList.contains("sticky-actions") || c.tagName === "SCRIPT" || c.tagName === "STYLE";
  const HEAD = "h2,h3,h4,summary,.card-title";
  /* optional merging of many small sections into a few tabs, by element id */
  const GROUPS = { manual: [["Getting started", ["m-start", "m-enter", "m-read", "m-images"]], ["AI and data", ["m-ai", "m-mw", "m-embed", "m-train", "m-models"]], ["Analysis tools", ["m-fusion", "m-trends", "m-film", "m-readers", "m-exp", "m-clinqc"]], ["Reference", ["m-sidebar", "m-docs", "m-settings", "m-faq"]]] };
  const NAMES = { evidence: ["Overview", "Evidence register"] };
  const mem = {};
  let obs = null, timer = null;
  const own = n => { if (!n) return ""; const c = n.cloneNode(true); c.querySelectorAll(".mini,small,span,.sub,.muted,.pill,.badge,.pg-info,button").forEach(x => x.remove()); return c.textContent || n.textContent; };
  const clean = t => { t = String(t || "").replace(/\s+/g, " ").trim().replace(/\s*\(\d+\)\s*$/, "").replace(/^\d+\.\s*/, ""); return t.length > 26 ? t.slice(0, 25).trim() + "…" : t; };
  const headOf = c => { if (/^H[2-4]$/.test(c.tagName) && c.classList.contains("sec-title")) return own(c); const h = c.matches && c.matches("details") ? c.querySelector("summary") : c.querySelector(":scope > " + HEAD.split(",").join(", :scope > ")) || c.querySelector(".card-head " + HEAD.replace(",.card-title", "")) || c.querySelector(HEAD); return h ? own(h) : ""; };
  /* units for one container: [{label, els}] and the elements before the first unit */
  function unitsOf(box) {
    const kids = Array.from(box.children).filter(c => !IGNORE(c));
    const isH = c => c.classList.contains("sec-title") || (box.classList.contains("card") && c.tagName === "H3");
    const secs = kids.filter(isH);
    const U = []; let pre = [];
    if (secs.length >= (box.classList.contains("card") ? 2 : 3)) {
      let cur = null;
      kids.forEach(c => { if (isH(c)) { cur = { label: clean(own(c)), els: [c] }; U.push(cur); } else if (cur) cur.els.push(c); else pre.push(c); });
      if (pre.length) U.unshift({ label: "Overview", els: pre });
      return U;
    }
    kids.forEach(c => { const h = clean(headOf(c)); if (h && (c.classList.contains("card") || c.matches("details,section,.pat,.grid"))) U.push({ label: h, els: [c] }); else if (U.length && !h && c.classList.contains("card") && c.querySelector(".table-wrap")) U.push({ label: "Table", els: [c] }); else if (U.length) U[U.length - 1].els.push(c); else pre.push(c); });
    if (pre.length && U.length) {
      if (pre.some(e => e.classList.contains("card") || e.classList.contains("table-wrap"))) { const ph = box.closest("section.page"), pt = ph && ph.querySelector(".page-head h2, .page-head h1"); U.unshift({ label: clean(pt ? pt.textContent : "Overview") || "Overview", els: pre }); }
      else U[0].els = pre.concat(U[0].els);
    }
    return U;
  }
  function best(sec) {
    const cands = [sec].concat(Array.from(sec.children).filter(c => c.tagName === "DIV" && (!c.className || c.classList.contains("grid")) && c.children.length > 1));
    cands.push(...Array.from(sec.querySelectorAll("#out, .manual-body, .card")));
    let top = null;
    cands.forEach(b => { let u = unitsOf(b); const G = GROUPS[sec.id]; if (G && u.length) { const m = G.map(([label, ids]) => ({ label, els: u.filter(x => ids.includes(x.els[0].id)).flatMap(x => x.els) })).filter(x => x.els.length); if (m.length >= 2) u = m; } if (u.length >= 2 && (!top || u.length > top.u.length)) top = { box: b, u }; });
    return top;
  }
  function clear(sec) { sec.querySelectorAll(".subtabs").forEach(n => n.remove()); sec.querySelectorAll(".st-off").forEach(n => n.classList.remove("st-off")); }
  function apply(sec) {
    const id = sec.id; if (SKIP.has(id)) return;
    clear(sec);
    const t = best(sec); if (!t) return;
    const labels = t.u.map(x => x.label), seen = {};
    if (NAMES[id] && NAMES[id].length === labels.length) NAMES[id].forEach((n, i) => { labels[i] = n; });
    labels.forEach((l, i) => { seen[l] = (seen[l] || 0) + 1; if (seen[l] > 1) labels[i] = l + " " + seen[l]; });
    const bar = document.createElement("div"); bar.className = "subtabs"; bar.setAttribute("role", "tablist");
    const all = t.u.length;
    let cur = mem[id]; if (cur == null || (cur !== "all" && cur >= all)) cur = 0;
    const show = i => {
      mem[id] = i;
      t.u.forEach((x, k) => x.els.forEach(e => e.classList.toggle("st-off", i !== "all" && k !== i)));
      bar.querySelectorAll("button").forEach(b => { const on = b.dataset.st === String(i); b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    };
    bar.innerHTML = labels.map((l, i) => `<button type="button" role="tab" data-st="${i}">${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</button>`).join("") + `<button type="button" role="tab" data-st="all" class="st-all">All</button>`;
    bar.onclick = e => { const b = e.target.closest("button"); if (!b) return; e.stopPropagation(); show(b.dataset.st === "all" ? "all" : +b.dataset.st); try { sec.scrollIntoView({ block: "start" }); } catch (x) { } };
    const head = Array.from(t.box.children).find(c => c.classList.contains("page-head")) || Array.from(sec.children).find(c => c.classList.contains("page-head"));
    if (head && head.parentNode === t.box) head.after(bar); else if (head && head.parentNode === sec) head.after(bar); else t.box.prepend(bar);
    sec._stShow = el => { const i = t.u.findIndex(x => x.els.some(e => e === el || e.contains(el))); if (i >= 0 && mem[id] !== "all") show(i); };
    show(cur);
  }
  document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href^="#m-"]'); if (!a) return; const el = document.getElementById(a.getAttribute("href").slice(1)), sec = el && el.closest("section.page"); if (sec && sec._stShow) sec._stShow(el); }, true);
  function run() {
    timer = null;
    if (obs) obs.disconnect();
    document.querySelectorAll("section.page").forEach(s => { try { apply(s); } catch (e) { } });
    watch();
  }
  function watch() { if (!obs) obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(run, 120); }); document.querySelectorAll("section.page").forEach(s => obs.observe(s, { childList: true, subtree: true })); }
  BTI.subtabs = { run };
  function start() { run(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
