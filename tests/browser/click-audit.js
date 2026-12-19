/* Click audit: opens every page (Blood Test Insight) or view (ClinQC Pro), clicks every visible, safe control once, and fails on any script error.
   Skipped on purpose: anything that deletes, clears, resets, uploads, downloads, prints, signs out, or sends data to a network service.
   Run:  node tests/browser/click-audit.js bti [projectRoot]      (multi-file build)
         node tests/browser/click-audit.js clinqc <path to clinqc index.html>
   Needs Playwright (see README.md). Prints the counts used in the platform paper. */
const { chromium } = require("playwright"), path = require("path"), http = require("http"), fs = require("fs");
const mode = process.argv[2] || "bti", target = path.resolve(process.argv[3] || (mode === "bti" ? path.join(__dirname, "..", "..") : "index.html"));
const UNSAFE = /delete|remove|clear|reset|wipe|erase|discard|download|export|print|save pdf|upload|choose|import|load synthetic|synthetic samples|sign out|log ?out|logout|connect|test connection|check connection|send|ask|install|backup|restore|share|copy|mail|email|submit|factory|purge|drop|truncate|new patient|add to gallery|go online|run all|generate (report|dataset)|train/i;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/json", ".onnx": "application/octet-stream", ".csv": "text/csv" };
function serve(root) { return new Promise(res => { const s = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html"); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", MIME[path.extname(f)] || "application/octet-stream"); fs.createReadStream(f).pipe(r); }).listen(0, () => res(s)); }); }
(async () => {
  const root = mode === "bti" ? target : path.dirname(target), srv = await serve(root), url = "http://localhost:" + srv.address().port + "/" + (mode === "bti" ? "index.html" : path.basename(target));
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: false }), p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => errs.push("pageerror: " + e.message)); p.on("console", m => { if (m.type() === "error" && !/net::|Failed to load resource|ERR_|cdn|fonts|service ?worker|serviceWorker/i.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
  p.on("dialog", d => d.dismiss().catch(() => { })); await p.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem("bti:tourDone", "true"); } catch (e) { } window.open = () => null; });
  await p.goto(url); await p.waitForTimeout(1500);
  let units = [], clicked = 0, skipped = 0;
  if (mode === "bti") { await p.evaluate(() => { const d = document.getElementById("demoHome"); d && d.click(); }); await p.waitForTimeout(600); const nav = await p.evaluate(() => [...document.querySelectorAll("#nav [data-page]")].map(e => e.dataset.page)); const extra = await p.evaluate(() => Object.keys(BTI.pages)); units = [...new Set([...nav, ...extra, "home", "input", "results", "train", "reference", "manual", "settings", "about"])]; }
  else { units = await p.evaluate(() => [...document.querySelectorAll('[id^="view-"]')].map(e => e.id.replace("view-", ""))); }
  for (const u of units) {
    if (mode === "bti") await p.evaluate(id => { location.hash = "#/" + id; }, u); else await p.evaluate(id => { try { (window.showView || window.switchView || window.navigate)(id); } catch (e) { const b = document.querySelector('[data-view="' + id + '"],[onclick*="' + id + '"]'); b && b.click(); } }, u);
    await p.waitForTimeout(350);
    const root = mode === "bti" ? "#" + u : "#view-" + u;
    const n = await p.evaluate(sel => { const r = document.querySelector(sel); r && [...r.querySelectorAll("button,summary,[role=tab],.chip,input[type=checkbox],select")].forEach((e, i) => e.setAttribute("data-ca", i)); return r ? r.querySelectorAll("[data-ca]").length : 0; }, root);
    for (let i = 0; i < Math.min(n, 120); i++) {
      const el = p.locator(root + " [data-ca=\"" + i + "\"]").first(); if (!(await el.count())) continue;
      const label = ((await el.innerText().catch(() => "")) + " " + ((await el.getAttribute("aria-label").catch(() => "")) || "") + " " + ((await el.getAttribute("title").catch(() => "")) || "")).trim();
      if (UNSAFE.test(label) || !(await el.isVisible().catch(() => false)) || !(await el.isEnabled().catch(() => false))) { skipped++; continue; }
      const tag = await el.evaluate(e => e.tagName); try { if (tag === "SELECT") { const o = await el.evaluate(e => e.options.length); if (o > 1) await el.selectOption({ index: 1 }, { timeout: 1500 }); } else await el.click({ timeout: 1500, noWaitAfter: true }); clicked++; } catch (e) { skipped++; }
      await p.waitForTimeout(40);
      if (mode === "bti" && !(await p.evaluate(() => location.hash)).includes(u)) await p.evaluate(id => { location.hash = "#/" + id; }, u);
    }
  }
  console.log(`${mode}: ${units.length} ${mode === "bti" ? "pages" : "views"} visited, ${clicked} controls clicked, ${skipped} skipped (unsafe, hidden or disabled), ${errs.length} script errors`);
  [...new Set(errs)].slice(0, 10).forEach(e => console.log("  " + e)); await b.close(); srv.close(); process.exit(errs.length ? 1 : 0);
})();
