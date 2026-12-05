/* Starts the middleware with different environments and checks the secure defaults. Run: node tests/middleware-test.js */
const { spawn } = require("child_process"), path = require("path"), http = require("http");
const SRV = path.join(__dirname, "..", "middleware", "server.js");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const run = (env, ms = 1200) => new Promise(res => { const p = spawn(process.execPath, [SRV], { env: Object.assign({ PATH: process.env.PATH }, env) }); let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d); const t = setTimeout(() => { p.kill(); res({ code: null, out, p }); }, ms); p.on("exit", code => { clearTimeout(t); res({ code, out }); }); });
const get = (port, headers = {}, method = "GET", url = "/health", body) => new Promise(res => { const r = http.request({ host: "127.0.0.1", port, path: url, method, headers }, x => { let b = ""; x.on("data", d => b += d); x.on("end", () => res({ status: x.statusCode, headers: x.headers, body: b })); }); r.on("error", e => res({ error: e.message })); if (body) r.write(body); r.end(); });
(async () => {
  let r = await run({ ANTHROPIC_API_KEY: "sk-test" }); ok(r.code === 1 && /AUTH_TOKEN/.test(r.out), "refuses to start with a provider key and no AUTH_TOKEN");
  r = await run({ AUTH_TOKEN: "short" }); ok(r.code === 1 && /16 characters/.test(r.out), "refuses a short AUTH_TOKEN");
  r = await run({ HOST: "0.0.0.0", INSECURE_NO_AUTH: "1" }); ok(r.code === 1, "refuses a non-loopback host without a token");
  r = await run({}); ok(r.code === 1 && /AUTH_TOKEN is not set/.test(r.out), "refuses to start with no token unless INSECURE_NO_AUTH=1 is given");
  r = await run({ AUTH_TOKEN: "x".repeat(20), ALLOWED_ORIGIN: "*", HOST: "127.0.0.1" }, 800); ok(r.code === null, "accepts a wildcard origin only when a token is set");
  const T = "t".repeat(24), port = 18790;
  const p = spawn(process.execPath, [SRV], { env: { PATH: process.env.PATH, AUTH_TOKEN: T, PORT: String(port), RATE_LIMIT: "8", ALLOWED_ORIGIN: "https://lab.example" } });
  await new Promise(r => setTimeout(r, 900));
  let h = await get(port); ok(h.status === 200 && !/provider/.test(h.body), "health answers and does not reveal the provider");
  h = await get(port, {}, "POST", "/api/analyse", "{}"); ok(h.status === 401, "analysis without a token is refused (401)");
  h = await get(port, { authorization: "Bearer wrong" + "x".repeat(19) }, "POST", "/api/analyse", "{}"); ok(h.status === 401, "wrong token is refused");
  h = await get(port, { origin: "https://evil.example" }); ok(!h.headers["access-control-allow-origin"], "an origin that is not listed gets no CORS permission");
  h = await get(port, { origin: "https://lab.example" }); ok(h.headers["access-control-allow-origin"] === "https://lab.example", "a listed origin is allowed exactly");
  let limited = 0; for (let i = 0; i < 15; i++) { const x = await get(port); if (x.status === 429) limited++; } ok(limited > 0, "rate limit returns 429 after the allowance");
  p.kill();
  console.log(`\n${pass}/${pass + fail} middleware checks passed`); process.exit(fail ? 1 : 0);
})();
