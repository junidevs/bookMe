<p align="center">
  <img src="docs/assets/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">bookMe</h1>

<p align="center">
  <strong>Salon appointment booking built from microfrontends, with a 3D salon on the home page.</strong>
</p>

<p align="center">
  A booking page, an owner panel, an API and widgets that work on anyone's website after adding one
  script. Seven frameworks in one TypeScript monorepo, double bookings blocked by the database, and one
  command that starts the whole system in a local Kubernetes cluster with no accounts or keys.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-26-5fa04e?logo=nodedotjs&logoColor=white" alt="Node.js 26">
  <img src="https://img.shields.io/badge/TypeScript-6_strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript 6 strict">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/Nuxt-4-00dc82?logo=nuxt&logoColor=white" alt="Nuxt 4">
  <img src="https://img.shields.io/badge/NestJS-12-e0234e?logo=nestjs&logoColor=white" alt="NestJS 12">
  <img src="https://img.shields.io/badge/three.js-0.187-000000?logo=threedotjs&logoColor=white" alt="three.js 0.187">
  <img src="https://img.shields.io/badge/PostgreSQL-18-4169e1?logo=postgresql&logoColor=white" alt="PostgreSQL 18">
  <img src="https://img.shields.io/badge/k3s-1.37-ffc61c?logo=k3s&logoColor=black" alt="k3s 1.37">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#what-is-inside">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#microfrontends-and-events">Microfrontends</a> ·
  <a href="#data-flow">Data flow</a> ·
  <a href="#tests">Tests</a> ·
  <a href="#documentation">Documentation</a>
</p>

## Screenshots

![Booking page: the 3D salon with the booking card](docs/assets/booking-light.png)

![Owner panel: the dashboard in dark mode](docs/assets/panel-dark.png)

<details>
<summary>More screenshots</summary>

![Booking page in dark mode](docs/assets/booking-dark.png)
![Owner panel in light mode](docs/assets/panel-light.png)
![The same widgets on someone else's page, in that page's colours and font](docs/assets/embed-light.png)

<p align="center"><img src="docs/assets/booking-phone.png" alt="Booking page on a phone" width="300"></p>

</details>

The screenshots show demo content in Polish, the demo salon's default language; every screen also works
in English. Studio Fala, its services and its reviews are made up. The 3D salon is built entirely from
code, with no models, textures or photos.

## What is inside

- **A 3D salon that follows the customer.** Choosing a service moves the camera to its station, and
  the chosen hour moves the light from morning to golden afternoon. The scene draws frames only while
  something moves. Without WebGL, with `prefers-reduced-motion` or in data-saver mode a still image
  stays, and three.js is never downloaded.
- **Microfrontends in four frameworks.** The calendar is Solid, the booking form Angular, the reviews
  Svelte and the design system Lit. Each one is a custom element with shadow DOM, its own version and
  its own image, and they talk only through `bookme:*` events.
- **Widgets on any website.** One loader script fetches a module when it comes near the screen and
  runs it only if its SHA-384 checksum matches. The host page sets the accent and corner radius with
  `--bookme-accent` and `--bookme-radius`.
- **No double bookings.** An `exclude using gist` constraint in PostgreSQL enforces it, not application
  code. A retried booking with the same `Idempotency-Key` returns the same visit.
- **Owner panel.** A dashboard with the week's numbers, an agenda with cancellations, a team with
  invitations, services and reviews. Sign-in uses OpenID Connect with PKCE; the browser only gets an
  `HttpOnly` cookie, and every query is filtered by the signed-in person's salon.
- **Security from the first line.** Every endpoint is closed by default, the same Zod schemas check
  data in the API and in the browser, and the rate limit is counted in PostgreSQL across all API
  instances. Every safeguard has a test that tries to bypass it.
- **Two languages, two themes, every screen.** Polish and English, light and dark, phone and desktop.
  axe checks every page in both themes.

## Quick start

You need Node 26.15+, pnpm 11.28+ and Docker running. Works on Linux, macOS and Windows.

```bash
pnpm install
pnpm start
```

| What                         | Address                                                   |
| ---------------------------- | --------------------------------------------------------- |
| Booking page                 | http://localhost:8080                                     |
| Owner panel                  | http://localhost:8080/panel/ (login `anna`, any password) |
| Someone else's page, widgets | http://localhost:8081                                     |
| API check                    | http://localhost:8080/api/v1/businesses/fala              |

`pnpm start` downloads k3d and kubectl into `.tools/` and checks their SHA-256 checksums. It then builds
the images, starts a cluster with PostgreSQL, runs the migrations, loads the demo data and waits until
everything answers. The first run takes a few minutes; later runs deploy only the changes and keep the
bookings.

| Command                                  | What it does                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm start`                             | the whole system with data; running it again deploys changes and keeps data   |
| `pnpm stop`                              | stops the cluster; data stays                                                 |
| `pnpm reset`                             | deletes the cluster with its data and starts everything from scratch          |
| `pnpm dev`                               | live-reload development: PostgreSQL in Docker, `.env` files, migrations, seed |
| `pnpm scene:images`                      | refreshes the scene's fallback images in `apps/web/public/salon/`             |
| `pnpm db:backup backup\|restore\|verify` | encrypted database backup and a restore check (`BACKUP_KEY`)                  |

If port 8080 or 8081 is taken, pick others: `BOOKME_PORT=28080 BOOKME_EMBED_PORT=28081 pnpm start`. The
same variables work with `pnpm stop`, `pnpm reset` and `pnpm dev`.

The `ola` account (also any password) is there to try the team feature: invite
`ola@studiofala.example` in the panel as `anna`, and after signing in Ola sees the agenda as staff. The
`dev-idp` sign-in server refuses to start outside localhost, so **do not expose this setup to the
internet**.

## Architecture

```mermaid
flowchart LR
  Client(["Salon customer"]) --> Ingress
  Owner(["Owner"]) --> Ingress
  Foreign(["Someone else's page<br/>:8081"]) -- "loader.js, modules" --> Ingress
  Foreign -- "public API, no cookies" --> Ingress

  subgraph K8s["Kubernetes (k3d locally)"]
    Ingress{{"Ingress<br/>Traefik :8080"}}
    Ingress -- "/" --> Web["apps/web<br/>Next + React + three.js"]
    Ingress -- "/panel" --> Panel["apps/panel<br/>Nuxt + Vue, nginx"]
    Ingress -- "/mfe/*" --> MFE["modules on nginx<br/>loader, ui, calendar,<br/>booking-form, reviews"]
    Ingress -- "/api" --> API["apps/api<br/>NestJS + Fastify"]
    Web -- "salon data at render time" --> API
    API --> DB[("PostgreSQL 18<br/>bookings, sessions,<br/>rate limits, audit log")]
    API -- "OpenID Connect" --> IdP["apps/dev-idp<br/>oidc-provider"]
  end
```

Every part has its own image and its own deployment. One `infra/docker/Dockerfile` with
`docker buildx bake` builds all images (amd64 and arm64) on a shared dependency layer. The manifests use
Kustomize, and pods run as non-root with a read-only filesystem under the `restricted` profile. The road
to AWS is described in [`docs/aws.md`](docs/aws.md).

| Path                   | Technology                     | Role                                                                     |
| ---------------------- | ------------------------------ | ------------------------------------------------------------------------ |
| `apps/web`             | Next, React, three.js          | booking page and 3D scene (`src/scene/`)                                 |
| `apps/panel`           | Nuxt, Vue                      | owner panel                                                              |
| `apps/api`             | NestJS on Fastify, postgres.js | bookings, sessions, sign-in, panel                                       |
| `apps/dev-idp`         | `oidc-provider`                | fake sign-in server, localhost only                                      |
| `modules/calendar`     | Solid                          | `<bookme-calendar>`: service, day, hour                                  |
| `modules/booking-form` | Angular                        | `<bookme-booking-form>`: customer details and confirmation               |
| `modules/reviews`      | Svelte                         | `<bookme-reviews>`: reviews                                              |
| `modules/loader`       | TypeScript                     | loads modules on any page and checks their checksums                     |
| `packages/ui`          | Lit                            | design system as Web Components, loaded once per page                    |
| `packages/contracts`   | Zod, MSW                       | API schemas, events, API client; a fake API under `/mocks`               |
| `packages/widget-kit`  | TypeScript, Vite               | `mount` → custom element; shared build config and manifest               |
| `packages/i18n`        | TypeScript                     | Polish and English texts; a missing key is a type error                  |
| `e2e`                  | Playwright, axe                | whole-system tests in Chromium, Firefox, WebKit and on phones            |
| `infra`                | Docker, Kustomize              | images and the `module`, `apps`, `base`, `local`, `production` manifests |

## Microfrontends and events

### What connects to what

Solid lines happen in the browser, dashed lines at build time. Modules never import each other or the
apps: shared code (`contracts`, `i18n`, `widget-kit`) is bundled into each module when it is built, and
in the browser they talk only through events on `document`.

```mermaid
flowchart TB
  subgraph Pages["Pages"]
    Web["Booking page<br/>apps/web (React)"]
    Foreign["Someone else's page<br/>examples/embed (plain HTML)"]
    Panel["Owner panel<br/>apps/panel (Vue)"]
  end

  Loader["loader<br/>/mfe/loader/v1/loader.js"]
  UI["ui (Lit)<br/>once per page"]
  Cal["bookme-calendar<br/>Solid"]
  Form["bookme-booking-form<br/>Angular"]
  Rev["bookme-reviews<br/>Svelte"]
  Bus(("document<br/>bookme:* events"))
  API["API /api/v1"]

  Web --> Loader
  Foreign --> Loader
  Loader -- "manifest.json + SHA-384" --> UI
  Loader -- "when the element nears the screen" --> Cal
  Loader --> Form
  Loader --> Rev
  Panel -. "imported at build time" .-> UI

  Cal <--> Bus
  Form <--> Bus
  Web <--> Bus

  Cal -- "services, slots" --> API
  Form -- "new booking" --> API
  Rev -- "reviews" --> API
  Panel -- "agenda, team, cookie" --> API

  Kit["widget-kit, contracts, i18n"] -. "bundled into every module" .-> Cal
  Kit -.-> Form
  Kit -.-> Rev
```

### Events

| Event                     | Sent by                                    | Heard by                                                                                         |
| ------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `bookme:choice-changed`   | calendar, on every change of choice        | 3D scene: camera, chair and light                                                                |
| `bookme:choice-requested` | page: a pin on the model, a free slot      | calendar: sets the service and slot                                                              |
| `bookme:slot-selected`    | calendar, after "Next"                     | booking form, the page's booking card                                                            |
| `bookme:slot-cleared`     | booking form ("Change time"), page         | booking form, booking card                                                                       |
| `bookme:booking-created`  | booking form, after the visit is saved     | calendar, booking card, free-slot list, scene (celebration)                                      |
| `bookme:module-error`     | loader and widget-kit, when a module fails | any page that wants to know (e.g. for Sentry); the widget itself shows a message and "Try again" |

A module loaded later receives the last event it missed. Event types and schemas live in
[`packages/contracts/src/events.ts`](packages/contracts/src/events.ts). Events, API schemas and widget
attributes are public: they may be extended, never removed or changed.

### A widget on your own page

```html
<script
  type="module"
  src="http://localhost:8080/mfe/loader/v1/loader.js"
  data-api="http://localhost:8080"
></script>
<bookme-calendar business="fala" lang="en"></bookme-calendar>
<bookme-booking-form business="fala" lang="en"></bookme-booking-form>
<style>
  :root {
    --bookme-accent: #6b2fd6;
    --bookme-radius: 6px;
  }
</style>
```

The full example is in [`examples/embed`](examples/embed).

## Data flow

### A booking, from opening the page to saving it

```mermaid
sequenceDiagram
  autonumber
  actor C as Customer
  participant W as Page (Next)
  participant L as Loader
  participant K as Calendar (Solid)
  participant S as 3D scene
  participant F as Form (Angular)
  participant A as API (NestJS)
  participant D as PostgreSQL

  C->>W: opens localhost:8080
  W->>A: GET /businesses/fala, /reviews (server render)
  W-->>C: HTML with the card and a still image of the salon
  W->>L: loader.js
  L->>L: manifest.json, checks SHA-384
  L->>K: starts the module
  K->>A: GET /slots?serviceId&date
  A->>D: opening hours minus taken slots
  K-->>S: bookme:choice-changed
  Note over W,S: three.js downloads after the page has loaded
  C->>K: service, day, hour, "Next"
  K-->>F: bookme:slot-selected
  C->>F: name, e-mail, "Book"
  F->>A: POST /bookings + Idempotency-Key
  A->>D: insert (exclude using gist blocks overlaps)
  alt the slot is free
    A-->>F: 201 and the visit
    F-->>K: bookme:booking-created
    F-->>S: bookme:booking-created (chairs spin)
  else someone was faster
    A-->>F: 409 slot_taken
    F-->>C: "Someone has just taken this slot. Pick another one."
  end
```

### Signing in to the panel

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant P as Panel (Nuxt)
  participant A as API
  participant I as OIDC provider (dev-idp)
  participant D as PostgreSQL

  O->>P: /panel/, "Sign in"
  P->>A: GET /api/auth/login
  A->>D: stores state, nonce, PKCE verifier (auth_flows)
  A-->>O: redirect to the provider
  O->>I: login and password (locally anna, any password)
  I-->>A: GET /api/auth/callback?code&state
  A->>I: code exchange with PKCE, nonce check
  A->>D: account by sub, new session (SHA-256 hash), audit log
  A-->>O: HttpOnly, SameSite=Lax cookie (__Host- prefix over HTTPS)
  P->>A: GET /api/auth/me, /api/v1/panel/bookings
  A->>D: every query carries the signed-in person's business_id
```

Nobody stores OAuth tokens. A salon is linked to an account at the first sign-in with a verified
e-mail address; after that the `sub` identifier counts.

### Data in the database

```mermaid
erDiagram
  businesses ||--o{ opening_hours : "opens"
  businesses ||--o{ services : "offers"
  businesses ||--o{ bookings : "takes"
  services ||--o{ bookings : "is booked as"
  businesses ||--o{ reviews : "receives"
  users ||--o{ businesses : "owns"
  users ||--o{ sessions : "signs in"
  businesses ||--o{ business_staff : "employs"
  users ||--o{ business_staff : "works at"
  businesses ||--o{ staff_invitations : "invites"
```

Three tables stand apart: `auth_flows` (sign-ins in progress), `rate_limits` (the rate-limit counter
shared by every API instance) and `audit_log` (sign-ins, cancellations and team changes, without
personal data). Times in the database and the API are UTC; screens show the salon's time zone.

## Tests

```bash
pnpm check                      # oxlint, oxfmt, types, unit tests
pnpm test:browser               # widgets, loader and design system in a real browser with MSW
BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser   # as in CI, three engines
TEST_DATABASE_URL=postgres://booking:booking@localhost:5432/booking_test pnpm test:integration
pnpm build && pnpm budgets      # gzip sizes: widgets and three.js
pnpm coverage                   # coverage of every part, with floors
pnpm test:e2e                   # Playwright: Chromium, Firefox, WebKit, Pixel 7, iPhone 15
pnpm start && E2E_BASE_URL=http://localhost:8080 pnpm test:e2e
```

Before the first e2e run, download the browsers: `pnpm --filter @bookme/e2e exec playwright install`.
Integration tests need PostgreSQL 18 with a `booking_test` database; `pnpm dev` runs it in the
`bookme-postgres` container.

| Level        | With                                | What it checks                                                               |
| ------------ | ----------------------------------- | ---------------------------------------------------------------------------- |
| Unit         | Vitest, `node --test`               | slot logic, API client, panel dashboard, scripts                             |
| Components   | Vitest in a browser, MSW            | widgets, loader and SRI, design system in three engines                      |
| Integration  | `app.inject()` on a real PostgreSQL | API, double bookings, IDOR, rate limits, sessions, bad input                 |
| Whole system | Playwright, axe                     | booking with and without 3D, panel, embed page, accessibility in both themes |
| Performance  | Playwright, `renderer.info`         | frame time, draw calls, the scene coming back to rest                        |

## Project status

This is a working reference project, not a finished product:

- It has not run in production. An OIDC provider with MFA, Sentry with a real key, Let's Encrypt and
  AWS have not been tried with real accounts.
- GitHub Actions have not run yet. Before the first push run `node scripts/pin-actions.ts`, which pins
  every action to a full SHA.
- The 3D scene was measured with software WebGL, without a real GPU or phone. WebKit ran through
  Playwright, not in real Safari.

What was and was not checked is listed in [`docs/progress.md`](docs/progress.md).

## Working rules

- **Names:** branch `feat/calendar-week-view`, commit and PR `feat(calendar): week view`. The scope is
  required and equals the folder name. `scripts/check-names.ts` enforces it in hooks and in CI.
- **Strict TypeScript everywhere.** Node runs `.ts` files without compiling; only the API is built by
  Vite, because it uses NestJS decorators.
- **Packages only from the catalog** in `pnpm-workspace.yaml`. Fresh releases wait a day
  (`minimumReleaseAge`).
- **Every lasting decision** goes into [`decisions/`](decisions): what, why, why this way and what was
  rejected.

## Documentation

The project documents are written in Polish.

- [`docs/plan.md`](docs/plan.md): the full project brief and requirements.
- [`docs/progress.md`](docs/progress.md): what is done, which commands passed and what was not checked.
- [`docs/security-audit.md`](docs/security-audit.md): security audit, STRIDE and the P0–P4 reports.
- [`docs/quality-audit.md`](docs/quality-audit.md): code, test and CI quality audit.
- [`docs/performance.md`](docs/performance.md): sizes, the 3D scene and frame time.
- [`docs/aws.md`](docs/aws.md): the road to AWS with costs.
- [`decisions/`](decisions): every decision, indexed in [`decisions/README.md`](decisions/README.md).

## Licence

The project has no `LICENSE` file yet, so by default all rights stay with the author. Choose a licence
before publishing. The Hanken Grotesk font comes from `@fontsource-variable/hanken-grotesk` and has its
own SIL Open Font License.
