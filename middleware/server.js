/* Blood Test AI — reference middleware (Node 18+, zero dependencies).
   Keeps API keys on the server, adds CORS, and exposes the rule engines over HTTP.
   Run:  AUTH_TOKEN=<long random> ANTHROPIC_API_KEY=... node middleware/server.js
   Secure by default: listens on 127.0.0.1 only; refuses to start with a paid provider key and no AUTH_TOKEN; CORS allows only
   localhost origins unless ALLOWED_ORIGIN lists yours; per-client rate limit.
   Env:  PORT (8787) · HOST (127.0.0.1) · PROVIDER (anthropic|openai|gemini) · MODEL · AUTH_TOKEN (>= 16 chars)
         ALLOWED_ORIGIN (comma-separated exact origins; "*" is accepted only together with AUTH_TOKEN) · RATE_LIMIT (requests/min/client, default 60)
         INSECURE_NO_AUTH=1 (loopback only, rule engines without a provider key)
         ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY · OPENAI_BASE_URL (for compatible servers) */
const http = require("http");
const crypto = require("crypto");
const path = require("path");
const BTI = require(path.join(__dirname, "..", "assets", "js", "core.js"));
["rules-supplied", "units", "refs", "formulas", "insight", "interp", "morph-data", "api"].forEach(f => require(path.join(__dirname, "..", "assets", "js", f + ".js")));

const PORT = +process.env.PORT || 8787, HOST = process.env.HOST || "127.0.0.1", TOKEN = process.env.AUTH_TOKEN || "", ALLOW = (process.env.ALLOWED_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean), RATE = +process.env.RATE_LIMIT || 60;
const PROVIDER = process.env.PROVIDER || (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : process.env.GEMINI_API_KEY ? "gemini" : "none");
const UPSTREAM_MS = Math.max(1000, +process.env.UPSTREAM_TIMEOUT_MS || 60000); /* an AI provider that does not answer is cut off instead of holding the request open */
const DEFAULT_MODEL = { anthropic: "claude-sonnet-5-5", openai: "gpt-4o", gemini: "gemini-2.0-flash" };

const LOOP = /^(127\.\d+\.\d+\.\d+|localhost|::1|\[::1\])$/;
const isLoop = h => LOOP.test(h);
function originOK(o) { if (!o) return null; if (ALLOW.includes("*")) return "*"; if (ALLOW.length) return ALLOW.includes(o) ? o : null; try { return isLoop(new URL(o).hostname) ? o : null; } catch (e) { return null; } }
function send(res, code, obj) { const o = originOK(res.req && res.req.headers.origin), h = { "content-type": "application/json", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "POST, GET, OPTIONS", "x-content-type-options": "nosniff", "cache-control": "no-store" }; if (o) { h["access-control-allow-origin"] = o; h.vary = "Origin"; } res.writeHead(code, h); res.end(JSON.stringify(obj)); }
function body(req) { return new Promise((ok, no) => { let b = ""; req.on("data", c => { b += c; if (b.length > 25e6) { no(new Error("payload too large")); req.destroy(); } }); req.on("end", () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(new Error("invalid JSON")); } }); }); }

async function callModel(p) {
  const model = process.env.MODEL || p.model || DEFAULT_MODEL[PROVIDER], imgs = p.images || [], msgs = p.messages || [];
  const max = p.maxTokens || 1500, temp = p.temperature == null ? 0.2 : p.temperature;
  const j = async r => { const t = await r.text(); let d; try { d = JSON.parse(t); } catch (e) { d = { raw: t }; } if (!r.ok) throw new Error(r.status + " " + (d.error && (d.error.message || d.error) || t).toString().slice(0, 300)); return d; };
  if (PROVIDER === "anthropic") {
    const m = msgs.map((x, i) => ({ role: x.role, content: i === 0 && imgs.length ? [...imgs.map(im => ({ type: "image", source: { type: "base64", media_type: im.mime, data: im.data } })), { type: "text", text: x.content }] : x.content }));
    const d = await j(await fetch("https://api.anthropic.com/v1/messages", { signal: AbortSignal.timeout(UPSTREAM_MS), method: "POST", headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: max, temperature: temp, system: p.system, messages: m }) }));
    return (d.content || []).map(b => b.text || "").join("");
  }
  if (PROVIDER === "openai") {
    const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const m = [{ role: "system", content: p.system }].concat(msgs.map((x, i) => ({ role: x.role, content: i === 0 && imgs.length ? [{ type: "text", text: x.content }, ...imgs.map(im => ({ type: "image_url", image_url: { url: `data:${im.mime};base64,${im.data}` } }))] : x.content })));
    const d = await j(await fetch(base + "/chat/completions", { signal: AbortSignal.timeout(UPSTREAM_MS), method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (process.env.OPENAI_API_KEY || "") }, body: JSON.stringify({ model, messages: m, max_completion_tokens: max }) }));
    return d.choices[0].message.content;
  }
  if (PROVIDER === "gemini") {
    const c = msgs.map((x, i) => ({ role: x.role === "assistant" ? "model" : "user", parts: i === 0 && imgs.length ? [...imgs.map(im => ({ inlineData: { mimeType: im.mime, data: im.data } })), { text: x.content }] : [{ text: x.content }] }));
    const d = await j(await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { signal: AbortSignal.timeout(UPSTREAM_MS), method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY }, body: JSON.stringify({ systemInstruction: { parts: [{ text: p.system }] }, contents: c, generationConfig: { temperature: temp, maxOutputTokens: max } }) }));
    return ((d.candidates || [])[0]?.content?.parts || []).map(x => x.text || "").join("");
  }
  throw new Error("No provider configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.");
}

/* optional per-person accounts: set USERS_DIR (and optionally DATA_KEY, 64 hex) to replace the shared token with logins and roles */
const USERS_DIR = process.env.USERS_DIR || "", accounts = USERS_DIR ? require("./accounts.js").open(USERS_DIR, { key: process.env.DATA_KEY || "" }) : null;
const hasKey = !!(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
(function startupChecks() {
  const fail = m => { console.error("Refusing to start: " + m); process.exit(1); };
  if (TOKEN && TOKEN.length < 16) fail("AUTH_TOKEN must be at least 16 characters.");
  if (accounts && !accounts.count()) fail("USERS_DIR has no users. Create one: BTI_ADMIN_PASSWORD='...' node middleware/accounts.js create-admin <name> " + USERS_DIR);
  if (accounts && !isLoop(HOST) && process.env.BEHIND_TLS_PROXY !== "1") fail("account logins must not travel over plain HTTP. Bind to loopback behind an HTTPS proxy, or set BEHIND_TLS_PROXY=1 if one already terminates TLS.");
  if (accounts && hasKey) { /* provider key is allowed: only logged-in users with the 'ai' permission can spend it */ }
  if (!accounts && !TOKEN && hasKey) fail("a provider API key is set but AUTH_TOKEN is not. Anyone who can reach this server could spend your API allowance. Set AUTH_TOKEN.");
  if (!accounts && !TOKEN && !isLoop(HOST)) fail("HOST is not a loopback address and AUTH_TOKEN is not set.");
  if (!accounts && !TOKEN && process.env.INSECURE_NO_AUTH !== "1") fail("AUTH_TOKEN is not set. Set it, or run on loopback with INSECURE_NO_AUTH=1 for local rule-engine testing only.");
  if (ALLOW.includes("*") && !TOKEN && !accounts) fail("ALLOWED_ORIGIN=* needs AUTH_TOKEN.");
})();
const hits = new Map();
setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (t - v.t > 60000) hits.delete(k); }, 30000).unref();
function limited(req) { const k = req.socket.remoteAddress || "?", t = Date.now(); let v = hits.get(k); if (!v || t - v.t > 60000) { v = { t, n: 0 }; hits.set(k, v); } return ++v.n > RATE; }
const bearer = req => String(req.headers.authorization || "").replace(/^Bearer /, "");
function authOK(req) { if (accounts) return !!accounts.session(bearer(req));  if (!TOKEN) return true; const a = Buffer.from(req.headers.authorization || ""), b = Buffer.from("Bearer " + TOKEN); return a.length === b.length && crypto.timingSafeEqual(a, b); }

http.createServer(async (req, res) => {
  res.req = req;
  if (req.method === "OPTIONS") return send(res, 204, {});
  if (limited(req)) { return send(res, 429, { error: "too many requests" }); }
  const url = req.url.split("?")[0];
  if (url === "/health") return send(res, 200, { ok: true, version: BTI.VERSION });
  const ip = req.socket.remoteAddress || "";
  try {
    if (accounts && req.method === "POST" && url === "/auth/login") { const b = await body(req), r = accounts.login(b.username, b.password, ip); return send(res, r.ok ? 200 : r.locked ? 429 : 401, r.ok ? { token: r.token, role: r.role } : { error: r.error }); }
    if (!authOK(req)) return send(res, 401, { error: "unauthorised" });
    if (accounts) {
      const sess = accounts.session(bearer(req)), need = (perm, act) => { if (!accounts.can(sess, perm)) { accounts.audit(sess.user, sess.role, "denied", act); send(res, 403, { error: "your role is not allowed to do that" }); return false; } return true; };
      if (url === "/auth/me") return send(res, 200, { user: sess.user, role: sess.role });
      if (req.method === "POST" && url === "/auth/logout") return send(res, 200, accounts.logout(bearer(req), ip));
      if (req.method === "GET" && url === "/admin/users") { if (!need("users", url)) return; return send(res, 200, accounts.listUsers()); }
      if (req.method === "POST" && url === "/admin/users") { if (!need("users", url)) return; const b = await body(req), r = accounts.addUser(b.username, b.password, b.role, sess.user); return send(res, r.ok ? 200 : 400, r); }
      if (req.method === "POST" && url === "/admin/users/disable") { if (!need("users", url)) return; const b = await body(req); return send(res, 200, accounts.setDisabled(b.username, b.disabled !== false, sess.user)); }
      if (req.method === "GET" && url === "/admin/audit") { if (!need("audit", url)) return; return send(res, 200, { verify: accounts.verifyAudit(), entries: accounts.readAudit(200) }); }
      if (url === "/api/analyse" && !need("analyse", url)) return;
      if (/^\/(api\/(explain|interpret|morphology))?$/.test(url) && req.method === "POST" && !need("ai", url)) return;
      accounts.audit(sess.user, sess.role, "request", req.method + " " + url);
    }
    if (req.method === "POST" && url === "/api/analyse") return send(res, 200, BTI.runFull(await body(req)));
    if (req.method === "POST" && (url === "/api/explain" || url === "/api/interpret" || url === "/api/morphology" || url === "/")) {
      const p = await body(req);
      if (!Array.isArray(p.messages) || !p.messages.length) return send(res, 400, { error: "messages required" });
      return send(res, 200, { text: await callModel(p), provider: PROVIDER });
    }
    send(res, 404, { error: "not found" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, HOST, () => console.log(`Blood Test AI middleware on ${HOST}:${PORT} (provider: ${PROVIDER}${TOKEN ? ", auth on" : ", auth OFF - loopback only"}; rate limit ${RATE}/min)`));
