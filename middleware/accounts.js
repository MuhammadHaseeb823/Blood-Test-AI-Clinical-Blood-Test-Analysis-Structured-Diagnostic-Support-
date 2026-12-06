/* Server-side accounts, roles, sessions and a tamper-evident audit log for the reference middleware (Node 18+, no dependencies).
   What this adds over the shared token: per-person logins, passwords stored as scrypt hashes, role checks on the server, login lockout,
   expiring sessions, an optional AES-256-GCM encrypted user file, and an audit log where each line includes the hash of the previous one.
   What it does NOT do: it is not a certified clinical information system. It does not provide TLS (put it behind HTTPS), multi-factor login,
   password reset by email, backups, or protection of the machine it runs on. Use real security review before any real patient data.
   CLI:  BTI_ADMIN_PASSWORD='long passphrase' node middleware/accounts.js create-admin <username> [dir] */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

const ROLES = { viewer: ["analyse"], analyst: ["analyse", "ai"], reviewer: ["analyse", "ai", "review"], admin: ["analyse", "ai", "review", "users", "audit"] };
const MIN_PASSWORD = 12, MAX_FAILS = 5, LOCK_MS = 15 * 60 * 1000, SESSION_MS = 8 * 3600 * 1000, IDLE_MS = 30 * 60 * 1000;
const sha = s => crypto.createHash("sha256").update(s).digest("hex");

function hashPassword(pw, salt) { salt = salt || crypto.randomBytes(16); return { salt: salt.toString("hex"), hash: crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex") }; }
function checkPassword(pw, rec) { const h = crypto.scryptSync(pw, Buffer.from(rec.salt, "hex"), 64, { N: 16384, r: 8, p: 1 }), b = Buffer.from(rec.hash, "hex"); return h.length === b.length && crypto.timingSafeEqual(h, b); }
function passwordProblem(pw) {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (/^(.)\1+$/.test(pw) || /^(password|123456|qwerty|letmein)/i.test(pw)) return "That password is too easy to guess.";
  return "";
}

function open(dir, opts) {
  opts = opts || {}; fs.mkdirSync(dir, { recursive: true });
  const usersFile = path.join(dir, opts.key ? "users.enc" : "users.json"), auditFile = path.join(dir, "audit.jsonl"), key = opts.key ? Buffer.from(opts.key, "hex") : null;
  if (key && key.length !== 32) throw new Error("DATA_KEY must be 64 hex characters (32 bytes).");
  const sessions = new Map(), fails = new Map(), now = opts.now || Date.now;

  function readUsers() {
    if (!fs.existsSync(usersFile)) return [];
    const raw = fs.readFileSync(usersFile);
    if (!key) return JSON.parse(raw.toString("utf8"));
    const iv = raw.subarray(0, 12), tag = raw.subarray(12, 28), d = crypto.createDecipheriv("aes-256-gcm", key, iv); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
  }
  function writeUsers(list) {
    const txt = Buffer.from(JSON.stringify(list), "utf8");
    if (!key) return fs.writeFileSync(usersFile, txt, { mode: 0o600 });
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key, iv), enc = Buffer.concat([c.update(txt), c.final()]);
    fs.writeFileSync(usersFile, Buffer.concat([iv, c.getAuthTag(), enc]), { mode: 0o600 });
  }

  /* ---- audit: append-only lines, each carrying the hash of the line before it ---- */
  function lastHash() { if (!fs.existsSync(auditFile)) return "0".repeat(64); const L = fs.readFileSync(auditFile, "utf8").trim().split("\n"); return L.length && L[L.length - 1] ? JSON.parse(L[L.length - 1]).hash : "0".repeat(64); }
  function audit(user, role, action, detail) {
    const e = { ts: new Date(now()).toISOString(), user: user || "-", role: role || "-", action, detail: String(detail == null ? "" : detail).slice(0, 500), prev: lastHash() };
    e.hash = sha(e.prev + JSON.stringify([e.ts, e.user, e.role, e.action, e.detail])); fs.appendFileSync(auditFile, JSON.stringify(e) + "\n", { mode: 0o600 }); return e;
  }
  function verifyAudit() {
    if (!fs.existsSync(auditFile)) return { ok: true, lines: 0 };
    const L = fs.readFileSync(auditFile, "utf8").trim().split("\n").filter(Boolean); let prev = "0".repeat(64);
    for (let i = 0; i < L.length; i++) { let e; try { e = JSON.parse(L[i]); } catch (x) { return { ok: false, line: i + 1, why: "unreadable" }; }
      if (e.prev !== prev || e.hash !== sha(e.prev + JSON.stringify([e.ts, e.user, e.role, e.action, e.detail]))) return { ok: false, line: i + 1, why: "chain broken (line changed, removed or reordered)" }; prev = e.hash; }
    return { ok: true, lines: L.length };
  }
  const readAudit = n => (fs.existsSync(auditFile) ? fs.readFileSync(auditFile, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l)) : []).slice(-(n || 200));

  function addUser(username, password, role, by) {
    username = String(username || "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) return { ok: false, error: "Username: 3 to 40 letters, digits, dot, dash or underscore." };
    if (!ROLES[role]) return { ok: false, error: "Unknown role." };
    const pr = passwordProblem(password); if (pr) return { ok: false, error: pr };
    const l = readUsers(); if (l.some(u => u.username === username)) return { ok: false, error: "That username exists." };
    l.push(Object.assign({ username, role, created: new Date(now()).toISOString(), disabled: false }, hashPassword(password))); writeUsers(l);
    audit(by || "system", "-", "user.create", username + " as " + role); return { ok: true };
  }
  function setDisabled(username, disabled, by) { const l = readUsers(), u = l.find(x => x.username === username); if (!u) return { ok: false, error: "No such user." }; u.disabled = !!disabled; writeUsers(l); if (disabled) for (const [k, s] of sessions) if (s.user === username) sessions.delete(k); audit(by, "-", disabled ? "user.disable" : "user.enable", username); return { ok: true }; }

  function login(username, password, ip) {
    username = String(username || "").trim().toLowerCase(); const fk = username + "|" + (ip || ""), f = fails.get(fk);
    if (f && f.n >= MAX_FAILS && now() - f.t < LOCK_MS) { audit(username, "-", "login.locked", ip); return { ok: false, error: "Too many failed attempts. Try again later.", locked: true }; }
    const u = readUsers().find(x => x.username === username);
    const good = u && !u.disabled && checkPassword(String(password || ""), u);
    if (!u) checkPassword("x", { salt: "00".repeat(16), hash: "00".repeat(64) });   /* same work whether or not the user exists */
    if (!good) { const n = (f && now() - f.t < LOCK_MS ? f.n : 0) + 1; fails.set(fk, { n, t: now() }); audit(username, "-", "login.fail", ip); return { ok: false, error: "Wrong username or password." }; }
    fails.delete(fk); const token = crypto.randomBytes(32).toString("hex");
    sessions.set(sha(token), { user: u.username, role: u.role, start: now(), last: now() }); audit(u.username, u.role, "login.ok", ip); return { ok: true, token, role: u.role, expiresInMs: SESSION_MS };
  }
  function session(token) {
    if (!token) return null; const k = sha(token), s = sessions.get(k); if (!s) return null;
    if (now() - s.start > SESSION_MS || now() - s.last > IDLE_MS) { sessions.delete(k); return null; }
    s.last = now(); return s;
  }
  function logout(token, ip) { const s = session(token); if (s) { sessions.delete(sha(token)); audit(s.user, s.role, "logout", ip); } return { ok: true }; }
  const can = (s, perm) => !!s && (ROLES[s.role] || []).includes(perm);

  return { addUser, setDisabled, login, session, logout, can, audit, verifyAudit, readAudit, listUsers: () => readUsers().map(u => ({ username: u.username, role: u.role, disabled: u.disabled, created: u.created })), count: () => readUsers().length };
}

module.exports = { open, ROLES, passwordProblem, hashPassword, checkPassword };

if (require.main === module) {
  const [cmd, user, dir] = process.argv.slice(2), d = dir || path.join(__dirname, "data");
  if (cmd === "create-admin" && user) {
    const a = open(d, { key: process.env.DATA_KEY }), r = a.addUser(user, process.env.BTI_ADMIN_PASSWORD, "admin", "cli");
    console.log(r.ok ? `Created admin "${user}" in ${d}` : "Not created: " + r.error); process.exit(r.ok ? 0 : 1);
  } else { console.log("Usage: BTI_ADMIN_PASSWORD='...' [DATA_KEY=64hex] node middleware/accounts.js create-admin <username> [dir]"); process.exit(1); }
}
