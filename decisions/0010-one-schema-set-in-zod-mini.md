# 0010. One set of schemas in `zod/mini`

**Status:** accepted, 2026-12

**Context:** the same data is checked by the browser (widgets have to be small, and CSP blocks `eval`) and by the server.

**Decision:**

- Schemas are written once, in `packages/contracts` in `zod/mini`, and run in `jitless` mode.
- NestJS accepts them through Standard Schema (`@Body({ schema })` and a global `StandardSchemaValidationPipe`).
- An object silently removes unknown fields.

**Why:** one definition instead of two that will drift apart. Removing unknown fields protects against mass assignment, and an older widget does not get a 400 when the API adds a field.

**Rejected:** full Zod in the API, because that is a second copy of the schemas; `class-validator`, because the plan forbids it.

**Consequences:** `@Headers()` does not accept `schema`, so the controller checks `Idempotency-Key` with the same schema.
