# 0019. No circuit breaker, algorithms in configuration

**Status:** accepted, 2026-12

**Context:** P1 and P2 require resilience and replaceable cryptography.

**Decision:**

- The API has one dependency (Postgres) with timeouts, so there is no circuit breaker.
- Algorithms are environment variables: the session hash (`SESSION_HASH_ALGORITHM`), the ID token signature (`OIDC_ID_TOKEN_ALG`) and the module checksum (`BOOKME_SRI_ALGORITHM`).

**Why:** with a single database, a breaker only swaps one error for another. An algorithm can be replaced without changing code.

**Consequences:** changing `SESSION_HASH_ALGORITHM` deliberately invalidates all sessions.
