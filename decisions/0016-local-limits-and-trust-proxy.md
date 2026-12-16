# 0016. Looser limits locally, `TRUST_PROXY` only for the ingress

**Status:** accepted, 2026-12

**Context:** behind the k3d load balancer, all browsers on a laptop have one address, and e2e in four projects went over the limit.

**Decision:**

- Locally the limit is 1200 requests and 120 bookings or logins per minute. Production has 120 and 10.
- The strict limit is set by `RATE_LIMIT_STRICT_PER_MINUTE`.
- `X-Forwarded-For` counts only from addresses in `TRUST_PROXY` (in k3s, the pod network `10.42.0.0/16`).

**Why:** the tests do not get 429. A client cannot get round the limit by adding the header itself.

**Rejected:** a hop count (`trustProxy: 1`), because then all clients share one limit.

**Consequences:** the default limits are checked by the integration tests, not by e2e. In production `TRUST_PROXY` has to be narrowed to the ALB subnet.
