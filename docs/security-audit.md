# bookMe security audit

State as of 16 December 2026, before stage 9 ("Safeguards"). The audit does not change code. The P0 requirements were applied from the start, so most of them are already in place; this document shows where (file and line) and points out the gaps. The reports from implementing the later priorities are at the end.

I do not claim that the application is fully secure. The audit covers the code in this repository and the local cluster; it does not cover cloud accounts, DNS or the OIDC provider in production.

## 1. Architecture and entry points

```
browser ─┬─ GET /                  ─► web (Next, SSR) ── HTTP ──► api
         ├─ /panel/                ─► panel (nginx, static Nuxt)
         ├─ /mfe/<module>/v1/...   ─► nginx per module (JS files, manifest)
         ├─ /api/...               ─► api (NestJS on Fastify) ──► Postgres 18
         └─ /idp/...  (local only) ─► dev-idp (oidc-provider)
someone else's page ── <script loader.js> ─► /mfe/...  and  fetch /api/v1/businesses/... (CORS *)
```

Everything sits behind a single ingress (Traefik locally, ALB in the AWS plan). Pods run without root, with a read-only disk, in a namespace with the `restricted` profile (`infra/k8s/base/namespace.yaml:7`).

| Entry point                                                         | Who                                    | Authentication                    |
| ------------------------------------------------------------------- | -------------------------------------- | --------------------------------- |
| `GET /api/v1/businesses/:slug`, `/slots`, `/slots/next`, `/reviews` | anyone, including other people's pages | none (public, marked `@Public()`) |
| `POST /api/v1/businesses/:slug/bookings`                            | anyone                                 | none; strict rate limit           |
| `GET /api/auth/login`, `/callback`                                  | owner                                  | OIDC (PKCE, state, nonce)         |
| `GET /api/auth/me`, `/api/v1/panel/*`, `POST /api/auth/logout`      | owner                                  | session cookie                    |
| `GET /healthz`, `/readyz`                                           | kubelet                                | none, no limit                    |
| page `/`, `/en`                                                     | anyone                                 | none; SSR reads the public API    |
| `/mfe/*`                                                            | anyone                                 | none; static files, SRI           |

### Sensitive data and its path

- **Customer name and e-mail:** form (Angular widget) → `POST /bookings` (Zod validation) → `bookings` table. They go out only to the owner panel of that salon (`apps/api/src/panel/panel.controller.ts:63-69`). The public API returns a booking without customer data (`packages/contracts/src/schemas.ts:115`).
- **Owner account:** `sub`, e-mail and name from the ID token → `users` table. Passwords are held by the OIDC provider, not by bookMe.
- **Session:** a random 32-byte token in an `HttpOnly` cookie; the database holds only its SHA-256 (`apps/api/src/auth/sessions.service.ts:8,26-30`).
- **OAuth tokens:** used once in `callback`, never stored (`apps/api/src/auth/oidc.service.ts:136-152`).
- **Logs and audit:** request logs hold only the method and path (`apps/api/src/app.ts:42-48`); `audit_log` holds only identifiers (`apps/api/src/database/audit.service.ts`).

## 2. STRIDE threat model

### Booking (public API and widgets)

|     | Threat                                               | Defence                                                                                               | Status         |
| --- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------- |
| S   | someone books under another person's e-mail          | the e-mail is not verified; a booking gives access to nothing, and the owner can cancel it            | accepted risk  |
| T   | changing the price, status or salon in the request   | the schema has no such fields, unknown fields are dropped by the schema, INSERT from explicit columns | in place       |
| T   | double booking in a race                             | `exclude using gist` in the database                                                                  | in place, test |
| R   | a customer denies making a booking                   | `created_at`, idempotency key, `request_id` in the logs                                               | partial        |
| I   | leak of other customers' data                        | public responses without customer data; `free` only says that the slot is taken                       | in place       |
| D   | flooding with bookings, taking all slots             | limit of 10/min per address; **IPv6: every address in a /64 counts separately**                       | partial        |
| D   | the page server (SSR) uses up the limit for everyone | **SSR calls the API from the `web` pod's address, without the client's address**                      | missing        |
| E   | access to the panel without a session                | global "deny by default" guard                                                                        | in place, test |

### Login (OIDC)

|     | Threat                                                 | Defence                                                                                 | Status                                 |
| --- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------- |
| S   | impersonating the owner                                | OIDC with PKCE, `state`, `nonce`, ID token validation by `openid-client`                | in place                               |
| S   | login CSRF / injection of someone else's code          | flow bound to a cookie and a hash in the database, single-use (`delete … returning`)    | in place                               |
| S   | takeover of a salon by an account with the same e-mail | linking only with `email_verified`, after that `sub` is what counts                     | in place; depends on the OIDC provider |
| T   | open redirect after login                              | `safeReturnTo` allows only `/panel/…`                                                   | in place, test                         |
| R   | who logged in                                          | `audit_log`: `login`, `login_failed`, `logout`, `business_claimed`                      | in place                               |
| I   | leak of tokens or the code                             | codes and tokens do not reach the logs (paths without the query), tokens are not stored | in place                               |
| D   | flooding `/login` (each creates an `auth_flows` row)   | limit of 10/min, clean-up every 10 min                                                  | in place; IPv6 as above                |
| E   | MFA                                                    | on the OIDC provider's side; must be turned on in production                            | missing (configuration)                |

### Panel

|     | Threat                                                      | Defence                                                                                                       | Status         |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------- |
| S   | session theft                                               | `HttpOnly`, `SameSite=Lax`, `Secure` and `__Host-` on HTTPS, CSP with hashes                                  | in place       |
| T   | CSRF on cancelling a visit                                  | SameSite=Lax plus an `Origin` check on every non-GET (`apps/api/src/app.ts:86-92`)                            | in place, test |
| R   | who cancelled a visit                                       | `audit_log` `booking_cancelled` with `user_id`, `business_id`, `target_id`                                    | in place       |
| I   | IDOR: visits of another salon                               | every query with the owner's `business_id`; someone else's visit looks like a missing one (404)               | in place, test |
| D   | —                                                           | limit of 120/min per account                                                                                  | in place       |
| E   | an account without a salon sees the panel                   | 403 `forbidden`                                                                                               | in place, test |
| E   | a staff member manages the team or removes the owner        | `/api/v1/panel/team/*` only for the `owner` role (`team.controller.ts:35`); the owner cannot be removed (404) | in place, test |
| S   | someone else's invitation accepted with a different address | an invitation is accepted only by a login with a **verified** e-mail, one account = one salon                 | in place, test |

### Loading widgets

|     | Threat                                     | Defence                                                                                              | Status                                   |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| S   | swapping a module file (CDN)               | SRI SHA-384 from the manifest (`modules/loader/src/loader.ts:56-78`)                                 | in place                                 |
| T   | swapping the manifest and the file at once | the manifest comes from the same origin as the files; SRI will not detect this                       | partial (accepted risk, described below) |
| I   | a widget reads someone else's page data    | shadow DOM is not a security boundary; the widget runs in the page's context with the page's consent | not applicable (trust model)             |
| D   | a module failure blocks the page           | error isolation in the loader, a "Spróbuj ponownie" ("Try again") button                             | in place                                 |
| E   | XSS through API content (reviews, names)   | Solid, Angular, Svelte and Lit escape text; no `innerHTML` with data                                 | in place, test                           |

## 3. Control table

Effort: S (hours), M (a day), L (several days).

| Area                                                                      | Status                 | Evidence                                                                                                                                                                                                                                  | Risk                                                                                                                                                                             | Fix                                                                                                              | Effort |
| ------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------ |
| **P0**                                                                    |                        |                                                                                                                                                                                                                                           |                                                                                                                                                                                  |                                                                                                                  |        |
| Authorisation: global guard, deny by default                              | in place               | `apps/api/src/app.module.ts:59-60`, `apps/api/src/auth/auth.guard.ts:12-20`                                                                                                                                                               | —                                                                                                                                                                                | —                                                                                                                | —      |
| IDOR/BOLA in the panel                                                    | in place               | `apps/api/src/panel/panel.controller.ts:67,87`; test `auth.test.ts:173`                                                                                                                                                                   | —                                                                                                                                                                                | —                                                                                                                | —      |
| Passwords and MFA                                                         | partial                | passwords with the OIDC provider; dev-idp only locally (`apps/dev-idp/src/idp.ts:19`)                                                                                                                                                     | takeover of the owner's account without MFA                                                                                                                                      | describe turning on MFA/passkey in Cognito (`docs/aws.md`)                                                       | S      |
| Sessions: new ID, expiry, invalidation                                    | in place               | `sessions.service.ts:25-35,60,79-83`; `auth.controller.ts:46`; tests `auth.test.ts:84,109,208`                                                                                                                                            | —                                                                                                                                                                                | —                                                                                                                | —      |
| Cookie `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-`                    | in place               | `apps/api/src/auth/cookies.ts:21-39`; test `unit/auth.test.ts:6`                                                                                                                                                                          | —                                                                                                                                                                                | —                                                                                                                | —      |
| Schema validation                                                         | in place               | `app.module.ts:42-57`; `@Body/@Param/@Query({ schema })`                                                                                                                                                                                  | —                                                                                                                                                                                | —                                                                                                                | —      |
| Parameterised SQL                                                         | in place               | only postgres.js tagged templates; the only `unsafe` runs fixed migrations from the code (`apps/api/src/database/migrate.ts:19`)                                                                                                          | —                                                                                                                                                                                | —                                                                                                                | —      |
| XSS                                                                       | in place               | no `innerHTML` with data (the only `dangerouslySetInnerHTML` is the fixed token CSS: `apps/web/src/site/Document.tsx:15`); CSP with a nonce and `strict-dynamic` (`apps/web/src/proxy.ts:17`)                                             | —                                                                                                                                                                                | —                                                                                                                | —      |
| CSRF                                                                      | in place               | `app.ts:86-92`, SameSite=Lax                                                                                                                                                                                                              | —                                                                                                                                                                                | —                                                                                                                | —      |
| SSRF                                                                      | in place               | the API connects only to `OIDC_ISSUER` from the configuration; `redirect_uri` from `PUBLIC_URL`, not from the `Host` header (`oidc.service.ts:43-45`)                                                                                     | —                                                                                                                                                                                | a test that `Host` and `X-Forwarded-Host` do not change the addresses                                            | S      |
| Command injection                                                         | not applicable         | the application does not run commands; the developer scripts build commands from constants (`scripts/dev.ts:149`)                                                                                                                         | —                                                                                                                                                                                | —                                                                                                                | —      |
| Path traversal                                                            | in place               | production: nginx; dev: `safeJoin` (`scripts/static-server.ts`) with a test                                                                                                                                                               | —                                                                                                                                                                                | —                                                                                                                | —      |
| Mass assignment                                                           | in place               | schemas without server fields; test `api.test.ts:224`                                                                                                                                                                                     | —                                                                                                                                                                                | —                                                                                                                | —      |
| File uploads                                                              | not applicable         | the application does not accept files                                                                                                                                                                                                     | —                                                                                                                                                                                | —                                                                                                                | —      |
| Secrets outside the repo                                                  | in place               | production: `api-secrets` from outside the repo (`infra/k8s/production/kustomization.yaml:1-3`); plain values only in `infra/k8s/local` and in the `.env` from `pnpm dev` (ignored); gitleaks clean                                       | a local secret used in production                                                                                                                                                | dev-idp refuses to start outside localhost; `OIDC_ISSUER` over http only for localhost (`oidc.service.ts:61-66`) | —      |
| Rate limit per IP and per account, 429 with `Retry-After`                 | partial                | `common/throttler.ts`; counter in Postgres; tests `auth.test.ts:231-307`                                                                                                                                                                  | **IPv6: an attacker with a /64 has 2^64 addresses**; **the page's SSR uses up a limit shared by all visitors**                                                                   | count IPv6 per /64; the page server passes the client's address in `X-Forwarded-For` (it is in `TRUST_PROXY`)    | S      |
| **P1**                                                                    |                        |                                                                                                                                                                                                                                           |                                                                                                                                                                                  |                                                                                                                  |        |
| Headers: CSP with `frame-ancestors`, HSTS, nosniff, Referrer-Policy       | in place               | page `apps/web/src/proxy.ts:13-41`; panel `apps/panel/scripts/csp.ts:22-31` and `infra/docker/nginx/panel.conf`; modules `infra/docker/nginx/module.conf`; API `app.ts:101-111`                                                           | —                                                                                                                                                                                | —                                                                                                                | —      |
| CORS                                                                      | in place               | public `*` without cookies (`app.ts:70-82`), panel and login without CORS; test `api.test.ts:81`                                                                                                                                          | —                                                                                                                                                                                | —                                                                                                                | —      |
| Limits: body, pagination, query time                                      | in place               | body 16 KB (`app.ts:29`), panel ≤200 and ≤31 days (`schemas.ts:152-157`), reviews ≤100, `statement_timeout` 5 s (`database.ts:17`)                                                                                                        | —                                                                                                                                                                                | —                                                                                                                | —      |
| Idempotency of `POST /bookings`                                           | in place               | `bookings.service.ts:55-94`, unique `(business_id, idempotency_key)`; test `api.test.ts:205`                                                                                                                                              | —                                                                                                                                                                                | —                                                                                                                | —      |
| Audit log                                                                 | in place               | `audit.service.ts`; login, logout, cancellation                                                                                                                                                                                           | —                                                                                                                                                                                | —                                                                                                                | —      |
| No personal data in logs and Sentry                                       | partial                | logs without the query and headers; Sentry without PII (`apps/api/src/instrument.ts`)                                                                                                                                                     | a Postgres error with `detail` ("Failing row contains …") can contain the customer's name and e-mail, and the error filter logs the whole error object (`error.filter.ts:29-30`) | log and send only the database error code and message, without `detail`, `where`, `parameters`                   | S      |
| Sentry on the page server and in the panel                                | partial                | the page in the browser yes (`apps/web/src/site/sentry.ts`), the Next server and the panel no                                                                                                                                             | SSR and panel errors do not reach Sentry                                                                                                                                         | `instrumentation.ts` in Next; `@sentry/browser` in the panel                                                     | M      |
| CI: SAST, dependencies, secrets, images, lockfile, pinned versions, delay | in place               | `.github/workflows/security.yml`, `pnpm-workspace.yaml` (`minimumReleaseAge`, `trustPolicy`), Dependabot with `cooldown`                                                                                                                  | actions pinned by tag until `node scripts/pin-actions.ts` is run                                                                                                                 | run it before pushing                                                                                            | S      |
| Reliability: timeouts, retries, health, graceful shutdown                 | in place               | client: 8 s timeout, retries only for GET with full jitter (`packages/contracts/src/client.ts:55-104`); Fastify `requestTimeout` 15 s; `/healthz`, `/readyz`; `enableShutdownHooks` and `sql.end` (`database.module.ts:26-28`); `preStop` | —                                                                                                                                                                                | circuit breaker: no, there is one dependency (Postgres), timeouts are enough                                     | —      |
| NetworkPolicy                                                             | missing                | `infra/k8s` has none                                                                                                                                                                                                                      | every pod can connect to Postgres and the API; every pod from 10.42/16 can supply `X-Forwarded-For`                                                                              | default-deny and explicit allows                                                                                 | M      |
| Encrypted backups with a restore test                                     | missing                | —                                                                                                                                                                                                                                         | data loss                                                                                                                                                                        | `scripts/db-backup.ts` (pg_dump, AES-256-GCM, restore test); RDS in `docs/aws.md`                                | M      |
| Webhooks                                                                  | not applicable         | the application has none                                                                                                                                                                                                                  | —                                                                                                                                                                                | —                                                                                                                | —      |
| **P2**                                                                    |                        |                                                                                                                                                                                                                                           |                                                                                                                                                                                  |                                                                                                                  |        |
| TLS 1.3/1.2 on the ingress                                                | partial                | `infra/k8s/production/kustomization.yaml:16-27` (TLS without options)                                                                                                                                                                     | weak ciphers from the default configuration                                                                                                                                      | Traefik `TLSOption`: min 1.2, 1.3 preferred                                                                      | S      |
| X25519MLKEM768                                                            | missing                | —                                                                                                                                                                                                                                         | "harvest now, decrypt later"                                                                                                                                                     | `curvePreferences` in `TLSOption` (Traefik on Go ≥ 1.24), fallback X25519                                        | S      |
| Encryption at rest, KMS, rotation                                         | not applicable locally | —                                                                                                                                                                                                                                         | —                                                                                                                                                                                | described in `docs/aws.md` (RDS, S3, EBS with KMS)                                                               | S      |
| Cryptography inventory                                                    | missing                | —                                                                                                                                                                                                                                         | unknown places to replace                                                                                                                                                        | a section in this document                                                                                       | S      |
| Algorithms in configuration                                               | partial                | the session SHA-256 and the module SHA-384 are constants in the code                                                                                                                                                                      | replacing them requires code changes                                                                                                                                             | ID token and module checksum algorithm in configuration; session hash with a version prefix                      | S      |
| ACME certificates, expiry alert                                           | missing                | `secretName: bookme-tls` without a source                                                                                                                                                                                                 | expired certificate                                                                                                                                                              | cert-manager with ACME and an alert                                                                              | S      |
| **P3**                                                                    |                        |                                                                                                                                                                                                                                           |                                                                                                                                                                                  |                                                                                                                  |        |
| Agent in CI                                                               | in place               | `.github/workflows/review.yml`: no forks, read and comment only, time and turn limit, prompt about untrusted content                                                                                                                      | action pinned by tag until `pin-actions` is run                                                                                                                                  | —                                                                                                                | —      |
| AI in the application                                                     | not applicable         | the application does not use AI                                                                                                                                                                                                           | —                                                                                                                                                                                | —                                                                                                                | —      |
| **P4**                                                                    |                        |                                                                                                                                                                                                                                           |                                                                                                                                                                                  |                                                                                                                  |        |
| Stateless services                                                        | in place               | sessions and limits in Postgres, API in two replicas                                                                                                                                                                                      | —                                                                                                                                                                                | —                                                                                                                | —      |
| Indexes                                                                   | in place               | `migrations.ts:62,72,92-93,122`                                                                                                                                                                                                           | —                                                                                                                                                                                | —                                                                                                                | —      |
| Connection pool                                                           | in place               | `database.ts:10-21` (max 10)                                                                                                                                                                                                              | —                                                                                                                                                                                | —                                                                                                                | —      |
| Correlation ID                                                            | partial                | `x-request-id` in the API (`app.ts:33-36,67`)                                                                                                                                                                                             | the page's SSR does not pass the ID to the API                                                                                                                                   | pass `x-request-id` from the page server                                                                         | S      |
| Cache, queues, metrics, tracing, WAF, bot protection                      | not now                | no traffic                                                                                                                                                                                                                                | —                                                                                                                                                                                | only when traffic justifies it; described in `docs/aws.md`                                                       | —      |
| Sharding, multi-region, service mesh                                      | not applicable         | no evidence that they are needed                                                                                                                                                                                                          | —                                                                                                                                                                                | —                                                                                                                | —      |

### Risks accepted on purpose

- **Unsigned module manifest.** The manifest and the files come from the same server, so someone who takes it over will change both. SRI protects against a broken or swapped file in the CDN cache and against a version mix-up. A signed manifest (key in KMS, verification in the loader) can be added when the modules move to a separate CDN.
- **Unverified customer e-mail.** A booking gives no access at all; the owner sees it and can cancel it. Protection against mass slot-grabbing will come from the WAF and limits (P4).
- **Next preview keys in the image.** `next build` writes random preview mode keys into the image (`.next/server/preview-props.json`). The application uses neither preview mode nor draft mode, so they give access to nothing.

## 4. Cryptography inventory

| Item                        | Algorithm                                                                  | Where                                                                   | What for                                        |
| --------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------- |
| Session token               | 256 bits from `crypto.randomBytes`                                         | `sessions.service.ts:28`                                                | identifier in the cookie                        |
| Session and login flow hash | SHA-256 (`SESSION_HASH_ALGORITHM`, since P2)                               | `sessions.service.ts:9`, `oidc.service.ts:95,134`                       | no tokens in the database                       |
| PKCE                        | S256                                                                       | `oidc.service.ts:101`                                                   | protecting the authorisation code               |
| `state`, `nonce`            | random from `openid-client`                                                | `oidc.service.ts:90-91`                                                 | CSRF and ID token replay                        |
| ID token                    | RS256 (`OIDC_ID_TOKEN_ALG`, since P2), keys from JWKS                      | `oidc.service.ts:74`                                                    | identity signature                              |
| dev-idp key                 | RSA 2048 generated at start-up                                             | `apps/dev-idp/src/idp.ts:40`                                            | local only                                      |
| Module checksums            | SHA-384 (SRI, `BOOKME_SRI_ALGORITHM`, since P2)                            | `packages/widget-kit/build/index.ts`, `modules/loader/src/loader.ts:37` | file integrity                                  |
| Idempotent request hash     | SHA-256                                                                    | `bookings.service.ts:44`                                                | detecting a different request with the same key |
| Panel CSP                   | SHA-256 of inline scripts                                                  | `apps/panel/scripts/csp.ts`                                             | allowing Nuxt's two scripts                     |
| Page CSP nonce              | 122 bits (`randomUUID`)                                                    | `apps/web/src/proxy.ts:5`                                               | allowing the page's scripts                     |
| TLS                         | 1.3/1.2, X25519MLKEM768 → X25519 → P-256, ECDHE + AEAD (P2)                | `infra/k8s/production/tls.yaml`                                         | traffic from the browser                        |
| JWT                         | only the ID token from the provider; the application issues no JWTs itself | —                                                                       | —                                               |
| VPN                         | not applicable                                                             | —                                                                       | —                                               |
| Backups                     | AES-256-GCM, header with the format version (P1)                           | `scripts/db-backup.ts`                                                  | —                                               |

## 5. Implementation plan (highest risk first)

1. **P0, limits:** the client's address from the page server to the API (`X-Forwarded-For`, `x-request-id`); IPv6 counted per /64. Tests: SSR does not use up the clients' limit; addresses from one /64 share a limit.
2. **P0, SSRF/addresses:** a test that `Host` and `X-Forwarded-Host` do not change `redirect_uri` or redirects.
3. **P0, MFA:** a description of turning on MFA/passkey at the OIDC provider (Cognito) in `docs/aws.md`.
4. **P1, personal data in logs:** the error filter logs only the database error code and message. Test: an error with a `detail` containing an e-mail does not reach the log.
5. **P1, NetworkPolicy:** default-deny in the namespace and allows for ingress → web, panel, modules, api; web → api; api → postgres and DNS; api → OIDC provider. Checked on the k3d cluster and with e2e.
6. **P1, backups:** `scripts/db-backup.ts` with encryption and restore to a separate database; test on a local Postgres.
7. **P1, Sentry:** the page server.
8. **P2:** `TLSOption` (TLS 1.2+, X25519MLKEM768 with fallback), cert-manager with ACME, expiry alert, algorithms in configuration.
9. **P3:** check the agent workflow against the list.
10. **P4:** correlation ID across all services; the rest only described.

## P0 report

**What changed:**

- The page server passes the visitor's address (`X-Forwarded-For` from the ingress) and `x-request-id` to the API: `apps/web/src/site/forwarded.ts`, `apps/web/src/site/data.ts`. The API client accepts fixed headers (`headers` in `ClientOptions`, `packages/contracts/src/client.ts`; a field added, nothing removed). The API trusts this header because the page pod is in `TRUST_PROXY` (locally `10.42.0.0/16`, in `pnpm dev` `127.0.0.1`), and the ingress (Traefik, the development gateway) overwrites the header sent by the client.
- The rate limit counts IPv6 per /64 network, IPv4 per address, and IPv4 addresses written as IPv6 (`::ffff:`) as IPv4: `apps/api/src/common/client-key.ts`, `apps/api/src/common/throttler.ts`.
- The other P0 requirements were already met (table in section 3).

**Tests run:**

- API unit `vitest`: 6 (new: `test/unit/client-key.test.ts`).
- `TEST_DATABASE_URL=… vitest --project integration`: 41 (new: a whole /64 network gets 429 despite a new address on every request; `Host: evil.example` and `X-Forwarded-Host` do not change `redirect_uri`).
- `node --test` in `apps/web`: 7 (new: passing on the address and rejecting a bad `x-request-id`).
- Existing bypass tests: salon A neither reads nor cancels salon B's visits; 429 on two instances and with an appended `X-Forwarded-For`; expired, invalidated and made-up sessions; SQLi in identifiers and parameters (400), `<script>` stored as text and returned as JSON; extra fields do not reach the database; one visit for one idempotency key with two concurrent requests; CSRF without `Origin`; open redirect after login.

**MFA and passwords (to do when choosing a provider):** bookMe does not store passwords. In production the OIDC provider must require a second factor from owners. In Cognito: a user pool with `MfaConfiguration = ON`, TOTP or passkey (WebAuthn) as the method, `email_verified` only after the address is confirmed (without that, linking a salon by e-mail would be a back door), self-registration turned off or without access to existing addresses. Details in `docs/aws.md`.

**Not done or not checked:**

- MFA configuration at a real provider (there is no provider yet).
- The SSR → API path on the cluster: the logic and unit tests are there; I will run e2e on the cluster after P1, together with NetworkPolicy.

**Manual steps:** none at this stage.

**How to roll back:** `git revert` the changes in `client-key.ts`, `throttler.ts`, `forwarded.ts`, `data.ts`; the `headers` field in the client can stay (optional).

**Remaining risks:** an attacker with many /64 networks or IPv4 addresses (a botnet) can still take slots; that is a job for the WAF and bot protection (P4). Locally `TRUST_PROXY` covers the whole pod range, so any pod could supply a fake address; NetworkPolicy in P1 limits this.

## P1 report

**What changed:**

- **Personal data in logs:** an unexpected error reaches the log and Sentry only with its name, message, stack and (for Postgres) code; without `detail`, `where` and the query values: `apps/api/src/common/scrub.ts`, `apps/api/src/common/error.filter.ts`.
- **NetworkPolicy:** `infra/k8s/base/network-policies.yaml` (deny by default in both directions, DNS, web → api), `infra/k8s/local/network-policies.yaml` (Traefik → applications, api → Postgres and dev-idp, someone else's page open), `infra/k8s/production/network-policies.yaml` (load balancer subnets → applications, api → RDS on 5432 and HTTPS outside private addresses). As a result only Traefik and the page server reach the API, so only they can supply `X-Forwarded-For` from the `TRUST_PROXY` range.
- **Backups:** `scripts/db-backup.ts` (`pnpm db:backup backup|restore|verify`): `pg_dump -Fc` encrypted with AES-256-GCM (Node/OpenSSL) using the key from `BACKUP_KEY`, file `0600`, restore only to a new database, `verify` restores to a separate database and compares the row count in every table. The `backups/` directory is in `.gitignore`. Production (RDS, KMS, PITR) in `docs/aws.md`.
- **Sentry on the page server:** `apps/web/src/instrumentation.ts` (only with `SENTRY_DSN`; the report has the method and path, no headers).
- **The a11y test** no longer assumes that there is a free slot today (earlier e2e runs can fill up a day).

**Unchanged, because it was already there (evidence in section 3):** headers, CORS, body and pagination limits, `statement_timeout`, idempotency, audit log of logins and cancellations, timeouts and retries with backoff and jitter only for GET, health checks, graceful shutdown, scans in CI. Circuit breaker not added: the API has one dependency (Postgres) and timeouts on every connection; a breaker would add nothing here. Webhooks: not applicable.

**Tests run:**

- API: 49 tests (8 unit, 41 integration on Postgres), including the new `test/unit/scrub.test.ts` (the customer's e-mail from `detail` does not reach the log).
- `node --test scripts/db-backup.test.ts`: 3 (decryption, a different IV every time, a changed byte and a wrong key rejected).
- `pnpm db:backup verify --source docker` and `--source cluster`: the restored databases have the same row counts in all 11 tables (53 and 72 bookings).
- On the cluster with the policies: the `web` pod cannot connect to Postgres (rejected), the `api` pod cannot reach the internet, `web` → `api` works, all pods ready (probes work).
- e2e on the cluster: 38 tests in Chromium and on a phone, 0 failures (the full run in four projects before the a11y test fix: 71 of 72; one mock-up test flaky under load, it passed three times in a row on its own).
- `pnpm check`: 20 tasks.

**Not done or not checked:**

- Sentry in the panel: the panel is a static build without runtime variables; the DSN would have to be supplied in a configuration file served by nginx. I am leaving it until there is a Sentry account.
- The production policies have example ranges (`10.0.0.0/16`) and were not run on EKS; in the VPC CNI, NetworkPolicy enforcement has to be turned on (`enableNetworkPolicy`).
- Sentry was not called (no DSN).
- The test "a slot clicked in the list goes into the card" can rarely fail when a parallel test books the same nearest slot; CI has one retry.

**Manual steps:** generate `BACKUP_KEY` and keep it outside the repository and outside the backup directory; set the real address ranges in `infra/k8s/production/network-policies.yaml`.

**How to roll back:** remove `network-policies.yaml` from `resources` in the three kustomizations and run `kubectl delete networkpolicy --all -n bookme`; `git revert` the other changes. The backup script does not change the application.

**Remaining risks:** locally `TRUST_PROXY` is the whole pod range (safe only together with NetworkPolicy); local backups are not automatic (in production RDS makes them); `audit_log` has no retention and no protection against changes by a person with database access.

## P2 report

**What changed:**

- **TLS on the production ingress:** `infra/k8s/production/tls.yaml`, `TLSOption` `bookme` and `default` for Traefik: minimum TLS 1.2, TLS 1.3 preferred (client and server pick the highest version), curves `X25519MLKEM768`, `X25519`, `CurveP256` in that order, in TLS 1.2 only ECDHE with AES-GCM or ChaCha20-Poly1305, `sniStrict`. The ingress in `infra/k8s/production/kustomization.yaml` got the annotations `router.tls`, `router.entrypoints: websecure` and `router.tls.options`.
- **Certificates:** `ClusterIssuer` `letsencrypt` (ACME, HTTP-01 through Traefik); cert-manager renews 30 days before expiry. In addition, a `CronJob` `certificate-expiry` (daily at 6:15, image `bookme/api`, no network and no service account token): it fails when the certificate in `bookme-tls` has less than 14 days left, which triggers the alert on failed jobs.
- **Algorithms in configuration:** `SESSION_HASH_ALGORITHM` (sha256, sha384, sha512, sha3-256, sha3-512; default sha256) for session and login flow hashes, `OIDC_ID_TOKEN_ALG` (default RS256) passed to `openid-client` as `id_token_signed_response_alg` (`apps/api/src/env.ts`, `sessions.service.ts`, `oidc.service.ts`). `BOOKME_SRI_ALGORITHM` (sha256, sha384, sha512; default sha384) when building modules (`packages/widget-kit/build/index.ts`); the loader accepts SHA-256, SHA-384 and SHA-512 checksums and nothing else (`modules/loader/src/loader.ts`). The backup has the format version in its header (`BKME1`), so a new algorithm will get a new version without breaking old copies.
- **Cryptography inventory** in section 4 updated.
- **Data at rest, KMS and key rotation:** described in `docs/aws.md` (RDS, S3, Secrets Manager, EBS).

**Tests run:**

- TLS on a local Traefik in k3s (the same `TLSOption`, a test certificate, a separate namespace removed after the check), `openssl s_client`: with `X25519MLKEM768`, TLS 1.3 negotiated with the X25519MLKEM768 group; a client without ML-KEM gets X25519; TLS 1.2 with ECDHE-GCM works; the server rejects TLS 1.1 with a `protocol_version` alert; CBC-only ciphers rejected; unknown SNI rejected.
- The `certificate-expiry` script in the `bookme/api:local` image (`--read-only`, user 1000): a certificate valid for 10 days gives exit code 1, one valid for 60 days code 0 (the latter checked in Node on the host).
- `kubectl kustomize infra/k8s/production` (30 objects) and `infra/k8s/local` (39) render.
- API: 50 tests (9 unit, 41 integration on Postgres); new test: the session hash is 32 bytes by default, 64 with sha512, and sha3-256 gives a different result. Login through OIDC with `id_token_signed_response_alg` set explicitly passes.
- Loader in the browser: 5 tests, including the new "accepts SHA-256, SHA-384 and SHA-512 checksums, and nothing else".
- `integrityOf` rejects `md5`; `pnpm check`: 20 tasks.

**Not done or not checked:**

- cert-manager and Let's Encrypt were not run (they need a public domain); `ClusterIssuer` checked only for Kustomize syntax.
- On AWS, TLS terminates at the ALB, not at Traefik. The ALB policy with ML-KEM (`ELBSecurityPolicy-TLS13-1-2-PQ-…`) is described in `docs/aws.md`, but was not checked.
- The alert on failed `CronJob` jobs depends on monitoring that does not exist yet (P4).

**Manual steps:** install cert-manager; put a real e-mail in the `ClusterIssuer` and real hosts in the ingress; connect an alert on `kube_job_status_failed` (or `certmanager_certificate_expiration_timestamp_seconds`).

**How to roll back:** remove `tls.yaml` from `resources` and the TLS annotations in `infra/k8s/production/kustomization.yaml`. The algorithm variables have defaults equal to the earlier behaviour, so it is enough not to set them.

**Remaining risks:** changing `SESSION_HASH_ALGORITHM` invalidates all sessions and logins in progress (this is intended, but it will log owners out); changing `BOOKME_SRI_ALGORITHM` requires the loader version from this stage on pages that cache it; `sniStrict` rejects clients without SNI (practically none today).

## P3 report

The application does not use AI, so P3 covers only the agent that reads pull requests (`.github/workflows/review.yml`).

**What changed:**

- The agent works on the base branch code (`ref: base.sha`) and reads the change through `gh pr diff`. Before, it checked out the merged PR code, so a PR could change `CLAUDE.md`, that is, the agent's instructions.
- `scripts/review-workflow.test.ts` guards the checklist against the workflow text: tools only from the allowlist (reading and comments), no `contents: write`, `actions: write` or `id-token: write`, no `pull_request_target`, forks excluded, base branch, `persist-credentials: false`, the PR title and description are not inserted into the prompt, time and turn limit.

**Checklist:**

| Requirement                                       | Status                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| PR, comment and file content treated as untrusted | the prompt says so explicitly; instructions from the base branch; the PR title and description do not reach the prompt         |
| Read and comment only                             | `permissions: contents: read, pull-requests: write`; `--allowedTools` without editing, `git` and `gh pr review/merge`          |
| No secrets for PRs from forks                     | the job skips PRs from forks (`head.repo.full_name == github.repository`); the `pull_request` event, not `pull_request_target` |
| Time and cost limit                               | `timeout-minutes: 15`, `--max-turns 25`, `concurrency` cancels the previous run                                                |
| Action pinned to a SHA                            | after `node scripts/pin-actions.ts`; CI (`pin-actions --check`) rejects an unpinned action                                     |

**Tests run:** `node --test scripts/review-workflow.test.ts` (4), `scripts/pin-actions.test.ts` (2), actionlint 1.7.12 with no findings.

**Not checked:** the action's actual run on GitHub (no repo and no key); whether `claude-code-action` in `prompt` mode needs a checkout of the PR branch. If it does, the agent still has `gh pr diff`, and `CLAUDE.md` from the base can be pointed to in the prompt.

**Manual steps:** `node scripts/pin-actions.ts` before the first push; the `ANTHROPIC_API_KEY` secret with a spending limit set in the Anthropic console; protection of the `main` branch requiring human review (the agent cannot approve).

**How to roll back:** remove `ref:` from the checkout step; the `review-workflow` test will then report it, so it has to be fixed together with the workflow.

**Remaining risks:** prompt injection in the diff can change the content of the agent's comments (not its permissions); an agent comment is only a hint for a human. The plan's list for AI in the application itself does not apply as long as there is no AI there.

## P4 report

**What changed:**

- **Correlation ID from the first server:** `apps/web/src/proxy.ts` gives every page request an `x-request-id` (it accepts a valid ID from the incoming request, otherwise it creates a UUID), returns it in the response and passes it to the API while rendering (`site/forwarded.ts`, `requestIdOf`). The API logs it as `reqId` with every request and error, stores it in `audit_log` and returns it in a header. Widgets in the browser get the ID from the API.

**Already there (evidence in section 3):** stateless services (sessions, limits and idempotency in Postgres, API in two replicas), indexes (`migrations.ts`), a connection pool with a limit and timeouts (`database.ts`).

**Deliberately not added, because there is no traffic to justify it:** cache, queues with a DLQ, metrics, tracing, anomaly alerts, WAF, DDoS and bot protection. When and with what to turn them on in AWS: `docs/aws.md`. Sharding, multi-region and service mesh: no.

**Tests run:** `node --test` in `apps/web` (8, including the new `requestIdOf` test); on the k3d cluster: a page request with `x-request-id: corr-test-12345678` comes back with that header, and in the API logs this ID appears on both calls made while rendering; a request without an ID gets a new UUID.

**Not checked:** collecting logs outside the cluster (Loki, CloudWatch); today logs live as long as the pod.

**How to roll back:** `git revert`; the API still creates its own ID.

**Remaining risks:** no metrics or alerts, so overload or abuse shows up only in the logs; the rate limit counter in Postgres adds a write on every request (with heavy traffic it is worth moving the limits to the WAF).

## Addendum: salon team (after P4)

A new feature from the "worth adding later" list: the owner invites staff members ([decision 0021](../decisions/0021-salon-team.md)). I designed the safeguards from the start according to the P0 rules.

**What changed:**

- Migration `002_staff` in `apps/api/src/database/migrations.ts` adds the `business_staff` and `staff_invitations` tables.
  - `user_id` is unique, so one account belongs to one salon.
  - There can be only one open invitation for a given address in a given salon.
  - An invitation expires after 7 days.
- `apps/api/src/auth/users.service.ts`: on a login with a verified e-mail, the account accepts the oldest open invitation (`for update skip locked`). An account that is already a staff member will not take over a salon as owner.
- `apps/api/src/auth/sessions.service.ts`: on every request the session works out the salon and the role (owner or staff member). Removing a staff member therefore takes effect from the next request, without waiting for the session to expire.
- `apps/api/src/panel/team.controller.ts`: team list, invitation, revoking an invitation, removing a staff member.
  - All of it only for the owner. A staff member, another salon and a logged-out user get the same 403.
  - Every query filters by the `business_id` of the owner's salon.
  - Limits: 20 open invitations, 50 people.
- Audit log: `staff_invited`, `staff_invitation_revoked`, `staff_joined`, `staff_removed`. The e-mail address does not reach the application logs.

**Tests that try to bypass the safeguards** (`apps/api/test/integration/team.test.ts`, 11 tests):

- A staff member cannot see the team or invite anyone.
- A removed staff member loses access on the next request.
- The owner cannot remove themselves or a staff member of another salon (IDOR).
- A revoked or expired invitation does not work.
- An unverified e-mail does not accept an invitation.
- A staff member of one salon cannot join another.
- The `role` and `businessId` fields in the request body are ignored (mass assignment).
- Bad data gives 400, and an exceeded limit gives 409 `limit_reached`.
- A request without a session or with a foreign `Origin` is rejected.

E2E (`e2e/tests/panel.spec.ts`): the owner sends an invitation, the staff member sees the agenda without the team, and after removal loses access. Axe checks the logged-in panel in light and dark mode.

**Tests run:** API 61/61 on Postgres 18.7 (unit and integration); e2e in 5 projects: 104 passed, 31 skipped on purpose, 0 failures.

**Migration on existing data:** `pnpm start` on a cluster with a database from the previous version applied `002_staff`, and the 130 bookings from before the migration remained. e2e on the cluster in three projects: 66 passed, 15 skipped on purpose.

**Not checked:** a real OIDC provider with e-mail verification (only `dev-idp`).

**How to roll back:** `git revert`. The `business_staff` and `staff_invitations` tables can stay, because the old code does not read them.

**Remaining risks:**

- An invitation is tied to an e-mail address, so security depends on whether the OIDC provider really verifies addresses. In Cognito, e-mail verification has to be turned on.
- A staff member can cancel visits, so they have the same agenda permissions as the owner. Narrower roles (view only) require a new decision.
