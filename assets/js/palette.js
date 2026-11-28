/* Quick search / command palette (Ctrl or ⌘ + K), keyboard shortcuts (g then a letter, ? for help) and a short first-run tour. */
(function (root) {
  "use strict";
  const BTI = root.BTI; if (!BTI || typeof document === "undefined") return;
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const typing = () => /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") || (document.activeElement || {}).isContentEditable;
  const go = id => { const b = document.querySelector('#nav [data-page="' + id + '"]'); if (b) b.click(); else location.hash = "#/" + id; };
  const SHORT = { d: ["dashboard", "Dashboard"], n: ["input", "New analysis"], r: ["results", "Results"], i: ["import", "Batch import"], m: ["morph", "Manual morphology"], a: ["aiinterp", "AI interpretation"], p: ["records", "Patients & records"], q: ["qc", "Quality control"], f: ["formulas", "Formula manager"], s: ["settings", "Settings"], h: ["home", "Home"] };

  let box = null, sel = 0, items = [];
  function sources(q) {
    q = q.trim().toLowerCase(); const out = [];
    const pages = Array.from(document.querySelectorAll("#nav [data-page]")).map(b => ({ kind: "Page", label: b.textContent.trim().replace(/\s+/g, " "), run: () => go(b.dataset.page) }));
    let pats = []; try { pats = BTI.db.patients().sort((a, b) => b.last - a.last); } catch (e) { }
    const patItems = pats.map(p => ({ kind: "Patient", label: (p.id || "(no ID)") + (p.name ? " — " + p.name : ""), hint: p.records + " record(s)", run: () => { if (BTI.openPatient) BTI.openPatient(p.key); else go("records"); } }));
    let forms = []; try { forms = BTI.formulas.library().map(f => ({ kind: "Formula", label: f.name, hint: f.expr, run: () => go("formulas") })); } catch (e) { }
    const acts = [{ kind: "Action", label: "Unit converter", run: () => BTI.openConverter && BTI.openConverter() }, { kind: "Action", label: "Keyboard shortcuts", run: () => help() }, { kind: "Action", label: "Show the first-run tour", run: () => tour(true) }];
    const favs = (BTI.favourites ? BTI.favourites.list() : []);
    patItems.sort((a, b) => (favs.some(k => a.label.startsWith(k)) ? 0 : 1) - (favs.some(k => b.label.startsWith(k)) ? 0 : 1));
    if (!q) return patItems.slice(0, 5).map(x => Object.assign({ kind: "Recent" }, x)).concat(pages.slice(0, 8), acts);
    const hit = x => (x.label + " " + (x.hint || "")).toLowerCase().includes(q);
    return [].concat(pages.filter(hit), patItems.filter(hit).slice(0, 8), forms.filter(hit).slice(0, 5), acts.filter(hit)).slice(0, 14);
  }
  function draw() {
    const list = box.querySelector(".pl-list"); list.innerHTML = items.length ? items.map((x, i) => `<button class="pl-item ${i === sel ? "on" : ""}" data-i="${i}" role="option"><span class="pl-kind">${esc(x.kind)}</span><span>${esc(x.label)}</span>${x.hint ? `<span class="mini">${esc(x.hint)}</span>` : ""}</button>`).join("") : `<div class="mini" style="padding:12px">No match.</div>`;
    list.querySelectorAll("[data-i]").forEach(b => b.onclick = () => choose(+b.dataset.i));
  }
  function choose(i) { const x = items[i]; if (!x) return; close(); x.run(); }
  function close() { if (box) { box.remove(); box = null; } }
  function open() {
    if (box) return close();
    box = document.createElement("div"); box.className = "pl-back"; box.innerHTML = `<div class="pl" role="dialog" aria-label="Quick search"><input class="pl-in" placeholder="Search pages, patients, formulas…  (Esc to close)" aria-label="Search" autocomplete="off"><div class="pl-list" role="listbox"></div><div class="mini pl-foot">↑ ↓ to move · Enter to open · G then D/N/R/I/M/A/P/Q/F/S to jump · ? for shortcuts</div></div>`;
    document.body.appendChild(box); const inp = box.querySelector(".pl-in");
    box.onclick = e => { if (e.target === box) close(); };
    inp.oninput = () => { items = sources(inp.value); sel = 0; draw(); };
    inp.onkeydown = e => { if (e.key === "ArrowDown") { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === "Enter") { choose(sel); e.preventDefault(); } else if (e.key === "Escape") close(); };
    items = sources(""); sel = 0; draw(); inp.focus();
  }
  function help() {
    close(); const m = document.createElement("div"); m.className = "pl-back"; m.innerHTML = `<div class="pl" role="dialog" aria-label="Keyboard shortcuts" style="padding:16px"><h3 class="card-title">Keyboard shortcuts</h3><table><tbody><tr><td><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd></td><td>Quick search</td></tr><tr><td><kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd></td><td>Run analysis (on the input page)</td></tr><tr><td><kbd>/</kbd></td><td>Search on Explanations / Reference pages</td></tr>${Object.entries(SHORT).map(([k, v]) => `<tr><td><kbd>G</kbd> then <kbd>${k.toUpperCase()}</kbd></td><td>${esc(v[1])}</td></tr>`).join("")}<tr><td><kbd>?</kbd></td><td>This list</td></tr><tr><td><kbd>Esc</kbd></td><td>Close</td></tr></tbody></table><button class="btn" style="margin-top:10px">Close</button></div>`;
    document.body.appendChild(m); m.onclick = e => { if (e.target === m || e.target.tagName === "BUTTON") m.remove(); }; const k = e => { if (e.key === "Escape") { m.remove(); document.removeEventListener("keydown", k); } }; document.addEventListener("keydown", k);
  }
  let gPending = 0;
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || typing() || box) return;
    if (e.key === "?") { e.preventDefault(); help(); return; }
    if (gPending && Date.now() - gPending < 1500) { const t = SHORT[e.key.toLowerCase()]; gPending = 0; if (t) { e.preventDefault(); go(t[0]); } return; }
    if (e.key.toLowerCase() === "g") gPending = Date.now();
  });

  /* first-run tour */
  const STEPS = [["Welcome", "Blood Test Insight turns blood-count values into a structured, explained picture. It is educational decision support — every output is a suggestion for a qualified person to review."], ["1 · Enter or import", "“Patient & results” takes one case; “Batch import” reads many files (CSV, Excel, PDF, HL7, FHIR, ZIP…). Reference ranges are chosen from age, sex and pregnancy, and you can override them with a reason."], ["2 · Separate engines", "Formulas, rules and patterns, your manual morphology, AI (optional) and ML (optional) are kept apart so you can see where they agree or disagree."], ["3 · Check before you trust", "Look at the Evidence trace on Results, the reference-source label (the built-in ranges are illustrative), and the Self-test page. Press Ctrl+K any time to search."]];
  function tour(force) {
    if (!force && BTI.store.get("tourDone", false)) return;
    let i = 0; const m = document.createElement("div"); m.className = "pl-back";
    const paint = () => { m.innerHTML = `<div class="pl" role="dialog" aria-label="Tour" style="padding:18px;max-width:460px"><div class="mini">Step ${i + 1} of ${STEPS.length}</div><h3 class="card-title">${esc(STEPS[i][0])}</h3><p>${esc(STEPS[i][1])}</p><div class="row" style="gap:8px;margin-top:10px">${i < STEPS.length - 1 ? `<button class="btn primary" data-t="next">Next</button>` : `<button class="btn primary" data-t="ex">Load an example case</button><button class="btn" data-t="done">Start</button>`}<button class="btn ghost" data-t="skip">Skip tour</button></div></div>`; };
    m.onclick = e => { const t = e.target.dataset && e.target.dataset.t; if (!t) return; if (t === "next") { i++; paint(); return; } BTI.store.set("tourDone", true); m.remove(); if (t === "ex") { const b = document.getElementById("demoHome"); if (b) b.click(); } };
    document.body.appendChild(m); paint();
  }
  window.addEventListener("load", () => { setTimeout(() => { try { if (!BTI.db.all().length) tour(false); } catch (e) { } }, 600); const right = document.querySelector(".topbar-right"); if (right && !document.getElementById("plBtn")) { const b = document.createElement("button"); b.id = "plBtn"; b.className = "icon-btn"; b.title = "Quick search (Ctrl+K)"; b.setAttribute("aria-label", "Quick search"); b.textContent = "🔍"; b.onclick = open; right.prepend(b); } });
  BTI.palette = { open, help, tour };
})(typeof window !== "undefined" ? window : globalThis);
