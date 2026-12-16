# Progress

Work log for bookMe. Every stage from `docs/plan.md` has an entry here: what was done, which commands passed, which decisions were made and what could not be checked.

## Working environment

- The folder was empty, so the project was built from scratch (there was no older mini-booking to migrate).
- The computer has Node 24.21.0, and the plan requires Node 26.15.0. Downloading a portable Node 26 into `.tools/` was blocked by session permissions, and I did not do a global install. So:
  - `package.json` requires `node >=26.15.0` and `pnpm-workspace.yaml` has `engineStrict: true`, as in the plan;
  - locally I run pnpm with `pnpm_config_engine_strict=false`, and Node 24 also runs `.ts` files without compilation;
  - the Docker images use Node 26.15.0, so the cluster runs on the right version.
  - **For you to do:** `nvm install 26.15.0 && nvm use 26.15.0`, then a normal `pnpm install`.

## Stage 1: Foundation

Done:

- pnpm workspace with the version catalogue copied unchanged from the plan, Turborepo, shared tsconfigs (`packages/tsconfig`: `base`, `dom`, `node`), oxlint, oxfmt, husky.
- `scripts/check-names.ts`: commit and PR title `type(scope): description`, branch `type/words-with-hyphens`. Hooks: `commit-msg` (commit), `pre-commit` (oxlint and oxfmt), `pre-push` (branch).
- `packages/contracts`: schemas in `zod/mini` with `jitless`, events on `document` with replay of the last event, an API client with retries only for GET, time in the salon's time zone, demo data, a mock API in MSW under `/mocks`.
- `packages/i18n`: pl and en texts (a missing key in en is a type error), formats for price, duration, hours and days.

Decisions:

- Internal packages export `.ts` sources; relative imports have the `.ts` extension, because Node runs them without compilation and bundlers understand them (`allowImportingTsExtensions`).
- Schemas are written once, in `zod/mini`. The API accepts them through Standard Schema, so there is no second copy in full Zod.
- Unknown fields in `POST /bookings` are dropped silently (`z.object` strips them), so they never reach the database, and older widgets do not get a 400 after a field is added.
- I added `GET /api/v1/businesses/:slug/slots/next?limit=3` for the "Najbliższe wolne terminy" (Next free slots) list (the plan allows adding to the API).
- Extra scopes without a folder: `deps` (Dependabot), `release` (release-please), `repo` (files in the root directory).
- Prices are in grosz (`priceMinor`), service names in both languages (`name.pl`, `name.en`).

## Stage 2: API and data

Done:

- `apps/api`: NestJS 12.6.3 in ESM on Fastify, modules `businesses`, `bookings`, `reviews`, `auth`, `panel`, `health`, `database`. Built by Vite 8 in SSR mode (`oxc.decorator.legacy`), entry points `main`, `migrate`, `seed`.
- Validation only through schemas from `@bookme/contracts` (`@Body({ schema })`, `@Param`, `@Query`) and a global `StandardSchemaValidationPipe`. One global filter turns errors into `{ "error": code }`.
- Migrations in SQL (`src/database/migrations.ts`) under an advisory lock. Double booking is blocked by `exclude using gist` with `btree_gist`.
- Seed: Studio Fala, three services, opening hours, four reviews, demo bookings for 7 days (`demo = true`). Running the seed again replaces only the demo bookings.
- OIDC sign-in with PKCE, `state` and `nonce` through `openid-client` 6. The flow secrets are stored in the database under a hash of the `bookme_flow` cookie. The session is a random token in an `HttpOnly; SameSite=Lax` cookie (on HTTPS `__Host-` and `Secure`), with only its SHA-256 in the database. The salon is bound to the account at the first sign-in with a verified e-mail; after that `sub` is what counts.
- A global guard (deny by default, `@Public()` for public routes), a `@nestjs/throttler` rate limit with the counter in Postgres (`insert … on conflict do update`), `trustProxy` with the list of ingress addresses.
- `apps/dev-idp`: `oidc-provider` 9 with its own sign-in screen in Polish (login `anna`, any password); it refuses to start when the issuer is not on localhost or `BOOKME_ENV=production`.

Commands that passed:

- `pnpm check` (lint, format, types, unit tests).
- `TEST_DATABASE_URL=postgres://booking:booking@localhost:5432/booking_test pnpm --filter @bookme/api test:integration`: 38 tests on Postgres 18.7, including an empty body → 400, six concurrent bookings of the same slot → one 201 and five 409, idempotency, a full OIDC sign-in through dev-idp, salon isolation, expired and revoked sessions, 429 with `Retry-After` also with two API instances and a forged `X-Forwarded-For`.

Decisions:

- Fastify is not a dependency of the API (it is not on the package list), so the request and response types are written locally in `src/common/http.ts`.
- `@Headers()` in NestJS does not accept `schema`, so the controller checks the `Idempotency-Key` header with the same schema from the contracts.
- A bad slot (not on the grid or in the past) is 422 `slot_unavailable`; the same idempotency key with different data is 422 `idempotency_conflict`. Both codes are new in the contract.
- Double booking is blocked for the whole salon (one station at a time), exactly as in the rule from the plan.
- Sentry 11 no longer has `sendDefaultPii`; instead, `dataCollection` turns off personal data, cookies, headers, bodies and query strings.
- The oxlint rule `no-unused-private-class-members` is turned off, because it gets confused by fields used in `this.sql\`…\`` templates.
- The stage 1 commit is waiting for a GPG signature (the repo has `commit.gpgsign=true`), and I do not have the key passphrase. I do not bypass signing, so the commits will be created when you enter the passphrase.

## Stage 3: design system, loader and widgets

Done:

- `packages/ui` (Lit): tokens with `light-dark()`, buttons, tiles, pills, fields, stars, SVG icons. `--bookme-accent` overrides the accent, and `--bookme-radius` the radius of pills and fields.
- `packages/widget-kit`: `defineWidget(tag, mount)` creates a custom element with shadow DOM, the attributes `business`, `lang` and `api`, styles through `adoptedStyleSheets` (no `<style>`, so the page's CSP does not block them) and an error boundary with "Spróbuj ponownie" (Try again). Under `/build`, a shared Vite configuration (targets chrome123, firefox120, safari17.5, also for CSS) and a manifest with SHA-384.
- `modules/loader`: loads `ui` once, then a module when the element comes near the screen (600 px before the screen, or immediately with `loading="eager"`). The file is loaded with native SRI (`<script type="module" integrity>`); with a wrong checksum the module does not start, and a message and a retry appear in place of the widget.
- `modules/calendar` (Solid), `modules/booking-form` (Angular 22, zoneless), `modules/reviews` (Svelte 5).
- `examples/embed`: someone else's page with a plum accent, `--bookme-radius: 4px` and the Georgia typeface.

Commands that passed:

- `pnpm check`.
- `pnpm test:browser`: 24 tests in Chromium (ui 5, widget-kit 2, loader 4, calendar 7, booking-form 5, reviews 1).
- Manually in Playwright on `examples/embed`: the button has the background `rgb(122, 36, 87)` (the page's accent), a 4 px radius and the Georgia typeface; a booking goes through, and the console has no errors.

Decisions:

- Angular: signal `input()` does not work with `createComponent` without AOT compilation of the host template (NG0950), so the configuration goes through an `InjectionToken`. `ViewEncapsulation.None`, because widget-kit adds the styles to the shadow root. Built with `@angular/build:application` (Angular CLI), then the manifest.
- `ui` imports the configuration from `widget-kit/build` by a relative path, so that there is no package cycle in Turbo.
- On this computer port 8080 is taken by another program (AgentService), and 3001 and 4000 by another project in Docker. The gateway port is set by `BOOKME_PORT` (default 8080), and the `pnpm dev` ports are 3100–3104. I checked on 18080 and 18081.
- Escaping in the `.ics` file fixed (previously `\` was not escaped).

## Stage 4: booking page and panel without 3D

Done:

- `apps/web` (Next 16.5.1, React 19.3.1, `output: 'standalone'`): `/` in Polish, `/en` in English (two root layouts in route groups). A header with a mark made of seven strokes and a language switch, the scene as a smooth green background (`#1d625e`), a 448 px card with three steps (calendar, form, confirmation; the page only toggles `hidden` based on events), a bar with the rating, a quote and the opening hours, a list of the next slots (a click sends `bookme:choice-requested` and, if needed, `bookme:slot-cleared`), a scale model with pins as buttons, reviews from the widget.
- The text data (salon, reviews, next slots) is rendered by the server from `API_INTERNAL_URL`. When the API does not respond, the page still renders, and the widgets load the data themselves.
- CSP with a nonce on every request (`src/proxy.ts`, Next 16 instead of `middleware`): `script-src 'self' 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `base-uri 'none'`, plus `nosniff`, `Referrer-Policy`, `Permissions-Policy`, and HSTS only over HTTPS. The page tokens go in `<style nonce>`.
- `apps/panel` (Nuxt 4.7.1, `ssr: false`, `nuxt generate`, base `/panel/`): sign-in through `/api/auth/login`, a 7-day agenda grouped by day (a list, not a table), "Wcześniej"/"Później" (Earlier/Later), "Odwołaj" (Cancel) with a confirmation, the message "Nie udało się zalogować." (Sign-in failed.) after `?login=failed`, the language from the user's choice or the browser. Tokens through `adoptedStyleSheets` (no inline styles).
- `scripts/static-server.ts --prefix /panel/` serves the panel under a prefix (locally, before the images exist).
- The icon in a selected tile inherits the colour (`color: inherit` in `bookme-icon`); previously it was dark on a dark green background. Test in `packages/ui`.

Commands that passed:

- `pnpm check` (17 tasks, including `tsc` for the booking page and `vue-tsc` for the panel), `next build`, `nuxt generate`.
- Manually in Playwright through the gateway on 18080: a booking from the booking page at 1280 and 390 px (a click on a slot in the list goes to the card, "Dalej" (Next), details, confirmation; the slot disappears from the list), sign-in as `anna` through dev-idp and cancelling a visit at 1280 (light) and 390 px (dark), with no horizontal scrolling; the console has no errors (apart from the expected 401 from `/api/auth/me` before sign-in). Screenshots at 390, 768 and 1280 px, light and dark, reviewed.

Decisions:

- The booking page renders dynamically, because the CSP nonce requires rendering on each request.
- The panel is static (SPA): it does not need a server, and the data requires the session cookie anyway. Nuxt inserts two inline scripts (`importmap` and `window.__NUXT__`); the panel's CSP in the image will get their SHA-256 hashes, computed after the build (stage 5).
- I will add Sentry to the booking page and the panel together with WebGL errors in stage 6. The packages are already in the dependencies.

Not checked:

- `next dev` through the gateway (HMR over WebSocket): the gateway does not pass `upgrade` through yet. I will do it in stage 5 together with `pnpm dev`.
- The e2e and axe tests for the booking page and the panel will come in stage 5 (the `e2e` package).

## Stage 5: one command

Done:

- `scripts/start.ts` (only built-in Node modules): checks Docker and the ports (before downloading anything), downloads k3d 5.9.0 and kubectl 1.37.3 into `.tools/` and checks the SHA-256 checksums written in the script for Linux, macOS and Windows, builds the images with `docker buildx bake`, creates or resumes the k3d cluster (`rancher/k3s:v1.37.3-k3s1`), loads the images, deploys `infra/k8s/local`, waits for the rollout, runs the seed and checks the addresses. Its own kubeconfig in `.tools/kubeconfig`; `~/.kube/config` stays untouched. `--stop` and `--reset`.
- Ports: `BOOKME_PORT` (8080) and `BOOKME_EMBED_PORT` (8081). The cluster remembers the ports in `.tools/state.json`; other ports require `pnpm reset`.
- Images are tagged with the image ID, so a changed image gets a new tag and Kubernetes deploys it, and an unchanged one is not loaded a second time.
- `infra/docker/Dockerfile` with the shared stages `deps` (pnpm fetch) and `build` (one `turbo run build`), targets: `api`, `web`, `dev-idp` (Node 26.15.0 slim, without npm, user 1000), `panel`, `embed` and `module` (nginx-unprivileged 1.31.7, user 101). Base images pinned by digest. `infra/docker/docker-bake.hcl` builds 10 images.
- Kustomize: `infra/k8s/module` (the microfrontend template), `apps/*` (api, web, panel, ui, loader, calendar, booking-form, reviews), `base` (a namespace with the `restricted` profile, ingress), `local` (Postgres 18.7 as a StatefulSet, dev-idp, someone else's page on NodePort 30081, plain-text secrets only locally), `production` (TLS on the ingress, secrets from outside the repo; to be expanded in P2). Every pod: `runAsNonRoot`, `readOnlyRootFilesystem`, `drop: [ALL]`, `seccompProfile: RuntimeDefault`, no service account token.
- Migrations are run by the API's init container (the advisory lock protects against parallel pods). The API has two replicas.
- nginx headers: modules with CORS `*`, CORP `cross-origin`, CSP `default-src 'none'`, `immutable` for versions and `no-cache` for manifests; the panel with a CSP containing the SHA-256 hashes of Nuxt's two inline scripts (`apps/panel/scripts/csp.ts`, computed after every build).
- `scripts/dev.ts` (`pnpm dev`): writes `.env` (a random OIDC client secret, kept between runs), starts Postgres in Docker (`bookme-postgres` with a `booking_test` database for the integration tests), runs the migrations and the seed, and then starts the API, the booking page (`next dev`), the panel (`nuxt dev`), the modules (`vite build --watch`), dev-idp, the gateway and someone else's page. `--built` does the same from production builds (for `pnpm build && pnpm test:e2e`).
- The development gateway passes WebSocket through (Next and Nuxt HMR) and does not crash when the browser drops the connection.
- The `e2e` package (Playwright and axe): a booking from the card, a slot from the list goes to the card, "Dalej" (Next) is visible at 1280 × 900, the English version, a booking without WebGL, the accent, corner radius and typeface of someone else's page (also on a selected tile), a booking on someone else's page, sign-in and cancelling a visit with no horizontal scrolling, a failed sign-in, an account without a salon, axe in light and dark mode on the booking page, in the panel and on the sign-in screen. Projects: chromium, firefox, webkit and phone (Pixel 7).

Commands that passed:

- `BOOKME_PORT=28080 BOOKME_EMBED_PORT=28081 pnpm start`: a new cluster, a second run, `pnpm stop` and a restart. Bookings are kept (38 non-demo bookings before and after).
- Simulation of a fresh clone: a copy of the files from git without `node_modules`, `.tools` and builds, then `node scripts/start.ts` without `pnpm install`: passed (on the existing cluster; I checked creating the cluster from scratch with the first run).
- `E2E_BASE_URL=http://localhost:28080 E2E_EMBED_URL=http://localhost:28081 pnpm test:e2e`: 63 tests in four projects (one skipped: a desktop-only layout).
- `pnpm build && BOOKME_PORT=18080 pnpm test:e2e` (the system from `scripts/dev.ts --built`): 63 tests.
- `pnpm check` (19 tasks), `TEST_DATABASE_URL=… pnpm test:integration` (39 tests).
- `pnpm dev` on 18080: booking page, panel, API, modules, dev-idp, someone else's page; Next and Nuxt HMR through the gateway works.

Decisions:

- On this computer port 8080 is taken, so I checked everything on 28080/28081 (cluster) and 18080/18081 (dev). When 8080 is taken, the script says in one sentence what to do.
- `k3d image import` on Windows breaks paths with a drive letter, and with the containerd image store in Docker Desktop, multi-platform indexes cannot be loaded. So the images go through `docker save --platform linux/<arch>`, `docker cp` and `ctr -n k8s.io images import` straight into the node; then the script checks `crictl images`, because k3d reported success despite an error.
- The generated overlay lives in `.tools/k8s/`, because inside `infra/k8s/local` Kustomize sees a cycle.
- Node does not strip types from files in `node_modules`; the dev-idp image moves the workspace packages (`.ts` sources) outside `node_modules` and leaves symlinks.
- Behind the k3d load balancer all browsers on the laptop have one address. Locally (`infra/k8s/local` and `pnpm dev`) the limits are 1200 requests and 120 bookings/sign-ins per minute instead of 120 and 10, so that e2e in four browsers does not get 429. The limiter works; the default values are checked by the integration tests, and production does not change them. The strict limit is set by a new variable, `RATE_LIMIT_STRICT_PER_MINUTE` (test in `auth.test.ts`).
- `TRUST_PROXY` in the cluster is `10.42.0.0/16` (k3s pods, including Traefik). Traefik overwrites `X-Forwarded-For` coming from outside. Narrowing it to Traefik alone (NetworkPolicy) is left for P1.
- The panel fetches up to 200 visits per week (the API maximum); with 100 the list was cut off after many cancellations.
- In `next dev` the CSP allows inline styles, because the Next development overlay adds `<style>` without a nonce. Production has the nonce.
- `pnpm dev` on Windows stops whole process trees (`taskkill /T`), because the signal only reaches the shell.

Not checked:

- Linux and macOS (`start.ts` has checksums and paths for them, but I only ran it on Windows).
- Node 26: locally it is Node 24.21; the images use Node 26.15.0.
- A truly fresh computer without images in the Docker cache.

## Stage 6: 3D scene, scale model and fallback images

Done:

- `apps/web/src/scene/` (TypeScript, three.js 0.187.0, no React): `textures.ts` (terrazzo with 1100 chips, a fake reflection in the mirror), `salon.ts` (190 slats in an `InstancedMesh` with the wave `0.09·sin(1.15x + φ) + 0.05·sin(2.6x − 0.8)`, chairs, mirrors in an arch with a glowing frame, shelves with bottles made with `LatheGeometry`, scissors, a trolley with three hair dyes and a 12-colour swatch chart, a hairdryer, plants with 22 leaves, lamps, an invisible façade with arches that only casts a shadow), `lighting.ts` (the sun by the hour, pure numbers, tests), `motion.ts` (fixed-duration tweens and damping, tests), `index.ts` (`createSalonScene` with the interface from the plan).
- The camera follows the table in the plan; `setViewOffset` centres the chair in the space not covered by the card. Opening the page: one camera move to the first station. Choosing a service: a camera move and a chair rotation. Hour: smooth light, and the lamps in the afternoon. Cursor: the slats slide out by up to 0.24 m. Click: a chair rotation. Booking: all chairs rotate and a wave runs across the wall. Scale model: a 10.6 × 0.3 × 4.1 slab, a 2.5 m wall, a transparent background, rotation of ±0.95 rad, a raised chair when a service is pointed at.
- Frames only during motion (`canvas[data-scene]` = `moving`/`idle`); every motion ends by itself (longest tween 2.4 s, damping under 2 s).
- Booking page: `SceneHost.tsx` (the station image immediately, three.js through `import()` after `load` and a moment of idle time; none of this with `prefers-reduced-motion`, `saveData`, no WebGL or after a context loss; errors go to Sentry), `SalonModel.tsx` (the scale model starts when it comes near the screen, the pins are buttons positioned from `onFrame`, dragging and two rotation buttons, pointing at a service in the list or at a pin raises the chair and shows the price), an hour label above the chair.
- Sentry in the browser: `src/site/sentry.ts` and `src/instrumentation-client.ts`, loaded only when the server provides `SENTRY_DSN` (the `data-sentry-dsn` attribute); no personal data. The CSP `connect-src` then allows the Sentry address.
- `pnpm scene:images` (`apps/web/scripts/scene-images.ts`): serves the scene with the types stripped (`stripTypeScriptTypes`) and three.js through an import map, takes screenshots in Playwright and encodes them to WebP in the browser: `public/salon/station-{1,2,3}.webp` (1600 × 724) and `model.webp` (1000 × 760, transparent), plus `src/site/model-pins.ts` (the pin positions on the scale model image).
- e2e tests (`e2e/tests/scene.spec.ts`): the scene returns to rest within 5 s after every motion and after the cursor leaves; the fallback image changes with the service and three.js does not start with reduced motion; CPU time per frame at 4× slowdown (CDP); the scale model rotates with the buttons, and a pin selects a service. The "booking works without WebGL" test also checks the fallback image. Chromium in the tests has software WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader`).

Commands that passed:

- `pnpm check` (20 tasks, including the new scene tests in `@bookme/web`), `pnpm build`.
- e2e on `pnpm dev` (18080): chromium and phone 38 tests, firefox and webkit (booking page, scene, axe) 22 tests.
- `BOOKME_PORT=28080 BOOKME_EMBED_PORT=28081 pnpm start`, then `E2E_BASE_URL=http://localhost:28080 pnpm test:e2e`: 72 tests, 8 skipped (WebGL only in Chromium, desktop-only layouts).
- Screenshots reviewed: 1280 light, 1280 dark (scale model), 768, 390 dark, the scene with each service.

Decisions:

- three.js with the scene is a separate chunk: 151 KB gzipped (plan: 154 KB). It is downloaded only after `load`.
- The 8 ms budget is measured as the JS time of one frame (`render`). On its own, at 4× slowdown, the scene averages about 6.6 ms (slowest frame 8–9 ms) at full quality. To get there: all materials are compiled at start-up (`renderer.compile`), the shadow is redrawn only when something that casts it moves (not when the camera moves), and the static meshes and each chair are merged into one mesh per material. When the average of the recent frames exceeds 8 ms, the scene switches to a 1024 shadow map and a resolution of 1 (`data-quality="reduced"`). With four parallel tests and the cluster on the same computer the average rises and the scene lowers its quality, which means the safeguard works; the test accepts both results.
- Sun: the positions in the plan are absolute positions, and the light target is (3.7, 0.4, −1.2). The façade is tall (16 m), and the arches reach 5.45 m, so that the sun does not shine in over the façade and the window-shaped patches fall on the wall, not only on the floor. The plan does not give the height of the arches.
- Scale model: with aspect ratios narrower than 1.7:1 the 20° angle grows so that the whole slab fits in the width. The scale model's mirrors are scaled down to 0.82, because the wall is 2.5 m.
- The chairs stand with their backs to the camera, facing the mirror, rotated by 0.45 rad, so that the leather and stitching are visible.
- Scene fallback image: `object-position` 30% on desktop and 76% on phones, so that the chair stands where the live scene will put it.
- Widgets get `suppressHydrationWarning`: the loader adds `data-state` to them before React hydration, which caused a warning in `next dev`.
- Station highlighting (list, pin → scale model) is a local list of functions in `events.ts`, not a public event.

Not checked:

- 3D on a real phone and on a real GPU (only SwiftShader in Chromium). WebGL in headless Firefox and WebKit: the scene tests are skipped there, and the page shows the image or the scene depending on the engine.
- Sending an error to Sentry (no DSN; I only checked that nothing loads without a DSN).
- Commits: still waiting for the GPG signature (pinentry), see stage 1. The changes are in the index; nothing is committed.

## Stage 7: CI/CD

Done:

- `.github/workflows/ci.yml`: names (PR title, branch, every commit through `scripts/check-names.ts`) and pinned actions; lint, format, types and tests of the changed packages and whatever depends on them (`turbo --filter=...[origin/<base>]`, everything on `main`) on Ubuntu, Windows and macOS; component tests in browsers; integration tests on Postgres 18.7 (as a service); e2e in Chromium, Firefox, WebKit and on a phone (Chromium with software WebGL); finally `node scripts/start.ts` on k3d, e2e on the cluster and a second start (the data is kept).
- `.github/workflows/release.yml`: release-please (`release-please-config.json`, `.release-please-manifest.json`) with a separate version, a `part@version` tag and a changelog for each part; images (`ghcr.io/<owner>/bookme/*`, with SBOM and provenance) only for the parts released in this run (`scripts/release-targets.ts`, test).
- `.github/workflows/security.yml`: CodeQL (`security-extended`, JS/TS and workflows), dependency review in PRs, `pnpm audit --audit-level high`, gitleaks over the whole history (`.gitleaks.toml` allows only `infra/k8s/local/` and `docs/`), Trivy on all images (HIGH and CRITICAL with a fix available). Weekly and on every PR.
- `.github/workflows/review.yml`: Claude Code Action reads the PR according to `CLAUDE.md`. It is skipped without the `ANTHROPIC_API_KEY` secret, for drafts and for PRs from forks. Permissions: `contents: read`, `pull-requests: write`; tools: reading, `gh pr view/diff/comment` and inline comments. The prompt says plainly that the PR content is untrusted and that approving, pushing or merging is not allowed. A limit of 15 minutes and 25 turns.
- `.github/dependabot.yml`: npm, GitHub Actions and Docker weekly, in groups, `cooldown` of 4 days; the commits `build(deps): …` and `ci(deps): …` pass `check-names`.
- `.github/actions/setup`: shared Node from `.node-version`, pnpm from `packageManager` and `pnpm install --frozen-lockfile`.
- `scripts/pin-actions.ts` (with a test): `--check` in CI rejects an action used by tag; without the flag it replaces tags with full SHAs through `git ls-remote` and keeps the tag in a comment.
- All values from GitHub go to scripts through `env`, not through `${{ }}` in `run` (protection against injection from a PR title or a branch name). `persist-credentials: false` on checkout.

Commands that passed:

- `docker run rhysd/actionlint:1.7.12` (with shellcheck): no errors.
- `pnpm check` (including the `pin-actions` and `release-targets` tests).
- gitleaks 8.28.0 on the working tree: findings only in files ignored by git (`.next`, `.nuxt`, `.tools`), none in repo files.

Decisions:

- The actions are still written with tags (`actions/checkout@v5` etc.), and CI will reject them until they are pinned. The plan lets me download from the internet only npm packages, Docker images, k3d, kubectl and browsers, so I did not query GitHub for the SHAs, and I do not want to guess them. **Before the first push, run `node scripts/pin-actions.ts`** (one command; it fetches the SHAs itself through `git ls-remote`). If a tag does not exist (e.g. a newer major version), the script says which one.
- The tool images in the workflows (gitleaks 8.28.0, Trivy 0.67.2) are pinned by tag; the digest will be added by Dependabot or manually on the first run.
- Release-please does not bump dependent parts (no `node-workspace` plugin), because each part has its own deployment; modules get a new `/mfe/<name>/v1/<version>/` file only with a new version.

Not checked (needs GitHub):

- No workflow has been run; actionlint only checks syntax, expressions and shell scripts.
- I wrote the inputs of `anthropics/claude-code-action@v1` (`prompt`, `claude_args`), `googleapis/release-please-action@v4` (`paths_released`) and the Dependabot keys (`cooldown`, `directories`) from memory of the documentation, without access to it.
- Jobs on Windows and macOS (there `pnpm test:scripts` and the build), the duration of the cluster job, runner disk limits when building 10 images.
- A preview of the release-please changelogs and tags.

## Stage 8: security audit

Done: `docs/security-audit.md` (no code changes): architecture, entry points, the path of personal data, STRIDE for booking, sign-in, the panel and widget loading, a table of P0–P4 controls with evidence (file:line), consciously accepted risks, a cryptography inventory and a deployment plan.

The most important gaps found in the audit:

- The booking page server (SSR) calls the API from its own pod's address, so all visitors share one rate limit (120/min in production, i.e. about 40 page views per minute).
- The limit is counted per IPv6 address, and one /64 has 2^64 addresses.
- A Postgres error with `detail` can reach the log and Sentry together with customer data.
- No NetworkPolicy, backups, TLS options, ACME or Sentry on the booking page server.

Not checked: the OIDC provider configuration in production (MFA, e-mail verification), because there is no provider yet.

## Stage 9: safeguards P0–P4

Done, each priority with tests and a report in `docs/security-audit.md` (sections "P0 report" to "P4 report"):

- **P0:** the booking page server passes the visitor's address and `x-request-id` to the API; IPv6 counted per /64; tests that `Host` and `X-Forwarded-Host` do not change `redirect_uri`.
- **P1:** logs and Sentry without personal data from Postgres errors; NetworkPolicy (default-deny) in `base`, `local` and `production`; encrypted backups with `pnpm db:backup`, with restore checked on Docker and on the cluster; Sentry on the booking page server.
- **P2:** `TLSOption` for Traefik (TLS 1.2+, X25519MLKEM768 with a fallback) checked with `openssl` on the local Traefik; cert-manager with Let's Encrypt and an expiry `CronJob`; algorithms in the configuration (`SESSION_HASH_ALGORITHM`, `OIDC_ID_TOKEN_ALG`, `BOOKME_SRI_ALGORITHM`).
- **P3:** the review agent reads its instructions from the base branch; a workflow test.
- **P4:** the correlation ID is assigned already on the booking page server; the rest is documented.

Commands that passed: `pnpm check` (20 tasks), API tests 50 (9 unit, 41 integration), loader 5 in the browser, `node --test` in `scripts` and `apps/web`, actionlint, `kubectl kustomize` for `local` and `production`, deployment to k3d (ports 28080/28081, because 8080 is taken by another program on this computer), e2e on the cluster.

Decisions:

- Circuit breaker not added: the API has one dependency (Postgres), with timeouts.
- Changing `SESSION_HASH_ALGORITHM` deliberately invalidates sessions; the default values do not change behaviour.

Not checked: cert-manager and Let's Encrypt (needs a public domain), network policies on EKS, Sentry with a real DSN, a run of the review agent on GitHub.

## Stage 10: `docs/aws.md`

Done: architecture, a replacement table, stages 0–3, unit prices and cost estimates for stages 1 (about 70 USD/month) and 2 (about 414 USD/month), answers to the four open questions, Cognito with MFA and passkeys, TLS on the ALB (PQ), data at rest and KMS, network, GitHub OIDC, monitoring, manual steps.

Where the data comes from (16.12.2026): prices from the public AWS Price List API files for `eu-central-1` (the publication date of each file is in the sources table), facts from the AWS documentation read through the web page tool (a link next to each). The EC2 file (434 MB) was downloaded to a temporary directory, filtered and deleted.

Decisions:

- Cost estimate from the Price List API instead of the AWS Pricing Calculator: the calculator is a browser application, and saving an estimate creates a public link (a publication). The document has a list of line items to copy over.
- The plan's prices from 15.12 checked again; they match (EKS 0.10/0.60 USD/h, Auto Mode 12% with t4g.large, CloudFront Free/Pro).
- Terraform in `infra/aws` and the `infra/k8s/aws` overlay are described, not written: Terraform is not on the list of tools I may download, so it could not be checked.

Not checked: see the section "What I did not check" in `docs/aws.md` (among others the free allowance for RDS backups, the IP rule in the CloudFront Free plan, PKCE with a secret in Cognito, arm64 images).

## Stage 11: documentation and verification

Done: `README.md` (running, commands, building, the widget on your own site, tests, rules), `CLAUDE.md` with the repo rules and guidance for PR review, `decisions/0001`–`0008` (custom elements and the loader, events, Lit, the lock in the database, OIDC through the API, the limit in Postgres, the scene in plain three.js, one command on k3d).

Commands from the "Verification" section (16.12.2026, Windows 11, Node 24.21 with `pnpm_config_engine_strict=false`, because there is no Node 26 here; the images use Node 26.15):

| Command                                      | Result                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm check`                                 | 20 tasks, no errors                                                                            |
| `pnpm test:browser`                          | 7 packages, 25 tests                                                                           |
| `TEST_DATABASE_URL=… pnpm test:integration`  | 41 API tests on Postgres 18 (+ 9 unit tests in `pnpm check`)                                   |
| `pnpm build && pnpm test:e2e`                | 72 passed, 8 skipped (3D tests only in Chromium), 4 projects: Chromium, Firefox, WebKit, phone |
| `pnpm start && E2E_BASE_URL=… pnpm test:e2e` | 72 passed, 8 skipped, on the k3d cluster                                                       |

Ports: 8080 is taken by another program here, so locally `BOOKME_PORT=38080`, and the cluster on 28080/28081. Axe in light and dark mode (booking page, panel, sign-in screen) is part of e2e. Screenshots at 390, 768 and 1280 px in both modes reviewed: the layout matches the plan. The reviews appear after scrolling (lazy loading). The panel picks the language from the browser.

Fresh copy: the files from the git index exported to an empty directory (`git checkout-index -a`), and in it `pnpm install --frozen-lockfile`, `pnpm check` (20 tasks) and `pnpm build` (8 tasks) pass. `git clone` was not possible, because the repo has no commit yet (see below). I did not repeat `pnpm start` in this copy, because it would take over the same `bookme` cluster. I checked the first run from scratch and the data being kept on the second run in stage 5.

**Commits:** the repo has no commit yet. The first `git commit` is waiting for the GPG key passphrase in the pinentry window (`commit.gpgsign=true`), which I cannot enter, and I do not bypass signing. All files are added to the index (`git add -A`). Once the passphrase is entered, the commit `build(repo): fundament monorepo, kontrakty i tłumaczenia` (monorepo foundation, contracts and translations) will be created. The rest will have to be committed as separate commits (e.g. `feat(web): …`, `docs(docs): …`) or as one `build(repo): …`.

What I did not check (summary):

- GitHub Actions (no workflow was run), pinning the actions to SHAs (`node scripts/pin-actions.ts` before pushing), the review agent, release-please, Dependabot.
- Linux and macOS (only Windows 11); Node 26 locally (only in the images).
- 3D on a real phone and on a real GPU; the 3D tests run in Chromium with software WebGL (SwiftShader), and in Firefox and WebKit there is only the fallback image.
- WebKit only in Playwright on Windows, not in Safari.
- Sentry with a real DSN, cert-manager with Let's Encrypt, anything on AWS.

## After stage 11: staff, calendar, Graviton, quality audit and performance

Done (16.12.2026):

- **Salon staff** ([0021](../decisions/0021-salon-team.md)):
  - migration `002_staff`;
  - invitations through a verified e-mail, the roles owner and staff member;
  - a "Zespół" (Team) section in the panel;
  - the `ola` account in `dev-idp`;
  - a new field `business.role` in `/api/auth/me` (a contract extension).
- **The calendar starts on the first day with a free slot** if today is full ([0022](../decisions/0022-calendar-starts-at-first-free-day.md)).
- **arm64 images (Graviton)** ([0023](../decisions/0023-arm64-images-for-graviton.md)):
  - cross-built and checked under QEMU;
  - the `release` workflow builds amd64 and arm64;
  - images without native modules, because `next.config.ts` has `images.unoptimized` ([0027](../decisions/0027-next-images-without-optimisation.md)).
- **Quality audit** in `docs/quality-audit.md`. Found and fixed:
  - scrolling to the card in Safari on iPhone;
  - a `static-server.ts` crash on bad URL encoding;
  - unused `msw` in `widget-kit` and `@sentry/nuxt` in the panel;
  - the formatting of three files;
  - missing unit tests for `events.ts`.
- **Performance** in `docs/performance.md`:
  - size budgets with `pnpm budgets` ([0024](../decisions/0024-size-budgets-and-performance-tests.md));
  - `e2e/tests/perf.spec.ts`;
  - a scene draw budget from `renderer.info` ([0026](../decisions/0026-scene-draw-budget.md)).
- **CI:**
  - component tests in three engines ([0025](../decisions/0025-component-tests-in-three-browsers.md));
  - a new e2e project, `iphone` ([0028](../decisions/0028-e2e-on-iphone.md));
  - e2e does not wait for `check` ([0029](../decisions/0029-e2e-without-waiting-for-check.md));
  - a "Size budgets" step.
- **`decisions/`:** entries 0009–0029 move all the decisions from this log there. `decisions/README.md` has the template and an index. `CLAUDE.md` says to record every new decision there.

Commands (Windows 11, Node 24.21):

| Command                                                                                                  | Result                                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                                                             | 20 tasks                                                                                                    |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser`                                         | 81 tests (27 × 3 engines)                                                                                   |
| `TEST_DATABASE_URL=… pnpm test:integration`                                                              | 52, 61 together with the API unit tests                                                                     |
| `pnpm build && pnpm test:e2e`                                                                            | 5 projects: 104 passed, 31 skipped on purpose, 0 failures                                                   |
| `pnpm budgets`                                                                                           | everything within budget (three.js with the scene 147.7 of 154 KiB)                                         |
| `actionlint` 1.7.12                                                                                      | no remarks                                                                                                  |
| `pnpm start` on the existing cluster (28080)                                                             | migration `002_staff` on data from the previous version, 130 bookings kept, the seed refreshed 18 demo ones |
| `E2E_BASE_URL=http://localhost:28080 pnpm test:e2e --project=chromium --project=mobile --project=iphone` | 66 passed, 15 skipped on purpose                                                                            |

What I did not check:

- GitHub Actions (still no workflow has been run), including the new `iphone` project and the arm64 images in `release`.
- arm64 images on a real Graviton (only QEMU).
- Vitest test coverage (no `@vitest/coverage-v8` in the catalogue); the `node --test` coverage is in `docs/quality-audit.md`.
- 3D on a real GPU and phone, Safari on iOS.

## Quality audit recommendations: coverage, panel, scene split

Done (16.12.2026):

- **Test coverage** ([0030](../decisions/0030-test-coverage-with-thresholds.md)):
  - a new package, `@vitest/coverage-v8` 5.1.2, in the catalogue, with the repo owner's consent; the catalogue now has 52 entries instead of the 51 in the plan;
  - `pnpm coverage` with thresholds for 13 parts;
  - a "Test coverage" job in CI.
- **New tests after the first measurement:**
  - the API client (11): `contracts` from 49.5% to 92% of lines;
  - `.ics` and the file download: `booking-form` from 83% to 100% of lines;
  - `<bookme-chip>` and `<bookme-field>`: `ui` from 85% to 95% of lines.
- **Panel** ([0031](../decisions/0031-panel-logic-outside-components.md)):
  - the logic in `app/lib/agenda.ts`, with tests;
  - `e2e/tests/panel-states.spec.ts`: 4 states with a mock API in all 5 projects.
- **Split of `scene/salon.ts`** into `salon.ts` and `furniture.ts`. The scene images before and after are identical byte for byte.
- **Node 26.15.0 on Linux** (a container, a clean copy): `pnpm check` 20/20 and API 52/52.

Commands:

| Command                                                          | Result                                        |
| ---------------------------------------------------------------- | --------------------------------------------- |
| `pnpm check`                                                     | 20/20                                         |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser` | 99/99                                         |
| `TEST_DATABASE_URL=… pnpm coverage`                              | 13/13 parts above the threshold               |
| `pnpm build && pnpm test:e2e`                                    | 124 passed, 31 skipped on purpose, 0 failures |
| `actionlint`                                                     | no remarks                                    |

Not checked: the "Test coverage" job on GitHub; the cluster was not redeployed after these changes (the changes concern tests, the panel and the split of the scene file, and were checked with e2e on the built applications).

## "Atelier"-style panel and a new README

Done (16.12.2026), at the repo owner's request ("an admin panel in the ElevenLabs style" and "a nice README like in 3dmini-store", with the README in English):

- **Panel** ([0033](../decisions/0033-atelier-style-panel.md)):
  - a side menu with the sections Pulpit (Dashboard), Agenda, Zespół (Team), Usługi (Services) and Opinie (Reviews) (in `location.hash`); on a phone, a bar at the top;
  - dashboard: visits today, in 7 days, revenue, cancelled, "Do zrobienia" (To do), upcoming visits, the week's occupancy, services, rating, opening hours, team;
  - a theme switch (system, light, dark) remembered in the browser;
  - new files: `DashboardView.vue`, `ServicesView.vue`, `ReviewsView.vue`, `NavIcon.vue`, `composables/mode.ts`; `summarizeWeek` and `reviewsSince` in `app/lib/agenda.ts`, with tests;
  - new texts in `packages/i18n` in Polish and English.
- **e2e:** `signIn` waits for Pulpit (Dashboard); the agenda and the team through the menu (`openSection`) or `#agenda` and `#team`; a new dashboard test (numbers, "Wszystkie →" (All →), focus, theme after a reload); axe on every panel section in both modes; a test that a staff member cannot open the team even by typing `#team`.
- **README** in English in the 3dmini-store layout: the logo `docs/assets/logo.svg`, screenshots in `docs/assets/`, features, quick start, an architecture diagram, a graph of microfrontends and events, booking and sign-in sequences, the data model. Five mermaid diagrams render successfully in `minlag/mermaid-cli` 11.4.2.

Commands:

| Command                                                                         | Result                          |
| ------------------------------------------------------------------------------- | ------------------------------- |
| `pnpm --filter @bookme/panel typecheck`, `test`                                 | no errors, 9/9                  |
| `pnpm --filter @bookme/i18n test`                                               | 5/5                             |
| e2e of the panel, a11y and panel states (`--project=chromium --project=mobile`) | 33 passed, 1 skipped on purpose |

Panel screenshots reviewed at 390, 768 and 1280 px in both modes. Fixed: the visit status in the agenda keeps its column even without the "Odwołaj" (Cancel) button.

The same set in Firefox, WebKit and on iPhone: 48 passed, 3 skipped on purpose.

Not checked: the cluster does not have the new panel yet (to be deployed with `start`). The booking page screenshots for the README were taken on the cluster on a day with free slots, because the e2e tests had taken most of the slots in the current week.

## First push to GitHub (SHA-256)

Done (16.12.2026), at the repo owner's request (push to `junidevs/bookMe`, the history in one commit in English):

- **Repository format** ([0034](../decisions/0034-sha-256-repository.md)): the repo on GitHub uses SHA-256, so the local one does too. `actions/checkout` bumped to v7, which supports SHA-256; with an older version every job failed when fetching the code.
- **Actions pinned to SHAs** (`node scripts/pin-actions.ts`), in line with [0018](../decisions/0018-github-actions-and-release-please.md). `actions/dependency-review-action` has no `v4` tag, so `v4.9.0`.
- **`.gitignore`:** added `.angular/` (the Angular compiler cache was in the index), `.vite/`, `.cache/`, `blob-report/`, `*.log`, keys (`*.pem`, `*.key`, `*.p12`, `*.pfx`), Terraform state, `Thumbs.db`, `.idea/`.
- **CI on the first push.** Four kinds of failures, none of them caused by SHA-256:
  - Jobs without `pnpm install` (names, dependency review, images) stopped in `actions/setup-node` v5, which caches the pnpm store by itself when `packageManager` is set and then cannot find `pnpm`. These steps have `package-manager-cache: false`.
  - The calendar component test "announces every change of service and hour" failed between 13:00 and 15:00 Warsaw time: colouring takes 120 minutes, so only the 15:00 slot was left and the slider had nothing to move to. The mock in the test starts the day at midnight. Reproduced with the clock at 14:51 (3 failures, as in CI) and fixed (27 of 27 in three browsers). The same test failed the coverage job; every coverage floor was met.
  - The Chromium and phone e2e tests: on SwiftShader the scene drew about one frame per second, and damping moved by at most 64 ms per frame, so motions did not end ([0035](../decisions/0035-software-webgl-without-multisampling.md)).
  - Trivy found HIGH and CRITICAL vulnerabilities with fixes in the pinned base images (Debian in `node:26.15.0-slim`, Alpine in `nginx-unprivileged`). The Dockerfile installs the security updates (`apt-get upgrade`, `apk upgrade`); nginx still runs as user 101.
- **Secrets:** gitleaks v8.28.0 on the SHA-256 history found one false positive, the idempotency key `key-12345678` in `packages/contracts/test/client.test.ts`. The test now uses `retry-01` (a valid key according to the schema, too short for the `generic-api-key` rule), and the scanner stays without exceptions. The `.env` files in `apps/*` are ignored and did not get into the repo.

Commands:

| Command                                                                                              | Result                               |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `node scripts/pin-actions.ts --check`                                                                | all actions pinned                   |
| `pnpm exec oxfmt --check`                                                                            | no remarks                           |
| `gitleaks git /repo --config /repo/.gitleaks.toml --redact` (Docker)                                 | 0 leaks after the fix                |
| `node --test apps/web/src/scene/*.test.ts`                                                           | 7 of 7                               |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm --filter @bookme/calendar test:browser`           | 27 of 27                             |
| `pnpm test:e2e --project=chromium --project=mobile`                                                  | 58 passed, 6 skipped (other engines) |
| `docker buildx bake`, then Trivy 0.67.2 `--severity HIGH,CRITICAL --ignore-unfixed` on all 10 images | 0                                    |

The repo setting "Allow GitHub Actions to create and approve pull requests" (Settings → Actions → General) is on; without it, release-please cannot open its release pull request.
