# 0014. Site rendered on request, static panel

**Status:** accepted, 2026-12

**Context:** a CSP with a nonce requires rendering on every request. The panel shows data only after login.

**Decision:**

- The site (Next) renders dynamically, and `proxy.ts` provides the nonce and `x-request-id`.
- The panel (Nuxt) is a static SPA. The two inline scripts that Nuxt inserts get SHA-256 hashes in the CSP, computed after the build.

**Why:** a strict CSP without `unsafe-inline` on both. The panel does not need a Node server; nginx is enough.

**Rejected:** a static site with `unsafe-inline`, because it is weaker protection against XSS; SSR for the panel, because it is an extra server with no benefit.

**Consequences:** the site cannot be served from a CDN alone. On AWS it sits behind an ALB.
