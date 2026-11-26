/* Blood Test AI — reference middleware (Node 18+, zero dependencies).
   Keeps API keys on the server, adds CORS, and exposes the rule engines over HTTP.
   Run:  ANTHROPIC_API_KEY=... node middleware/server.js
   Env:  PORT (8787) · PROVIDER (anthropic|openai|gemini) · MODEL · AUTH_TOKEN · ALLOWED_ORIGIN (default *)
         ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY · OPENAI_BASE_URL (for compatible servers) */
const http = require("http");
const path = require("path");
const BTI = require(path.join(__dirname, "..", "assets", "js", "core.js"));
["rules-supplied", "units", "refs", "formulas", "insight", "interp", "morph-data", "api"].forEach(f => require(path.join(__dirname, "..", "assets", "js", f + ".js")));

const PORT = +process.env.PORT || 8787, TOKEN = process.env.AUTH_TOKEN || "", ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const PROVIDER = process.env.PROVIDER || (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.OPENAI_API_KEY ? "openai" : process.env.GEMINI_API_KEY ? "gemini" : "none");
const DEFAULT_MODEL = { anthropic: "claude-sonnet-5-5", openai: "gpt-4o", gemini: "gemini-2.0-flash" };

function send(res, code, obj) { res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": ORIGIN, "access-control-allow-headers": "content-type, authorization, x-api-key", "access-control-allow-methods": "POST, GET, OPTIONS" }); res.end(JSON.stringify(obj)); }
function body(req) { return new Promise((ok, no) => { let b = ""; req.on("data", c => { b += c; if (b.length > 25e6) { no(new Error("payload too large")); req.destroy(); } }); req.on("end", () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(new Error("invalid JSON")); } }); }); }

async function callModel(p) {
  const model = process.env.MODEL || p.model || DEFAULT_MODEL[PROVIDER], imgs = p.images || [], msgs = p.messages || [];
  const max = p.maxTokens || 1500, temp = p.temperature == null ? 0.2 : p.temperature;
  const j = async r => { const t = await r.text(); let d; try { d = JSON.parse(t); } catch (e) { d = { raw: t }; } if (!r.ok) throw new Error(r.status + " " + (d.error && (d.error.message || d.error) || t).toString().slice(0, 300)); return d; };
  if (PROVIDER === "anthropic") {
    const m = msgs.map((x, i) => ({ role: x.role, content: i === 0 && imgs.length ? [...imgs.map(im => ({ type: "image", source: { type: "base64", media_type: im.mime, data: im.data } })), { type: "text", text: x.content }] : x.content }));
    const d = await j(await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: max, temperature: temp, system: p.system, messages: m }) }));
    return (d.content || []).map(b => b.text || "").join("");
  }
  if (PROVIDER === "openai") {
    const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const m = [{ role: "system", content: p.system }].concat(msgs.map((x, i) => ({ role: x.role, content: i === 0 && imgs.length ? [{ type: "text", text: x.content }, ...imgs.map(im => ({ type: "image_url", image_url: { url: `data:${im.mime};base64,${im.data}` } }))] : x.content })));
    const d = await j(await fetch(base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + (process.env.OPENAI_API_KEY || "") }, body: JSON.stringify({ model, messages: m, max_completion_tokens: max }) }));
    return d.choices[0].message.content;
  }
  if (PROVIDER === "gemini") {
    const c = msgs.map((x, i) => ({ role: x.role === "assistant" ? "model" : "user", parts: i === 0 && imgs.length ? [...imgs.map(im => ({ inlineData: { mimeType: im.mime, data: im.data } })), { text: x.content }] : [{ text: x.content }] }));
    const d = await j(await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY }, body: JSON.stringify({ systemInstruction: { parts: [{ text: p.system }] }, contents: c, generationConfig: { temperature: temp, maxOutputTokens: max } }) }));
    return ((d.candidates || [])[0]?.content?.parts || []).map(x => x.text || "").join("");
  }
  throw new Error("No provider configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY.");
}

http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, {});
  const url = req.url.split("?")[0];
  if (url === "/health") return send(res, 200, { ok: true, provider: PROVIDER, version: BTI.VERSION });
  if (TOKEN && (req.headers.authorization || "") !== "Bearer " + TOKEN) return send(res, 401, { error: "unauthorised" });
  try {
    if (req.method === "POST" && url === "/api/analyse") return send(res, 200, BTI.runFull(await body(req)));
    if (req.method === "POST" && (url === "/api/explain" || url === "/api/interpret" || url === "/api/morphology" || url === "/")) {
      const p = await body(req);
      if (!Array.isArray(p.messages) || !p.messages.length) return send(res, 400, { error: "messages required" });
      return send(res, 200, { text: await callModel(p), provider: PROVIDER });
    }
    send(res, 404, { error: "not found" });
  } catch (e) { send(res, 500, { error: String(e.message || e) }); }
}).listen(PORT, () => console.log(`Blood Test AI middleware on :${PORT} (provider: ${PROVIDER}${TOKEN ? ", auth on" : ", auth OFF"})`));
