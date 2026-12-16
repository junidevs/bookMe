# 0029. e2e in CI starts without waiting for `check`

**Status:** accepted, 2026-12

**Context:** the e2e job had `needs: [check]`, so it waited for lint, types and tests on Linux, Windows and macOS. macOS finishes last, and e2e builds the application itself anyway.

**Decision:** e2e has no `needs`. The cluster job still waits for e2e, because it is the most expensive.

**Why:** the most valuable tests (a booking in five browsers) give a result a few minutes earlier.

**Rejected:** keeping the order to save minutes on a PR with a lint error. In a public repo, Linux minutes are free, and developer time is not.

**Consequences:** a PR with a type error will still run e2e. With a private repo and paid minutes, this decision is worth revisiting.
