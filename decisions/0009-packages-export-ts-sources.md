# 0009. Internal packages export `.ts` sources

**Status:** accepted, 2026-12

**Context:** Node 26 runs `.ts` directly, and every application has its own bundler anyway (Next, Nuxt, Vite, Angular CLI).

**Decision:** `packages/*` export `.ts` files without a build step. Relative imports have the `.ts` extension (`allowImportingTsExtensions`). Next gets them through `transpilePackages`.

**Why:** a change in the contracts is visible straight away in the API, the widgets and the scripts. There are no `dist` folders to keep an eye on and no watchers.

**Rejected:** building the packages into `dist` with `tsc`. That would add a second step to `pnpm dev` and the risk of an out-of-date `dist`.

**Consequences:** Node does not strip types from files in `node_modules`. That is why the `dev-idp` image moves the workspace packages out of `node_modules` (see `infra/docker/Dockerfile`).
