# Prompt for Cursor: bookMe with a 3D salon

Build **bookMe**: visit booking made of microfrontends, with a 3D salon on the home page. The whole system must come up with one command, `pnpm start`.

The folder may be empty, in which case you create everything from scratch. If it contains an older mini-booking project, do not rewrite it: move it to the new name, compare it with this description and do what is missing. Rewrite the Hono backend in NestJS. Keep the API tests: they must pass with the same expectations.

## Name

- **bookMe** is the name people see. Studio Fala is only a sample salon in the demo data.
- **`bookme`** in lower case is used everywhere in the code, because npm, Docker and Kubernetes do not accept capital letters: packages `@bookme/calendar`, images `bookme/api`, the cluster and namespace `bookme`.
- **Public names** that third-party sites use also carry this prefix: the tag `<bookme-calendar>`, the event `bookme:slot-selected`, the variable `--bookme-accent`.

## Working rules

- **Work on your own until the end.** Do not ask for approval of the plan, the next stage or ordinary decisions. When something is unclear, choose the simplest solution consistent with this description and record it in `docs/progress.md`.
- **Stop only before something that cannot be undone:** deleting real data, a change in production, a paid service, publishing, or a change that will break third-party sites. You may delete this project's local database, cluster and containers without asking.
- **Do not wait for any files from me.** You create the code, the 3D scene, icons, images and demo data yourself. From the internet you download only npm packages, Docker images, k3d, kubectl and browsers for tests.
- **All code is TypeScript in `strict` mode**, including the 3D scene, scripts and configuration. Except for the API, which uses NestJS decorators, Node 26 runs `.ts` files without compilation.
- **Do not guess package APIs.** Versions may be newer than your knowledge, so check the types in `node_modules` and the documentation.
- **Add only packages you cannot do without.** The list is in the "Versions" section.
- **Do nothing externally:** do not create accounts, do not deploy to AWS, do not publish the repo. Commit locally; I push to GitHub myself.
- **State plainly what you could not verify.**

## End result

- **`localhost:8080`** is the booking page: a 3D salon with a booking card. Choosing a service moves the camera to the right station, and choosing a time changes the light.
- **`localhost:8080/panel/`** is the owner panel behind a login: the agenda and cancelling visits.
- **`localhost:8081`** is a third-party site on which the same widgets work after inserting one script.
- **Booking works without 3D.** The scene loads after the form. When the browser cannot handle it, a still image remains.
- **Everything works** in Polish and English, in light and dark mode, on phone and desktop.
- **`docs/aws.md`** describes the path to AWS: architecture, stages, costs and open questions.

## Project structure

This is a monorepo on pnpm workspace and Turborepo. Each microfrontend is in a different framework and has its own version and its own deployment.

| Part | Technology | Role |
| --- | --- | --- |
| `apps/web` | Next, React | booking page and 3D scene |
| `apps/panel` | Nuxt, Vue | owner panel |
| `apps/api` | NestJS, postgres.js | bookings, sessions, login |
| `apps/dev-idp` | `oidc-provider` | fake login server, local only |
| `modules/calendar` | Solid | `<bookme-calendar>`: service, day, time |
| `modules/booking-form` | Angular | `<bookme-booking-form>`: customer details |
| `modules/reviews` | Svelte | `<bookme-reviews>`: reviews |
| `modules/loader` | TypeScript | loads modules on any page |
| `packages/ui` | Lit | design system as Web Components |
| `packages/contracts` | Zod, MSW | API schemas, events, API client; under `/mocks` a fake API for tests |
| `packages/widget-kit` | TypeScript, Vite | turns a `mount` function into a custom element; under `/build` a shared Vite config and the module manifest |
| `packages/i18n` | TypeScript | texts in Polish and English |
| `packages/tsconfig` | TypeScript | shared compiler settings |
| `e2e` | Playwright | tests of the whole system |

### Microfrontends

1. A widget is a custom element with shadow DOM and the attributes `business` and `lang`. The framework is hidden behind a single `mount` function.
2. A module builds to a single file, e.g. `/mfe/calendar/v1/1.2.3/index.js`. The file `/mfe/calendar/v1/manifest.json` gives the current version and the SHA-384 hash.
3. The loader fetches a module when the element approaches the viewport, and runs it only if the hash matches. It loads `packages/ui` once per page.
4. Modules do not import each other or the apps. They talk through events on `document`. A module loaded later receives the last event it missed.
5. A failure of one module does not stop the rest. In its place the page shows a message and a "Spróbuj ponownie" (Try again) button.
6. A third-party site adjusts the look with the variables `--bookme-accent` and `--bookme-radius`.
7. Build module CSS with `cssTarget` chrome123, firefox120 and safari17.5. For older targets the minifier breaks `light-dark()` and widgets lose their colours on third-party sites.

### Events

```ts
interface BookingEventMap {
  /** Every change of service, day or hour in the calendar. The 3D scene follows it. */
  'bookme:choice-changed': { business: string; service: Service; startsAt: string | null };
  /** The page asks the calendar to show a service or a slot, e.g. after a click on a pin. */
  'bookme:choice-requested': { business: string; serviceId: string; startsAt?: string };
  /** The customer confirmed the slot. */
  'bookme:slot-selected': { business: string; service: Service; startsAt: string; timeZone: string };
  /** The confirmed slot no longer stands. */
  'bookme:slot-cleared': { business: string };
  'bookme:booking-created': { business: string; booking: Booking };
  'bookme:module-error': { module: string; version?: string; error: unknown };
}
```

### API

| Address | What it does |
| --- | --- |
| `GET /api/v1/businesses/:slug` | name, time zone, opening hours, services |
| `GET /api/v1/businesses/:slug/slots?serviceId=&date=` | slots for one day with a `free` field |
| `POST /api/v1/businesses/:slug/bookings` | new booking; a taken slot is 409 and `slot_taken` |
| `GET /api/v1/businesses/:slug/reviews` | reviews |
| `GET /api/auth/login`, `/callback`, `/me` and `POST /api/auth/logout` | owner login |
| `GET /api/v1/panel/bookings` and `POST /api/v1/panel/bookings/:id/cancel` | agenda and cancelling a visit |
| `GET /healthz`, `/readyz` | service status for Kubernetes |

The same Zod schemas validate data in the API and in the browser. Widgets use `zod/mini` to stay small, and `jitless` mode, because CSP blocks `eval`. Time in the API is UTC, and on screen it is in the salon's time zone.

Slots follow one after another from opening time, one service length apart, and end before closing time. The API does not return past slots.

### NestJS backend

- **NestJS 12 in ESM, on the Fastify adapter.** Modules: `businesses`, `bookings`, `reviews`, `auth`, `panel`, `health` and `database`.
- **Validation is done by the schemas from `packages/contracts`**, passed explicitly: `@Body({ schema: createBookingSchema })`, and the same for `@Param` and `@Query`.
- **Enable `StandardSchemaValidationPipe` globally.** Without it NestJS ignores the schema and silently lets bad data through. Write a test that sends an empty body and expects 400.
- **Access to the panel** is checked by one guard. One global filter turns errors into `{ "error": "slot_taken" }` and the other codes from the contract.
- **Inject dependencies with explicit `@Inject(...)`.** Then `experimentalDecorators` is enough, without `emitDecoratorMetadata`.
- **Node does not understand decorators, so Vite builds the API** in `ssr` mode. In `pnpm dev`, `vite build --watch` and `node --watch` run together.
- **Tests** run the application through `app.inject()`, without opening a port.
- **Do not add** `class-validator`, `class-transformer`, `@nestjs/config`, `@nestjs/cli` or an ORM. Queries are plain SQL through postgres.js.

### Database and security

- **Double booking is blocked by the database**, not by code: `exclude using gist (business_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed')`, with the `btree_gist` extension.
- **The API handles login** through OpenID Connect with PKCE, `state` and `nonce`. The browser gets only an `HttpOnly` cookie. Nobody stores OAuth tokens, and the database holds a SHA-256 hash of the session.
- **A salon is bound to an account** on the first login with a verified e-mail address. After that the `sub` identifier is what counts.
- **The public API does not return customer data.** The panel sees only its own salon's bookings.
- **The local account** is `anna` with any password. `apps/dev-idp` refuses to start outside localhost.
- **Environment variables** are checked by t3-env with Zod. Errors are collected by Sentry, which is disabled without `SENTRY_DSN`.

### Versions

The list has 51 packages, because the project deliberately uses seven frameworks, and each needs the framework itself, a build plugin and often types. No part installs the whole list, only its own entries.

This set installs together and on 16 December 2026 had no known vulnerabilities. Copy it unchanged into `pnpm-workspace.yaml`. On top of that: Node 26.15.0, pnpm 11.28.5, Postgres 18.7 and k3s 1.37.3.

```yaml
packages:
  - apps/*
  - modules/*
  - packages/*
  - e2e
engineStrict: true
saveExact: true
linkWorkspacePackages: false
trustPolicy: no-downgrade
minimumReleaseAge: 1440
minimumReleaseAgeStrict: true
allowBuilds:
  '@parcel/watcher': true
  esbuild: true
  lmdb: true
  msgpackr-extract: true
  msw: false
  sharp: false
overrides:
  minimatch@>=10.0.0 <11.0.8: 11.0.13
  tar@<8.0.2: 8.1.8
catalog:
  # apps/web: Next and the 3D scene
  next: 16.5.1
  react: 19.3.1
  react-dom: 19.3.1
  three: 0.187.0
  '@fontsource-variable/hanken-grotesk': 5.3.1
  # apps/panel: Nuxt
  nuxt: 4.7.1
  vue: 3.5.47
  # apps/api: NestJS
  '@nestjs/common': 12.6.3
  '@nestjs/core': 12.6.3
  '@nestjs/platform-fastify': 12.6.3
  '@nestjs/throttler': 6.8.0
  reflect-metadata: 0.2.2
  postgres: 4.3.0
  openid-client: 6.9.1
  # apps/dev-idp
  oidc-provider: 9.16.1
  # modules/calendar: Solid
  solid-js: 1.9.21
  vite-plugin-solid: 2.11.17
  # modules/booking-form: Angular (rxjs also for NestJS)
  '@angular/build': 22.3.1
  '@angular/cli': 22.3.1
  '@angular/common': 22.3.3
  '@angular/compiler': 22.3.3
  '@angular/compiler-cli': 22.3.3
  '@angular/core': 22.3.3
  '@angular/platform-browser': 22.3.3
  rxjs: 7.8.2
  # modules/reviews: Svelte
  svelte: 5.61.0
  '@sveltejs/vite-plugin-svelte': 7.3.3
  # packages/ui
  lit: 3.3.3
  # validation of data and environment variables
  zod: 4.6.7
  '@t3-oss/env-core': 0.13.11
  # production errors, one package per environment
  '@sentry/browser': 11.27.0
  '@sentry/nestjs': 11.27.0
  '@sentry/nextjs': 11.27.0
  '@sentry/nuxt': 11.27.0
  # tests
  vitest: 5.1.2
  '@vitest/browser-playwright': 5.1.2
  playwright: 1.66.0
  '@axe-core/playwright': 4.14.1
  msw: 3.0.10
  # build and code quality
  turbo: 2.11.14
  vite: 8.4.3
  typescript: 6.0.3
  svelte-check: 4.8.0
  vue-tsc: 3.4.1
  oxlint: 1.98.0
  oxfmt: 0.83.0
  husky: 9.1.7
  # types
  '@types/node': 26.6.12
  '@types/oidc-provider': 9.16.1
  '@types/react': 19.3.3
  '@types/three': 0.187.0
```

These packages are deliberately left out:

- **`@playwright/test`**: importing from `playwright/test` gives the same.
- **`commitlint`**: commit, PR and branch names are checked by one short script, `scripts/check-names.ts`.
- **`lint-staged`**: oxlint and oxfmt check the whole repo in a few seconds.
- **`@t3-oss/env-nextjs` and `@t3-oss/env-nuxt`**: `@t3-oss/env-core` is enough everywhere.
- **`happy-dom`**: the loader and widget tests run in a real browser.
- **`@types/react-dom`**: the page code does not import `react-dom`.

TypeScript 6 and Solid 1 are deliberately older. Angular 22 accepts only TypeScript `>=6.0 <6.1`, and the stable Vite plugin for Solid supports only Solid 1.

NestJS is at version 12.6.3, because 12.7.0 came out on 15 December and the `minimumReleaseAge` rule requires waiting a day.

## Running with one command

`pnpm start` brings up the whole system in local Kubernetes. On the computer you need only Node 26, pnpm and Docker running. The script is in `scripts/start.ts`.

1. Checks Docker and ports 8080 and 8081. When something is missing, it says in one sentence what to do.
2. Downloads k3d and kubectl in pinned versions to `.tools/` and checks their SHA-256 checksums. It installs nothing globally.
3. Builds the Docker images.
4. Creates a k3d cluster or resumes a stopped one, and loads the images into it.
5. Deploys `infra/k8s/local`: Postgres, the API, the page, the panel, the modules, the fake login and the third-party site from `examples/embed` on port 8081.
6. Runs the migrations and loads the demo data.
7. Waits until everything responds, and prints the addresses and the login.

| Command | What it does |
| --- | --- |
| `pnpm start` | the whole system with data; run again, it deploys changes and keeps the data |
| `pnpm stop` | stops the cluster; the data stays |
| `pnpm reset` | deletes the cluster with its data and builds everything again from scratch |
| `pnpm dev` | working on the code with live reload; it creates the `.env` files itself, starts Postgres in Docker, runs the migrations and the seed |

Each part has its own image and its own deployment. One `infra/docker/Dockerfile` with `docker buildx bake` builds all the images with a shared dependency layer. The manifests are in Kustomize: `infra/k8s/module`, `apps`, `base`, `local` and `production`. Pods run without root, with a read-only disk and the `restricted` profile.

The script works on Linux, macOS and Windows. It uses only built-in Node modules, so that it runs on a fresh clone before `pnpm install`.

**Demo data:**

- the salon Studio Fala, slug `fala`, time zone Europe/Warsaw, Monday to Saturday from 9:00 to 17:00,
- haircut 45 min for 120 zł, colouring 120 min for 320 zł, blow-dry 30 min for 80 zł,
- four reviews rated 5, 4, 5 and 4, including "Kolor dokładnie taki, jak chciałam." (The colour is exactly as I wanted.) from Ola,
- bookings for seven days from today, so that the calendar has taken slots and the panel is not empty.

Running the seed again refreshes only the demo bookings and leaves real ones alone.

## Appearance

The page has three parts: a full-width 3D scene with a white booking card, a bar with the rating and opening hours, and a list of free slots next to a model of the salon.

### Principles

1. **The scene is the only decoration.** Everything around it is calm white and light green surfaces, without extra borders. Only the time slider has a gradient, because it shows the time of day.
2. **Dark green means a choice or the next step.** Only the pins on the model are brick-coloured.
3. **Every piece of information in the scene is also plain text on the page.** Without 3D nothing is lost.
4. **Headings have weight 700, buttons and names 600, everything else 400.**

### Typeface and colours

The typeface is Hanken Grotesk from the package `@fontsource-variable/hanken-grotesk` (OFL licence), including Polish characters. Only our own pages load it. Widgets on a third-party site inherit that site's typeface.

| Token | Light | Dark |
| --- | --- | --- |
| page and card background | `#ffffff` | `#0b1c1a` |
| section background | `#dfe9e6` | `#12302d` |
| service tile | `#e6efed` | `#1a3b37` |
| text | `#0b2422` | `#eaf2f0` |
| accent | `#0e4f4a` | `#8fd1c6` |
| text on accent | `#ffffff` | `#0b2422` |
| secondary text | `#49615e` | `#a3b8b4` |
| field border | `#6e8784` | `#7e9894` |
| pin | `#b04e1f` | `#b04e1f` |
| error | `#b3261e` | `#ffb4ab` |
| success | `#1b6b3a` | `#86d9a5` |

Text in these colours has a contrast of at least 4.5:1 on each of the three backgrounds, and the field border 3:1. In dark mode the page and the card get darker. The scene stays the same, because its light depends on the selected time.

Buttons, slots and pins are pills. Fields have a 14 px corner radius, service tiles 16 px and the card 26 px. `--bookme-radius` overrides the pills and fields.

### Dimensions

| Element | What it looks like |
| --- | --- |
| Page header | 68 px. A logo of seven vertical strokes arranged in a wave, the salon name, and the language switch on the right. |
| Booking card | 448 px wide, 64 px from the left edge, 30 and 32 px padding, shadow `0 24px 60px -12px rgba(5, 32, 30, 0.5)`. |
| Title "Umów wizytę w Studio Fala" (Book a visit at Studio Fala) | 40 px, line height 1.04, letter spacing −0.035em. |
| Service tiles | Three in a row, 8 px apart, 92 px high, icon above the name. |
| Days | Seven columns, 58 px high, day abbreviation above the date. A closed day is struck through. |
| Time | 62 px, weight 600, tabular figures. Next to it "45 minut, 120 zł" (45 minutes, 120 zł). |
| Time slider | 6 px track with the gradient `#bfd6d2`, `#f0c64e`, `#d9732f`, 30 px handle. Below it the first and last free slot. |
| Main button | 60 px high, full card width. |
| Free slots and model | A 468 px list on the left, the model taking the rest of the width, at least 640 px high. |
| Up to 900 px wide | Scene 330 px, the card overlaps it by 28 px and has a 12 px margin. Model 400 px above the list. |

Draw the service icons in SVG: `viewBox="0 0 24 24"`, no fill, 1.7 stroke in the text colour, round line caps.

```ts
export const serviceIcons = {
  haircut:
    'M9 6a3 3 0 1 1-6 0a3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12',
  colouring: 'M3 12h18a9 8.5 0 0 1-18 0zM13 12l4.6-8.6l2.4 1.3L16 12',
  blowDry: 'M9 4h7l5 2v6l-5 2H9a5 5 0 0 1 0-10zM9.5 14l1.3 6.5h3.7L13.2 14M9 9h.01',
} as const;
```

### Screens

| Place | What to build |
| --- | --- |
| Page | Header with the name and the language switch, below it a scene 724 px high, 330 px on a phone. On a 1280 × 900 screen the "Dalej" (Next) button is visible without scrolling. |
| Booking card | Three steps in one place: slot, customer details, confirmation. The calendar and the form remain separate widgets; the page shows the right one. |
| Calendar | Services as tiles with an icon, seven days with arrows to the following weeks, a large time and a slider that stops only on free slots. "Dalej" (Next) confirms the choice. |
| Form | At the top the service, day, time and price. Below: name, e-mail, "Zarezerwuj za 120 zł" (Book for 120 zł) and "Zmień termin" (Change time). |
| Bar below the scene | Average rating and number of reviews, one quote, opening hours. |
| Free slots | The three nearest slots per service, from the API. A click puts the slot into the card. |
| Salon model | Top-down view with a pin above each station. It rotates by dragging and with two buttons, because not everyone can drag. |
| Reviews | Full list from the `bookme-reviews` widget, below the model. Stars in the text colour. |
| Confirmation | "Zarezerwowane. Fotel czeka." (Booked. Your chair is waiting.), the slot and "Dodaj do kalendarza" (Add to calendar) as the main button. |
| Panel | Agenda grouped by day: time, service, customer, status, "Odwołaj" (Cancel). A list instead of a table, with no horizontal scrolling on a phone. No 3D. |
| Local login | A custom screen in Polish with the login `anna` filled in in advance. The server refuses to start outside localhost. |

## 3D scene and motion

The scene is TypeScript and three.js 0.187.0 in `apps/web/src/scene/`. React only mounts and removes it. The whole salon is built from code: do not look for 3D models, textures or photos on the internet.

| Package | Size after gzip | Decision |
| --- | --- | --- |
| three.js together with the scene code | 154 KB | yes |
| React Three Fiber | 54 KB on top of three.js | no, the scene does not need React |
| GSAP | 27 KB | no, motion written in the scene is enough |
| Anime.js | 15 KB | no, for the same reason |

The scene responds to what the customer does:

| What the customer does | What the scene does |
| --- | --- |
| opens the page | the camera moves in once to the first station |
| chooses a service | the camera travels to its station, and the chair spins |
| moves the time | the light changes from morning to golden afternoon and the lamps come on |
| moves the mouse | the slats of the green wall ripple under the cursor |
| clicks the scene | the chair turns |
| points at a service in the list | its chair on the model rises, and the pin shows the name and price |
| books | the chairs turn, and a wave passes through the wall |

### Scene interface

```ts
export interface SceneOptions {
  /** The room behind the booking card, or the small model seen from above. */
  view: 'salon' | 'model';
  /** Right edge of the card in px. The station is centred in what the card leaves free. */
  inset?: () => number;
  /** Where every station is, in px, for pins and the time label above the chair. */
  onFrame?: (stations: readonly { x: number; y: number }[]) => void;
}

export interface SalonScene {
  focus(station: number): void;
  highlight(station: number): void;
  setTime(minutesSinceMidnight: number): void;
  /** From -1 to 1, the model only. */
  turn(amount: number): void;
  pointer(x: number, y: number): void;
  pointerLeft(): void;
  /** One turn of the chair in focus. */
  spin(): void;
  celebrate(): void;
  dispose(): void;
}

export function createSalonScene(canvas: HTMLCanvasElement, options: SceneOptions): SalonScene;
```

### What the salon looks like

The unit is the metre. The wall stands at `z = -2.2`, the stations at `x = 0.5`, `3.7` and `6.9`, and the camera looks from the positive `z` side. All boxes have rounded edges (`RoundedBoxGeometry`).

| Element | How to build it |
| --- | --- |
| Wall | 190 vertical slats 0.075 × 4.2 × 0.2 every 0.115 m (`InstancedMesh`), colour `#1d625e`. Their depth forms a wave: `0.09·sin(1.15x + φ) + 0.05·sin(2.6x − 0.8)`. Under the cursor the slats move out by up to 0.24 m. |
| Floor | Terrazzo from a canvas: background `#e4e7e4` and 1100 irregular chips in `#cdd3d0`, `#b3bfbb`, `#d9b698`, `#f6f7f5`, `#93a9a4`. |
| Chair | Cognac leather `#8f431b` with a slight sheen. Seat 0.64 × 0.17 × 0.6 at a height of 0.54, a reclined backrest 0.6 × 0.66 with three dark stitch lines, a headrest on two rods, armrests, a footrest, a round chrome base. |
| Mirror | Arch 1.08 × 1.72 starting at a height of 0.98, with a glowing frame `#fff3df`. The reflection is faked: a light gradient with three blurred windows that moves with the camera. |
| Shelf below the mirror | Wood `#8a5a38`, 1.36 m, with bottles made with `LatheGeometry` on it. |
| Haircut | Scissors with brass handles on the shelf. |
| Colouring | A trolley with three bowls of dye `#e2487f`, `#2f6fe0`, `#f2b632` and a swatch of twelve hair colours on the wall. |
| Blow-dry | A standing hood dryer with a yellow dome `#f3b93f`. |
| Plants | White pots between the stations, with 22 leaves each arranged in a spiral. |
| Lamps | A sphere of radius 0.15 above each chair and a warm point light `#ffd9a3`. |
| Windows | An invisible facade at `z = 3.1` with arched openings 2.3 m wide every 3.2 m. It only casts shadows, so that window-shaped patches of sunlight fall on the wall and the floor. It sets the mood, so do not leave it out. |

The model is the same salon on a white base 10.6 × 0.3 × 4.1, with a wall 2.5 m high and a transparent background. It rotates by up to 0.95 radians in each direction.

### Camera and light

| Shot | Position | Target | Angle |
| --- | --- | --- | --- |
| page opening | 3.7, 1.9, 9.4 | 3.7, 1.3, −1 | 34° |
| station `x` | x + 1.2, 1.7, 6.1 | x + 0.34, 1.45, −1 | 34° |
| model | 8.2, 10.6, 16.6 | 3.75, 0.55, −0.75 | 20° |

Shift the centre of the frame with `camera.setViewOffset`, so that the chair is in the middle of the space the card does not cover.

| Time | Sun colour | Intensity | Sun position |
| --- | --- | --- | --- |
| 9:00 | `#fff0d6` | 4.6 | −6.4, 6.6, 9 |
| 12:45 | `#fffaf2` | 4.8 | −2.6, 7.8, 9 |
| 16:30 | `#ffac62` | 5.2 | −9.5, 4.6, 9 |

Transition smoothly between these times. The lamps get brighter in the afternoon. The image uses ACES tone mapping with exposure 0.92, soft 2048 px shadows and subtle ambient light from `RoomEnvironment` (0.34).

### Fallback images

`pnpm scene:images` opens the scene in Playwright and saves three stations (1600 × 724) and the model (1000 × 760) to `apps/web/public/salon/`. The script is in TypeScript, and the images are committed to the repo.

### Connection with the widgets

The station follows from the order of the service: haircut, colouring, blow-dry. The fourth and later services use the first station.

The scene and the calendar talk through two events:

- **`bookme:choice-changed`** is sent by the calendar on every change of service, day or time. The scene listens to it.
- **`bookme:choice-requested`** is sent by the page when someone clicks a pin or a slot in the list. The calendar listens to it.

`bookme:slot-selected` means a confirmed slot, that is a click on "Dalej" (Next).

### Requirements

- Booking works before the scene appears. three.js is downloaded after the page has loaded, and until then a ready-made image is shown, a separate one for each service.
- With `prefers-reduced-motion` and in data saver mode the image stays and three.js is not downloaded.
- The image also comes back when the browser has no WebGL or loses it midway. Such an error is sent to Sentry.
- Frames are drawn only when something is moving. Every motion ends in less than 5 seconds.
- The CPU needs at most 8 ms per frame at a fourfold slowdown. If it needs more, reduce the shadow map to 1024 and the resolution to 1.
- The model starts only when it approaches the viewport. Both scenes free their memory after leaving the page.
- Pins are ordinary buttons, and both scenes have a description for screen readers.
- Widgets and the panel have only short CSS transitions, without three.js, because widgets also end up on third-party sites.

## Order of work

Before you start, save this whole description in `docs/plan.md`. Also add a short `CLAUDE.md` that says to start work by reading `docs/plan.md` and `docs/progress.md`.

Do not move on until the stage's condition is met. If something outside the project blocks it, e.g. no network access or no access to GitHub, record it in `docs/progress.md` and carry on.

1. **Foundation.** Repo, pnpm, Turborepo, tsconfigs, oxlint, oxfmt, husky, the name-checking script, contracts and translations. Done when `pnpm check` passes and the hook rejects a badly named commit.
2. **API and data.** Migrations, seed, bookings, login. Done when the tests on a real Postgres pass, bad data gets 400, and of two simultaneous bookings of the same slot only one succeeds.
3. **Design system, loader and widgets.** Done when their browser tests pass and the example in `examples/embed` keeps the accent and corner radius of the third-party site.
4. **Page and panel without 3D**, with a plain green background in place of the scene. Done when on desktop and phone you can book a visit, log in and cancel it.
5. **One command.** Done when on a fresh clone `pnpm start` ends with a working page, panel and third-party site, a second run keeps the bookings, and the e2e tests pass on the cluster.
6. **3D scene, model and fallback images.** Done when they meet the requirements in the "3D scene and motion" section. Look at the screenshots: desktop, phone, dark mode. Fix whatever looks wrong and carry on.
7. **CI/CD.** Done when the workflow files pass `actionlint`. List what cannot be checked without GitHub.
8. **Security audit.** No changes to the code. Done when `docs/security-audit.md` contains everything from the "Audit" section.
9. **Safeguards.** Priorities from P0 to P4, in order. Done when each has tests and a report.
10. **`docs/aws.md`.** Done when every price has a link and a date, and the open questions from the "AWS vision" section have an answer or a reason why there is none.
11. **Documentation and a check on a fresh clone.** README, `CLAUDE.md` with the repo rules and short entries in `decisions/`. Done when all the commands from the "Verification" section pass.

## Quality and CI/CD

- **Names:** branch `feat/calendar-week-view`, commit `feat(calendar): week view`. The scope is required and equals the folder name. `scripts/check-names.ts` enforces this in the hooks and in CI.
- **Tests:** logic in Vitest, components in Vitest in a real browser with MSW, the whole system in Playwright with axe.
- **Pull request:** only the changed packages and what depends on them are checked. Build, types and tests on Linux, Windows and macOS, e2e in Chromium, Firefox and WebKit, then images and the same tests on a k3d cluster.
- **Releases:** release-please keeps a separate version and changelog for each part. Images are built only for what has changed.
- **Dependabot:** weekly, in groups, with a four-day delay for fresh releases.
- **Review:** Claude Code Action reads PRs according to `CLAUDE.md`. Without the `ANTHROPIC_API_KEY` secret this step is skipped.
- **GitHub Actions** are pinned to a full SHA.

## Security

Here you work as an experienced security and backend engineer: you secure a finished application and do not break working features. The audit and the implementation are separate stages at the end, but apply the P0 requirements from the first line of code.

### Context

| Question | Answer |
| --- | --- |
| What the application does | booking visits at salons, owner panel, widgets on third-party sites |
| Stack and hosting | NestJS, Postgres, Next, Nuxt; local Kubernetes today, AWS as the target |
| Users and scale | no traffic yet, target not set |
| Sensitive data | customer name and e-mail, visit time, owner account; no payments or health data |
| AI, agents, MCP | the application does not use them; an agent only reads pull requests in CI |
| Multiple customers (multi-tenant) | yes, each salon sees only its own data |

### Security principles

1. Read the code first. Do not assume that something is missing or that something works.
2. Implement only what fits this application. Mark the rest "not applicable" and give the reason.
3. Use proven libraries and framework features. Do not write your own cryptography or your own login system.
4. Check current versions and APIs in the documentation. Do not guess package names.
5. Make small changes, each with tests. Do not disable tests or safeguards to make something pass.
6. Do not print the values of secrets. If you find one, give only its location and recommend rotation.
7. Ask only before migrating or deleting real data, a change in production, a change that breaks the API, logging out real users and adding a paid service.

### Audit

The audit does not change the code. Save the result in `docs/security-audit.md`:

- a short description of the architecture, the entry points and the flow of sensitive data,
- a STRIDE threat model for booking, login, the panel and widget loading,
- a table: area, status (present, partial, missing, not applicable), evidence (file and line), risk, fix, effort,
- an implementation plan starting from the highest risk.

Then implement the plan straight away, starting with P0.

### P0: critical

- **Server-side authorisation for every object (IDOR/BOLA).** Deny by default: the guard is global, and you mark public endpoints explicitly. Every panel query filters by the salon of the logged-in owner.
- **Passwords and MFA.** The application does not store passwords; the OpenID Connect provider does. In production it must require MFA or a passkey from owners. Describe how to enable it.
- **Sessions.** A new identifier after login, expiry and revocation in the database. The cookie has `HttpOnly`, `Secure`, `SameSite=Lax` and the `__Host-` prefix. Only local HTTP works without `Secure`.
- **Input data.** Schema validation on the server, and SQL with parameters only.
- **Attacks.** Protection against XSS, CSRF, SSRF, command injection, path traversal and mass assignment. The application has no file uploads.
- **Secrets** outside the code and the repo history. Plain-text values may be kept only in `infra/k8s/local`, and they must not work outside localhost.
- **Rate limit** per IP address and per account, stricter for login and booking. The application has no API keys. Exceeding the limit gives 429 with `Retry-After`.

Build the rate limit on `@nestjs/throttler`, with the counter in Postgres:

- Increment the counter with a single `insert … on conflict do update` query. Then all API instances count together.
- Take the client address from `X-Forwarded-For` only when the request came from the ingress. Give the ingress address in `trustProxy`. A hop count does not work here: all clients then get one shared limit.
- Leave the limiter its default name. With a custom name the header is called `Retry-After-name` and browsers do not understand it.

### P1: high

- **Headers** on the page, in the panel and on the module server: CSP with `frame-ancestors`, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- **CORS.** The panel and login do not have it. Public endpoints are open to every site, because widgets use them, but they never accept cookies. This is a deliberate exception to the allowlist.
- **Limits** on body size, pagination and database query time.
- **Idempotency.** `POST /bookings` accepts an `Idempotency-Key` header. A retried booking returns the same visit instead of `slot_taken`.
- **Audit log** of logins and visit cancellations. Logs and Sentry contain no secrets or personal data.
- **CI:** code analysis (SAST), scanning of dependencies, secrets and images, a lockfile, pinned versions and a delay for freshly released packages.
- **Reliability:** timeouts, retries with backoff and jitter for safe requests only, health checks, graceful shutdown. Add a circuit breaker only if the audit justifies it.
- **Backups** encrypted and with tested restore. Check a restore once on the local database, and describe the rest in `docs/aws.md`.
- **Webhooks** (HMAC signature, timestamp, replay protection) do not apply as long as the application has none.

### P2: encryption

- **TLS** 1.3 preferred, 1.2 as the minimum, on the ingress in `infra/k8s/production`.
- **Hybrid key exchange X25519MLKEM768**, if the ingress, load balancer or CDN supports it, with a fallback for older clients.
- **Data at rest:** encryption, KMS and key rotation. Describe this in `docs/aws.md`.
- **Inventory of the cryptography used:** RSA, ECDH, ECDSA, JWT, VPN, backups, session hashes and module checksums.
- **Algorithms and keys in configuration**, so that they can be replaced.
- **Certificates** renewed automatically (ACME), with an alert before they expire.

### P3: AI

The application does not use AI. So these rules apply only to the agent that reads pull requests in CI:

- It treats the content of PRs, comments and files as untrusted.
- It may read code and comment. It does not approve, push or merge changes.
- It gets no secrets on PRs from forks.
- It has a time and cost limit, and its action is pinned to a SHA.

If AI ever makes its way into the application itself, the full list applies:

- The agent acts with the user's permissions and a tool allowlist.
- Payments, deletion and sending data out require human approval.
- The agent does not combine private data, untrusted content and sending data out.
- Model output never goes directly into SQL, a shell or HTML.
- MCP servers have authentication, an allowlist and pinned versions.
- RAG and memory are isolated between users, and tokens and costs have limits.

### P4: scale and monitoring

- **Straight away:** stateless services, indexes, a connection pool and correlation IDs in the logs.
- **Only when traffic justifies it:** cache, queues with a DLQ, metrics, tracing, alerts on anomalies and abuse, WAF, DDoS and bot protection on the CDN.
- **Without data showing they are needed, do not add** sharding, multi-region or a service mesh.

### Tests that try to bypass the safeguards

Write such a test for every safeguard, including:

- The owner of salon A cannot read or cancel a visit of salon B.
- An exceeded limit returns 429, also when requests go to two API instances or the client adds its own `X-Forwarded-For`.
- An expired or revoked session does not work.
- SQLi, XSS and SSRF payloads are blocked.
- Extra fields in a request do not reach the database.
- The same booking sent twice with one key creates one visit.

### Report after each priority

- what changed and in which files,
- the results of the tests you actually ran,
- what you could not do or verify,
- what I have to do by hand: DNS, CDN, cloud, key rotation,
- how to roll back the change,
- which risks remain.

Append the report to `docs/security-audit.md` and move on to the next priority. Do not write that the application is "fully secure".

## AWS vision

This is content to expand in `docs/aws.md`. The application, images and manifests stay the same. We replace only what imitates production locally. Region: Frankfurt (`eu-central-1`), because we assume customers from Poland.

| Local today | On AWS | Why |
| --- | --- | --- |
| modules in nginx | S3 and CloudFront | old versions stay available, so a deployment does not break open pages |
| k3d | EKS Auto Mode and the `infra/k8s/aws` overlay | the same manifests, AWS manages the servers |
| Traefik | Application Load Balancer | traffic in two zones, certificate from ACM |
| Postgres in the cluster | RDS for PostgreSQL 18, Multi-AZ | backups and failover |
| `dev-idp` | Cognito or another OIDC provider | a change in environment variables only |
| secrets in the manifest | Secrets Manager | rotation and an access log |
| rate limit in the API | AWS WAF | cuts off attacks before they reach the application |
| `kubectl apply` from a laptop | GitHub Actions via OIDC | no long-lived AWS keys |

The `btree_gist` extension, on which the protection against double booking rests, [is available in RDS for PostgreSQL 18](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html). Describe the target infrastructure in Terraform, in `infra/aws`.

### Stages

| Stage | What runs | When it is worth it |
| --- | --- | --- |
| 0. Local | k3d on a laptop | now |
| 1. First customer | one EC2 server with k3s and the `production` overlay, RDS, modules on CloudFront | when someone actually books |
| 2. No downtime | EKS Auto Mode, RDS Multi-AZ, WAF, deployments from GitHub | when an hour of outage costs more than the cluster |
| 3. Many teams | an environment for every PR, autoscaling, separate AWS accounts | when several teams develop modules |

### Costs we already know

Prices from 15 December 2026, in USD. Check them again on the day you write it.

- **[EKS](https://aws.amazon.com/eks/pricing/):** 0.10 per hour, that is about 73 a month for the cluster alone, without servers. After 14 months on the same Kubernetes version the rate rises to 0.60 per hour.
- **Auto Mode:** a surcharge on every server. In the AWS example (Oregon region) it is 0.03672 for a server at 0.306 per hour, that is 12%.
- **[CloudFront](https://aws.amazon.com/cloudfront/pricing/):** the Free plan at 0 covers 1 million requests, 100 GB and 5 WAF rules. The Pro plan at 15 a month: 10 million requests, 50 TB and 25 rules. Free does not support servers hidden in a private VPC network.

Do not propose App Runner, because it [does not accept new customers](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html).

### Questions `docs/aws.md` must answer

- How much do stages 1 and 2 cost per month in Frankfurt according to the AWS Pricing Calculator?
- Does the cheap CloudFront plan allow limiting the number of requests from one IP address? The price list does not say.
- How much data may be lost after a database failure, and how long may a restore take?
- Will Cognito be enough when there are many salons, each with several staff members?

## Decisions not to change

- **Custom elements and our own loader instead of Module Federation.** Widgets must work on sites that have no bundler.
- **One design system in Lit.** Two would mean double the work and a look that drifts apart.
- **Playwright instead of Cypress.** It also tests the Safari engine and looks into shadow DOM by itself.
- **Our own translations in a few dozen lines.** One package works in all frameworks, and a missing key is a type error.
- **three.js only in `apps/web`.** It must not reach the widgets, because they run on third-party sites.
- **Events, API schemas and widget attributes are public.** Adding is allowed; removing and changing are not.

## Verification

```bash
pnpm check
pnpm test:browser
TEST_DATABASE_URL=postgres://booking:booking@localhost:5432/booking_test pnpm test:integration
pnpm build && pnpm test:e2e
pnpm start && E2E_BASE_URL=http://localhost:8080 pnpm test:e2e
```

Add tests that catch: lost colours on a third-party site, booking that does not work without WebGL, a scene that does not come back to rest, a clicked slot that does not reach the card, and a failed login on the new screen. In CI run Chromium with software WebGL.

Run axe in light and dark mode on the page, in the panel and on the login screen. Look at screenshots at 390, 768 and 1280 px, because tests alone will not notice an ugly layout.

Some things you may not be able to run yourself: GitHub Actions, operating systems other than yours, WebKit or 3D on a real phone. In that case list them explicitly.

## At the end of each stage

- Make a commit that follows the convention.
- Look at the screenshots that changed and fix whatever looks wrong.
- Append to `docs/progress.md` what was done, which commands passed, which decisions you made and what you could not verify.
- Start the next stage straight away, without asking for approval.
- When the context fills up, open a new chat yourself. If you cannot, hand the stage over to a subagent with a fresh context. The new chat and the subagent start by reading `docs/plan.md` and `docs/progress.md`.

## Appendix: reference image

The description came with a screenshot "4. Salon 3D" (desktop and phone): a white booking card on the left over a scene with a green slatted wall, a chair, an arched mirror and plants; the label "10:30 do 11:15" (10:30 to 11:15) above the chair; the bar "4,5 na 5, z czterech opinii · 'Kolor dokładnie taki, jak chciałam.' Ola · Poniedziałek do soboty, 9:00 do 17:00" (4.5 out of 5, from four reviews · 'The colour is exactly as I wanted.' Ola · Monday to Saturday, 9:00 to 17:00); the section "Najbliższe wolne terminy" (Next free slots) with three services, three slot pills each, and the salon model with brick-coloured pins and the label "Koloryzacja, 320 zł" (Colouring, 320 zł), with "Przeciągnij, żeby obrócić salon" (Drag to turn the salon) below it. On a phone the card overlaps the scene, and the model sits above the list.
