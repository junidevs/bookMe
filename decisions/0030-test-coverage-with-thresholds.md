# 0030. Test coverage with thresholds in CI

**Status:** accepted, 2026-12

**Context:** the quality audit (`docs/quality-audit.md`) showed that nobody knew which code branches had no tests. The first measurement showed that the shared API client (`packages/contracts/src/client.ts`, request retries, timeouts, error codes) had 4% coverage in its own tests.

**Decision:**

- `@vitest/coverage-v8` 5.1.2, the same version as Vitest, was added to the catalogue in `pnpm-workspace.yaml`. It is the first package beyond the plan's list of 51. Approval from the repository owner: a request to implement the audit's recommendations, including this one.
- `pnpm coverage` (`scripts/coverage.ts`) measures every part. It measures Vitest packages through V8, and browser tests only in Chromium. It measures `node --test` packages with the built-in `--experimental-test-coverage`.
- The result is a single table. The script exits with an error when lines or branches drop below the threshold for that part.
- The thresholds are the measured coverage rounded down to a multiple of 5.
- The "Test coverage" job in CI writes the table to the run summary.

**Why:** a coverage regression stops the PR, just like the size budget. It also shows where to add tests.

**Rejected:**

- `@vitest/coverage-istanbul`: slower, because it instruments the code, and V8 is enough in Chromium.
- One shared threshold for the whole repo: a part with low coverage would hide behind the average.
- Measurement without thresholds: numbers that nobody watches go down.

**Consequences:**

- Browser tests are measured only in Chromium; Firefox and WebKit run without measurement in the "Components in browsers" job.
- The API threshold with a database (85/70) applies only with `TEST_DATABASE_URL`; without a database the API has only unit tests and a threshold of 0.
- Lowering a threshold is a deliberate change in one file, described in the PR.
