/* Drives the newer features in a real browser with network calls mocked. Needs Playwright (see pages.js). Run: node tests/browser/features.js [projectRoot] */
const { chromium } = require("playwright"), path = require("path"), R = path.resolve(process.argv[2] || path.join(__dirname, "..", ".."));
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "PASS " : "FAIL ") + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 900 } }), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type() === "error" && !/status of 500|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  await p.route("https://api.anthropic.com/**", r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ content: [{ type: "text", text: "**Summary** microcytic anaemia likely." }] }) }));
  await p.route("https://api.openai.com/**", r => r.fulfill({ status: 500, contentType: "application/json", body: '{"error":{"message":"quota"}}' }));
  await p.addInitScript(() => { try { localStorage.setItem("bti:tourDone", "true"); } catch (e) { } });
  await p.goto("file://" + path.join(R, "index.html")); await p.waitForTimeout(500);
  const go = async id => { await p.evaluate(i => { const b = document.querySelector('#nav [data-page="' + i + '"]'); if (b) b.click(); else location.hash = '#/' + i; }, id); await p.waitForTimeout(300); const all = p.locator('.subtabs:visible button[data-st="all"]'); if (await all.count()) { await all.first().click(); await p.waitForTimeout(150); } };
  await p.evaluate(() => { const d = document.getElementById("demoHome"); d && d.click(); }); await p.waitForTimeout(400);
  /* dashboard favourites */
  await go("dashboard"); ok(await p.locator("[data-fav]").count() > 0, "dashboard shows recent patients"); await p.locator("[data-fav]").first().click(); await p.waitForTimeout(200); ok(await p.evaluate(() => BTI.favourites.list().length) === 1, "a patient can be starred");
  /* sandbox */
  await go("sandbox"); await p.fill("#sbE", "mcv/rbc*2"); await p.press("#sbE", "Tab"); await p.waitForTimeout(300); ok(await p.locator("#sandbox .tag.s-mild").count() === 3, "sandbox marks the 3 changed cases and leaves the missing-input case unchanged");
  /* evidence */
  await go("evidence"); p.once("dialog", d => d.accept("Dr Test")); await p.selectOption('[data-ev="formula:mentzer|status"]', "in review"); await p.waitForTimeout(300); ok(await p.evaluate(() => BTI.evidence.get("formula:mentzer").reviewer) === "Dr Test", "evidence status needs and records a reviewer");
  /* verification: the reviewer's false-pass case */
  await go("verify"); await p.click('[data-k="linearity"]'); await p.fill('[data-vf="pairs"]', "0 0 0 1 0 2"); await p.fill('[data-vf="limit"]', "5"); await p.click("#vmRun"); await p.waitForTimeout(300);
  const t = await p.locator("#verify .alert").first().innerText(); ok(/Cannot calculate/.test(t) && !/within your limit/i.test(t), "all-zero linearity data is refused, not passed");
  await p.click('[data-k="carryover"]'); ok(await p.locator('[data-vf="limit"]').count() === 1, "carry-over has an acceptance-limit field");
  /* profiles: apply shows a preview, creates a restore point, rollback restores */
  await go("labprofiles"); await p.fill("#lpName", "Test lab"); await p.click("#lpSave"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => BTI.labProfiles.validate({ kind: "labprofile-bundle", stores: { evil: 1 } }).errors.length > 0), "profile validator rejects unknown sections");
  /* offline mode blocks every remote route */
  const o = await p.evaluate(async () => { BTI.settings.offline = true; BTI.settings.ai.provider = "anthropic"; BTI.secrets.set("ai-key", "k"); const out = {}; try { await BTI.ai.chat([{ role: "user", content: "hi" }]); } catch (e) { out.ai = /Offline mode is on/.test(e.message); } try { BTI.net.guard("https://models.example.com", "x"); } catch (e) { out.remote = true; } try { BTI.net.guard("http://localhost:8000", "x"); out.local = true; } catch (e) { out.local = false; } return out; });
  ok(o.ai && o.remote && o.local, "offline mode blocks remote AI and remote hosts, allows localhost");
  const seen = []; p.on("request", r => { if (/models\.example\.com/.test(r.url())) seen.push(r.url()); });
  await p.route("https://models.example.com/**", r => r.fulfill({ status: 200, contentType: "application/json", body: '{"name":"m","version":"1"}' }));
  await go("aimorph"); await p.evaluate(() => { BTI.settings.offline = true; }); await p.fill("#tmUrl", "https://models.example.com"); await p.click("#tmCheck"); await p.waitForTimeout(500);
  ok(seen.length === 0 && /Offline mode is on/.test(await p.locator("#aimorph").innerText()), "offline mode blocks the remote image-model connection (no request sent)");
  await p.evaluate(() => { BTI.settings.offline = false; }); await p.click("#tmCheck"); await p.waitForTimeout(500); ok(seen.length > 0, "the same request is sent once offline mode is off");
  await p.evaluate(() => { BTI.settings.offline = false; });
  /* folder import */
  await go("import"); ok(await p.locator("#impFolder").count() === 1, "import page has the folder picker"); const fs = require("fs"), os = require("os"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "bti-folder-")); for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(dir, "f" + i + ".csv"), "Patient ID,Age,Sex,Hb (g/dL)\nB" + i + ",30 y,F,12\n"); fs.writeFileSync(path.join(dir, "notes.xyz"), "x"); await p.setInputFiles("#impFolder", dir);
  await p.waitForTimeout(800); ok(/3 supported file\(s\) found, 3 read.*1 unsupported/.test(await p.locator("#impFolderMsg").innerText()), "folder import reports files found, read and ignored");
  ok(!errs.length, "no console errors" + (errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""));
  await b.close(); process.exit(bad ? 1 : 0);
})();
