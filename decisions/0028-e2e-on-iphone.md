# 0028. e2e tests on iPhone too (WebKit)

**Status:** accepted, 2026-12

**Context:** the only phone in e2e was the Pixel 7 (Chromium). In Poland a large share of phones are iPhones, and there every browser is WebKit. The first run on iPhone found a bug straight away: Safari interrupts smooth scrolling to the booking card.

**Decision:** `e2e/playwright.config.ts` has an `iphone` project (`devices['iPhone 15']`, WebKit), locally and in the CI matrix. `apps/web/src/site/events.ts` checks after 800 ms whether the card is on screen and, if not, jumps to it without animation.

**Why:** layout and behaviour bugs on iOS show up before a release, not in customer reports.

**Rejected:**

- Desktop WebKit only: it has a different layout (the card is on screen straight away), so it did not see this bug.
- Real iPhones in a test cloud (BrowserStack etc.): a paid service and an account.

**Consequences:** CI has one more e2e job. WebKit in Playwright is not Safari on iOS, so before a release it is worth going through a booking once on a real phone.
