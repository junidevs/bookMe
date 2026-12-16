# 0031. Panel logic outside components, panel states in e2e with a mocked API

**Status:** accepted, 2026-12

**Context:** the panel had tests only in e2e on the full system. Vue component tests would need `@vitejs/plugin-vue` or `@vue/test-utils`, and those packages are not in the catalogue. A healthy backend almost never shows some states: a 500 error after retries, a truncated list, a session that expires while cancelling, rejected invitations.

**Decision:**

- Logic without Vue moved to `apps/panel/app/lib/agenda.ts`, with `node --test` tests:
  - `groupByDay`: grouping by day in the salon's time zone;
  - `teamProblem`: API error → a message or a return to the login.
- `e2e/tests/panel-states.spec.ts` answers `/api/*` in the browser (`page.route`). So these states are tested in all five projects, without data in the database, including on the cluster.

**Why:** the panel is tested at three levels (logic, interface states, the whole system) without new packages.

**Rejected:**

- `@vue/test-utils` with `@vitejs/plugin-vue`: two new packages for 400 lines of panel.
- Triggering errors on the real API (e.g. stopping the database during a test): slow and brittle.

**Consequences:** tests with a mocked API must stick to the schemas from `packages/contracts`. If a response changes but the test does not, the client rejects it as `invalid_response` and the test shows it.
