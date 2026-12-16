# 0006. Rate limit with a counter in Postgres

**Status:** accepted, 2026-12

**Context:** the limit has to be shared by all API instances, and the project has no Redis.

**Decision:** `@nestjs/throttler` with a custom store: one `insert … on conflict do update` query per request. The client address is taken from `X-Forwarded-For` only from addresses in `TRUST_PROXY` (the ingress and the site server), never from a hop count. IPv6 is counted per /64. The limiter has the default name, so a 429 response carries a plain `Retry-After`.

**Consequences:** every request is one write to the database. Under heavy traffic AWS WAF becomes the first line, and the limit in the API stays for accounts.
