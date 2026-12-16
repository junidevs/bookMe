# Code and test quality audit

State as of 16 December 2026. A companion to `docs/security-audit.md`: that one covers security, this one covers code quality, tests, CI and performance (performance details in `docs/performance.md`).

## Summary

- **The code is consistent and strictly typed.** There is no `any`, `@ts-ignore`, `!.` assertion or TODO comment. Lint runs with `--deny-warnings`.
- **Tests cover every layer**, from logic to the whole system on a cluster. They all pass (table below).
- **The audit found and fixed:**
  - a real bug in Safari on phones;
  - a bug that made the local file server crash on a bad URL;
  - two unused dependencies;
  - formatting that had drifted;
  - missing unit tests for the page logic.
- **Weaker spots remain:** no coverage measurement, the panel tested only through e2e, 3D checked only in Chromium with software WebGL, and a few large files.

## Tests run

Locally on Windows 11 and Node 24.21, 16 December 2026, after the audit changes:

| Command                                                          | What it checks                                                                 | Result                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------- |
| `pnpm check`                                                     | format, lint, types of all packages, unit and script tests                     | 20/20 tasks                                   |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser` | widgets, loader and design system in real browsers with MSW                    | 99/99 (33 tests × 3 engines)                  |
| `TEST_DATABASE_URL=… pnpm test:integration`                      | API on a real Postgres 18.7                                                    | 52/52, together with the API unit tests 61/61 |
| `TEST_DATABASE_URL=… pnpm coverage`                              | coverage of every part, with thresholds                                        | 13/13 parts above the threshold               |
| `pnpm build && pnpm test:e2e`                                    | the whole system in 5 projects (Chromium, Firefox, WebKit, Pixel 7, iPhone 15) | 124 passed, 31 skipped on purpose, 0 failures |
| `pnpm budgets`                                                   | sizes after gzip                                                               | all within budget                             |
| `actionlint` 1.7.12                                              | workflow syntax                                                                | no findings                                   |

The same `pnpm check` (20/20) and API integration tests (52/52) also passed on **Node 26.15.0 on Linux**: in a `node:26.15.0-slim` container, on a clean copy of the repo, with an install from scratch.

The skipped e2e tests are the ones that by design run in a single project:

- 3D scene and performance: Chromium only, because only it has software WebGL;
- team management: Chromium only, because it changes shared data;
- the 1280 × 900 layout test: desktop only.

**Regression.** A full run of these commands is the regression test. Every bug fixed in the project has a test that reproduces it. Examples: `.ics` with a slash, colours lost on someone else's page, a clicked slot that does not go into the card, scrolling in Safari.

## Numbers

Lines of code without tests and with tests. Test cases counted in `*.test.ts` and `*.spec.ts` files, not multiplied by browsers.

| Part           | Code | Tests       | Notes                                                  |
| -------------- | ---- | ----------- | ------------------------------------------------------ |
| `apps/api`     | 2241 | 1126        | best covered, because the safeguards are here          |
| `apps/web`     | 2519 | approx. 240 | scene and page logic in `node --test`, the rest in e2e |
| `apps/panel`   | 514  | 20          | only the CSP test; behaviour in e2e                    |
| `apps/dev-idp` | 257  | 36          |                                                        |
| `modules/*`    | 1033 | 538         | tests in the browser with MSW                          |
| `packages/*`   | 2111 | 303         |                                                        |
| `scripts`      | 1546 | 268         |                                                        |
| `e2e`          |      | 435         |                                                        |
| **Total**      |      |             | **199 cases**                                          |

Largest files:

- `apps/web/src/scene/salon.ts`: 635 lines;
- `scripts/start.ts`: 471;
- `apps/web/src/scene/index.ts`: 427;
- `apps/api/test/integration/auth.test.ts`: 358.

## Static review

| Check                                   | Result                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `strict` in every `tsconfig`            | yes                                                                                       |
| `any`, `@ts-ignore`, `@ts-expect-error` | 0                                                                                         |
| non-null `!.` assertions in code        | 0                                                                                         |
| linter suppressions in code             | 1: `apps/api/src/app.ts:2`, `reflect-metadata` import for its side effect, with a comment |
| TODO, FIXME                             | 0                                                                                         |
| `console.log`                           | only in CLI programs (`migrate`, `seed`, `dev-idp`)                                       |
| SQL built from text (`sql.unsafe`)      | only the migration runner (fixed files from the repo) and a test helper                   |
| packages outside `catalog`              | 0                                                                                         |
| unused dependencies                     | 2, removed (see below)                                                                    |

## What the audit found and what I did

| #   | Finding                                                                                                                                                                                                                             | Severity                              | What was done                                                                                                                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Safari on iPhone:** after clicking a slot in the list, the page did not scroll to the booking card. WebKit interrupts smooth scrolling when the calendar changes height, so the customer saw the list instead of the card.        | high, affects a large share of phones | Fix in `apps/web/src/site/events.ts`: if the card is still off screen after 800 ms, the page jumps to it. New e2e project `iphone` (WebKit, iPhone 15) locally and in CI. A unit test reproduces the interrupted scrolling. |
| 2   | The page logic (`requestChoice`, `stationOf`, `minutesIn`) had no unit tests                                                                                                                                                        | medium                                | `apps/web/src/site/events.test.ts`: 7 tests, including event order, scrolling, `prefers-reduced-motion` and the change to summer time                                                                                       |
| 3   | `pnpm check` did not pass because of the formatting of three files                                                                                                                                                                  | medium, because CI would stop         | formatted                                                                                                                                                                                                                   |
| 4   | Unused dependencies: `msw` in `widget-kit` and `@sentry/nuxt` in the panel                                                                                                                                                          | low                                   | removed; Sentry in the panel stays a documented gap                                                                                                                                                                         |
| 5   | Component tests ran only in Chromium                                                                                                                                                                                                | medium                                | all three engines in CI ([decision 0025](../decisions/0025-component-tests-in-three-browsers.md))                                                                                                                           |
| 6   | No size budgets and no test that three.js does not block booking                                                                                                                                                                    | medium                                | `pnpm budgets` and `e2e/tests/perf.spec.ts` ([0024](../decisions/0024-size-budgets-and-performance-tests.md))                                                                                                               |
| 7   | The frame time test always passes (full or reduced quality), so it will not detect the scene growing                                                                                                                                | medium                                | draw budget from `renderer.info` ([0026](../decisions/0026-scene-draw-budget.md))                                                                                                                                           |
| 8   | e2e waited for `check` on three systems                                                                                                                                                                                             | low                                   | e2e starts straight away                                                                                                                                                                                                    |
| 9   | `scripts/static-server.ts`: a request with bad encoding (`/mfe/%E0`) threw `URIError` in the request handler and stopped the server used by `pnpm dev` and e2e. Production is not affected, because nginx serves the modules there. | medium                                | `safeJoin` then returns `null` (404); new test in `static-server.test.ts`                                                                                                                                                   |

## Test coverage

`pnpm coverage` (`scripts/coverage.ts`, [decision 0030](../decisions/0030-test-coverage-with-thresholds.md)) measures every part and stops CI when lines or branches fall below the threshold. The thresholds are the measured result rounded down to a multiple of 5. Measurement from 16.12.2026, API with the database:

| Part                       | Lines %         | Branches %      | Functions % | Threshold (lines/branches) |
| -------------------------- | --------------- | --------------- | ----------- | -------------------------- |
| api (unit and integration) | 88,8            | 73,0            | 89,3        | 85/70                      |
| contracts                  | 92,0 (was 49,5) | 88,0 (was 29,6) | 71,7        | 90/85                      |
| i18n                       | 88,9            | 62,2            | 88,2        | 85/60                      |
| ui                         | 94,9 (was 84,7) | 61,3 (was 48,4) | 94,7        | 90/60                      |
| widget-kit                 | 92,5            | 61,5            | 85,7        | 90/60                      |
| loader                     | 86,5            | 74,1            | 85,7        | 85/70                      |
| calendar                   | 93,4            | 77,5            | 93,9        | 90/75                      |
| booking-form               | 100 (was 82,9)  | 65,7 (was 54,3) | 96,2        | 95/65                      |
| reviews                    | 100             | 100             | 93,3        | 95/95                      |
| web (page and scene logic) | 78,2            | 85,7            | 66,7        | 75/85                      |
| panel (logic)              | 88,5            | 95,7            | 100         | 85/95                      |
| dev-idp                    | 42,4            | 60,0            | 33,3        | 40/60                      |
| scripts                    | 49,0            | 82,7            | 45,5        | 45/80                      |

The low numbers are explained:

- **`scripts`:** the `main` functions that drive Docker and the cluster (`start.ts`, `dev.ts`, `db-backup.ts`) are not covered. They run in full in the "Images on k3d" job and in every e2e run.
- **`dev-idp`:** this is a login server for local work only, tested by the login e2e tests.
- **`web`:** `sceneAllowed`, `hasWebGL` and `sentry.ts` need a browser. They are checked by `perf.spec.ts` and "booking works without WebGL".

What I added after the first measurement:

- **`packages/contracts/test/client.test.ts`** (11 tests): the API client that all widgets use.
  - GET is retried after a 5xx and a network error, POST never, so that a booking is not created twice. A mutation test confirmed that breaking this rule ends in a red test.
  - `Retry-After` works, capped at 10 s.
  - Backoff has full jitter.
  - Error codes from the contract are passed on, and unknown or unreadable ones are turned into `internal`.
  - A response that does not match the schema ends in `invalid_response`.
  - Names and identifiers are escaped, so a value cannot reach a different endpoint.
  - Cookies are sent only on request (`credentials`).
- **`modules/booking-form/test/ics.test.ts`** and a test of downloading the `.ics` file in the widget: RFC 5545 escaping, CRLF, UTC time, "Umów kolejną wizytę" ("Book another visit").
- **Tests of `<bookme-chip>` and `<bookme-field>`**: neither element is used anywhere, but they are public, so they stay ([decision 0032](../decisions/0032-design-system-elements-are-public.md)).
- **Panel logic in `apps/panel/app/lib/agenda.ts`** with tests ([decision 0031](../decisions/0031-panel-logic-outside-components.md)).

## What remains (recommendations)

| Recommendation                               | Status                                                                                                                                                                                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage measurement for the API and widgets | **done**: `pnpm coverage` with thresholds, "Test coverage" job in CI                                                                                                                                                                                                                        |
| Panel tests outside the full system          | **done**: logic in `lib/agenda.ts` with `node --test`, and interface states in `e2e/tests/panel-states.spec.ts` with a mocked API (`page.route`), in all 5 projects. Tests of the Vue components alone would need `@vue/test-utils` or `@vitejs/plugin-vue`, which are outside the catalog. |
| Splitting `scene/salon.ts`                   | **done**: `salon.ts` (334 lines, room layout, wall, lights) and `furniture.ts` (339, individual pieces). Scene images before and after the split are byte-for-byte identical (SHA-256).                                                                                                     |
| Sentry in the panel                          | open, waiting for a Sentry account                                                                                                                                                                                                                                                          |
| 3D in Firefox and Safari on real hardware    | open, manually before release                                                                                                                                                                                                                                                               |
| Mutation tests for `apps/api` (e.g. Stryker) | open, a new package. One manual mutation test of the API client done.                                                                                                                                                                                                                       |

## CI: what is tested and where

| Job                          | Linux | Windows | macOS | Browsers                                      | What it gives                                                                                            |
| ---------------------------- | ----- | ------- | ----- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Names and pinned actions     | yes   |         |       |                                               | naming convention, actions pinned to a SHA                                                               |
| Build, types and tests       | yes   | yes     | yes   |                                               | lint, format, types, unit and script tests, build; size budgets on Linux                                 |
| Components in browsers       | yes   |         |       | Chromium, Firefox, WebKit                     | widgets, loader and design system with MSW                                                               |
| API on Postgres              | yes   |         |       |                                               | API, safeguards, IDOR, limits, idempotency, team                                                         |
| End to end (5 projects)      | yes   |         |       | Chromium, Firefox, WebKit, Pixel 7, iPhone 15 | booking, panel, someone else's page, axe in light and dark mode, 3D and performance in Chromium          |
| Images on k3d                | yes   |         |       | Chromium, Pixel 7                             | images, manifests, migrations, data survives a second `pnpm start`                                       |
| Test coverage                | yes   |         |       | Chromium                                      | coverage of every part with thresholds (`pnpm coverage`), table in the run summary                       |
| security (separate workflow) | yes   |         |       |                                               | CodeQL, review of new dependencies, `pnpm audit`, gitleaks, Trivy on images; also weekly without changes |
| release                      | yes   |         |       |                                               | amd64 and arm64 (Graviton) images only for the released parts                                            |

### Does CI test what matters most

- **Yes:**
  - booking from start to finish in all engines and on both types of phone;
  - double booking and limits on a real Postgres;
  - panel authorisation (IDOR, another salon, staff member versus owner);
  - widgets on someone else's page;
  - booking without WebGL;
  - accessibility;
  - running after deployment on Kubernetes.
- **Less well:**
  - Windows and macOS check only the build and the tests without a browser. The macOS runners have no Docker, and Windows does not run Linux containers, so Postgres, e2e and `pnpm start` run in CI only on Linux. I checked `pnpm start` on Windows manually on this computer.
  - WebKit in Playwright is not Safari: among other things it lacks Safari's privacy protections (ITP) and a real iOS. Before release it is worth going through a booking once on an iPhone.
  - 3D is checked only by Chromium with software WebGL, without a real GPU.

## What I did not check

- No workflow was run on GitHub. actionlint checks only syntax and expressions.
- Node 26 outside a container: locally it is Node 24.21. The tests on Node 26.15.0 passed in a Linux container.
- Linux and macOS as a developer machine: the scripts have branches for them, but I ran them only on Windows.
