/* Opens every page in the multi-file build, the single-file build and a 390 px phone window; fails on any console error, empty page or horizontal overflow.
   Needs Playwright:  npm i -D playwright && npx playwright install chromium     Run: node tests/browser/pages.js [projectRoot] */
const { chromium } = require("playwright"), path = require("path"), R = path.resolve(process.argv[2] || path.join(__dirname, "..", ".."));
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [label, file, vp] of [["multi-file desktop", "index.html", { width: 1280, height: 900 }], ["single-file desktop", "blood-test-insight-single.html", { width: 1280, height: 900 }], ["single-file phone", "blood-test-insight-single.html", { width: 390, height: 800 }]]) {
    const p = await b.newPage({ viewport: vp }), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type() === "error" && errs.push(m.text()));
    await p.addInitScript(() => { try { localStorage.setItem("bti:tourDone", "true"); } catch (e) { } });
    await p.goto("file://" + path.join(R, file)); await p.waitForTimeout(500); await p.evaluate(() => { const d = document.getElementById("demoHome"); d && d.click(); }); await p.waitForTimeout(400);
    const pages = await p.evaluate(() => [...document.querySelectorAll("#nav [data-page]")].map(e => e.dataset.page)), probs = [];
    for (const pg of pages) { await p.evaluate(id => document.querySelector('#nav [data-page="' + id + '"]').click(), pg); await p.waitForTimeout(250); const r = await p.evaluate(() => ({ len: (document.getElementById("main") || document.body).innerText.length, sw: document.documentElement.scrollWidth > innerWidth + 4 })); if (r.len < 30) probs.push(pg + " empty"); if (r.sw) probs.push(pg + " overflows sideways"); }
    const okk = !probs.length && !errs.length && pages.length >= 31; if (!okk) bad++;
    console.log((okk ? "PASS " : "FAIL ") + label + ": " + pages.length + " pages", probs.concat(errs.slice(0, 3)).join(" | ")); await p.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
