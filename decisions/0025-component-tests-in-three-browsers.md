# 0025. Component tests in Chromium, Firefox and WebKit

**Status:** accepted, 2026-12

**Context:** widgets run on other people's sites in every browser, but component tests ran only in Chromium.

**Decision:** `BOOKME_TEST_BROWSERS` chooses the browsers for Vitest in browser mode. Locally the default is Chromium, in CI all three.

**Why:** engine differences (shadow DOM, `light-dark()`, forms, `Intl`) show up at component level, sooner than in e2e.

**Consequences:** the "Components in browsers" job takes longer. Locally, the full run is `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser`.
