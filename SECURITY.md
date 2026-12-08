# Security notes

- The app is static; data stays in the browser (localStorage) unless you configure an AI provider or middleware.
- AI provider keys are held for the browser tab only unless you tick "Remember". Prefer the middleware option for shared use.
- In the browser app, roles are interface-level. The optional middleware can run in **account mode** (see below) with real per-person logins; without it, it has only a shared-token check; do not store real patient data in a public deployment.
- Report a vulnerability by opening a private security advisory on the GitHub repository (Security tab), not a public issue.

## Middleware deployment (secure defaults)
- Binds to `127.0.0.1` by default (`HOST`). It will not start with a provider key and no `AUTH_TOKEN`, with a token shorter than 16 characters, or on a non-loopback host without a token. `INSECURE_NO_AUTH=1` exists for local experiments only.
- CORS allows only origins listed in `ALLOWED_ORIGIN` (comma-separated; loopback only by default). `*` is accepted only together with a token.
- Per-IP rate limit via `RATE_LIMIT` (requests/minute, default 60). It uses the socket address, so behind a reverse proxy it sees the proxy: also rate-limit at the proxy.
- Deploy behind a TLS-terminating reverse proxy; never expose the plain port to the internet.
- Not a substitute for real user authentication; the app has no server-side accounts.


## Middleware account mode (optional, new in 3.11.0)
Set `USERS_DIR` to turn the shared token off and require a login. Create the first admin with `BTI_ADMIN_PASSWORD='long passphrase' node middleware/accounts.js create-admin <name> <dir>`.
- Roles checked on the server: viewer (analyse), analyst (+ AI route), reviewer (+ review), admin (+ users, audit). A request outside the role gets 403 and is logged.
- Passwords: at least 12 characters, stored only as salted scrypt hashes. Five failed logins lock that user from that address for 15 minutes. Sessions expire after 8 hours or 30 minutes idle; disabling a user ends their sessions.
- Audit log (`audit.jsonl`): every login, denial, user change and request; each line contains the hash of the previous line, so editing, removing or reordering lines is detected by `GET /admin/audit` (verify field). It detects tampering; it does not stop someone with file access from deleting the whole file.
- Optional `DATA_KEY` (64 hex characters) encrypts the user file with AES-256-GCM. The audit log is not encrypted; use disk encryption.
- Refuses to start on a non-loopback address unless `BEHIND_TLS_PROXY=1`, so logins do not travel over plain HTTP.
- **Not covered:** TLS itself, multi-factor login, password reset, backups, server hardening, data-protection arrangements, penetration testing. The browser app still keeps patient records in the browser's local storage, which is not a secure clinical record system. Do not use for real patient data without a proper security and governance review.
