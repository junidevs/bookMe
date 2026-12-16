# 0024. Size budgets and performance tests in CI

**Status:** accepted, 2026-12

**Context:** widgets end up on other people's sites, and the 3D scene has a 154 KB limit. Without measurement, size grows unnoticed.

**Decision:**

- `pnpm budgets` (`scripts/check-budgets.ts`) checks the gzipped size of every module, `ui` and the three.js chunk with the scene. It runs in CI after the build.
- `e2e/tests/perf.spec.ts` measures in the browser all the JS needed for a booking, with gzip computed in the page through `CompressionStream`. It also checks that three.js is downloaded once, after `load`, and not with `prefers-reduced-motion` or without WebGL.

**Why:** a size regression or an accidental static import of three.js stops the PR.

**Rejected:** Lighthouse CI (a new package outside the catalogue, results that depend on the machine); size from the `Content-Length` header (the local server does not compress, so the result depended on the server).

**Consequences:** the budgets have 10–15% headroom. Raising a limit is a deliberate change in one file.
