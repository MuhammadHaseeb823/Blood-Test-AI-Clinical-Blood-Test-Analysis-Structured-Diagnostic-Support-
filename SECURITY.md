# Security notes

- The app is static; data stays in the browser (localStorage) unless you configure an AI provider or middleware.
- AI provider keys are held for the browser tab only unless you tick "Remember". Prefer the middleware option for shared use.
- Roles are interface-level. There is no authentication; do not store real patient data in a public deployment.
- Report a vulnerability by opening a private security advisory on the GitHub repository (Security tab), not a public issue.
