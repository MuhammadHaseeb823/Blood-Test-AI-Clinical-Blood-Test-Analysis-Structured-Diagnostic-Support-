# Security notes

- The app is static; data stays in the browser (localStorage) unless you configure an AI provider or middleware.
- AI provider keys are held for the browser tab only unless you tick "Remember". Prefer the middleware option for shared use.
- Roles are interface-level. The app has no user accounts or login (the optional middleware has only a shared-token check, not per-user access); do not store real patient data in a public deployment.
- Report a vulnerability by opening a private security advisory on the GitHub repository (Security tab), not a public issue.

## Middleware deployment (secure defaults)
- Binds to `127.0.0.1` by default (`HOST`). It will not start with a provider key and no `AUTH_TOKEN`, with a token shorter than 16 characters, or on a non-loopback host without a token. `INSECURE_NO_AUTH=1` exists for local experiments only.
- CORS allows only origins listed in `ALLOWED_ORIGIN` (comma-separated; loopback only by default). `*` is accepted only together with a token.
- Per-IP rate limit via `RATE_LIMIT` (requests/minute, default 60). It uses the socket address, so behind a reverse proxy it sees the proxy: also rate-limit at the proxy.
- Deploy behind a TLS-terminating reverse proxy; never expose the plain port to the internet.
- Not a substitute for real user authentication; the app has no server-side accounts.

