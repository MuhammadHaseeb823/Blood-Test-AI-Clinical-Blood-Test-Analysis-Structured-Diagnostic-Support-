# Browser tests
These drive the real app in Chromium. They are separate from the Node tests because they need Playwright.

    npm i -D playwright && npx playwright install chromium
    node tests/browser/pages.js       # every page, desktop and 390 px phone, multi-file and single-file builds
    node tests/browser/features.js    # sandbox, evidence, verification, profiles, offline mode, folder import (network mocked)

Build the single file first: `node tests/build-single.js`.

## Click audit

`node tests/browser/click-audit.js bti .` or `node tests/browser/click-audit.js clinqc <path to index.html>` visits every page/view, clicks safe controls (skips delete, export, upload, train and similar) and reports script errors. Slow; exits 1 on errors.

## Accessibility audit

`node tests/browser/axe-audit.js <root> index.html bti out.json` runs axe-core on every page and writes violations to out.json. Needs `npm install axe-core`. It finds only part of the accessibility problems.
