# Browser tests
These drive the real app in Chromium. They are separate from the Node tests because they need Playwright.

    npm i -D playwright && npx playwright install chromium
    node tests/browser/pages.js       # every page, desktop and 390 px phone, multi-file and single-file builds
    node tests/browser/features.js    # sandbox, evidence, verification, profiles, offline mode, folder import (network mocked)

Build the single file first: `node tests/build-single.js`.
