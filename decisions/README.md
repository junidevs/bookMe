# Decisions

Every decision that changes how bookMe is built, tested or run has a short entry here. The entry says what was decided, why, and why this way and not another. Anyone who sees an odd piece of code a year from now will find the reason here and will know when it can be changed.

## When to write an entry

- **A choice between several reasonable options**, e.g. a library, a data schema, the CI layout.
- **A deliberate departure from the plan or from an accepted practice**, e.g. looser limits locally.
- **A workaround for a tool's limitation**, e.g. `ctr import` instead of `k3d image import`.

Small decisions within a single function only need a comment in the code. The work log is kept in `docs/progress.md`; only what has to outlast a stage goes here.

## Template

```markdown
# NNNN. Short title

**Status:** accepted | superseded by NNNN | withdrawn, YYYY-MM

**Context:** what problem or constraint forces the decision.

**Decision:** what exactly we do, with file and setting names.

**Why:** what the decision gains us.

**Rejected:** what the other options were and why not.

**Consequences:** what follows from it, including the bad parts, and when to revisit the decision.
```

Entries are never deleted. A changed decision is a new entry, and the old one gets the status "superseded by NNNN".

## Index

| No.                                                     | Decision                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| [0001](0001-custom-elements-and-own-loader.md)          | Custom elements and our own loader instead of Module Federation          |
| [0002](0002-events-on-document.md)                      | Modules talk through events on `document`                                |
| [0003](0003-one-design-system-in-lit.md)                | One design system in Lit                                                 |
| [0004](0004-database-blocks-double-booking.md)          | The database blocks double booking                                       |
| [0005](0005-login-through-the-api-with-oidc.md)         | The API runs login through OpenID Connect                                |
| [0006](0006-rate-limit-in-postgres.md)                  | Rate limit with a counter in Postgres                                    |
| [0007](0007-3d-scene-without-libraries.md)              | 3D scene in plain three.js                                               |
| [0008](0008-one-command-for-k3d.md)                     | One command sets up local Kubernetes                                     |
| [0009](0009-packages-export-ts-sources.md)              | Internal packages export `.ts` sources                                   |
| [0010](0010-one-schema-set-in-zod-mini.md)              | One set of schemas in `zod/mini`                                         |
| [0011](0011-prices-in-grosz-names-in-two-languages.md)  | Prices in grosz, service names in two languages                          |
| [0012](0012-error-codes-and-idempotency.md)             | Booking error codes and idempotency                                      |
| [0013](0013-angular-widget-via-injectiontoken.md)       | The Angular widget gets its configuration through `InjectionToken`       |
| [0014](0014-dynamic-site-static-panel.md)               | Site rendered on request, static panel                                   |
| [0015](0015-images-into-k3d-via-ctr.md)                 | Images loaded into k3d with `ctr import`                                 |
| [0016](0016-local-limits-and-trust-proxy.md)            | Looser limits locally, `TRUST_PROXY` only for the ingress                |
| [0017](0017-frame-budget-and-quality-fallback.md)       | 8 ms budget per frame and automatic quality reduction                    |
| [0018](0018-github-actions-and-release-please.md)       | GitHub Actions, release-please and per-part releases                     |
| [0019](0019-no-circuit-breaker-algorithms-in-config.md) | No circuit breaker, algorithms in configuration                          |
| [0020](0020-aws-pricing-and-terraform.md)               | AWS pricing from the Price List API, Terraform described, not written    |
| [0021](0021-salon-team.md)                              | Salon staff: the owner and invited members                               |
| [0022](0022-calendar-starts-at-first-free-day.md)       | The calendar starts at the first free day                                |
| [0023](0023-arm64-images-for-graviton.md)               | Images for arm64 (Graviton), cross-built                                 |
| [0024](0024-size-budgets-and-performance-tests.md)      | Size budgets and performance tests in CI                                 |
| [0025](0025-component-tests-in-three-browsers.md)       | Component tests in Chromium, Firefox and WebKit                          |
| [0026](0026-scene-draw-budget.md)                       | Draw budget for the 3D scene                                             |
| [0027](0027-next-images-without-optimisation.md)        | Images in Next without optimisation                                      |
| [0028](0028-e2e-on-iphone.md)                           | e2e tests on iPhone too (WebKit)                                         |
| [0029](0029-e2e-without-waiting-for-check.md)           | e2e in CI starts without waiting for `check`                             |
| [0030](0030-test-coverage-with-thresholds.md)           | Test coverage with thresholds in CI                                      |
| [0031](0031-panel-logic-outside-components.md)          | Panel logic outside components, panel states in e2e with a mocked API    |
| [0032](0032-design-system-elements-are-public.md)       | Design system elements stay, even when we do not use them                |
| [0033](0033-atelier-style-panel.md)                     | "Atelier" style owner panel: black, white and a side menu                |
| [0034](0034-sha-256-repository.md)                      | Repository in SHA-256 format                                             |
| [0035](0035-software-webgl-without-multisampling.md)    | Software WebGL draws without multisampling, and motions follow real time |
