# 0004. The database blocks double booking

**Status:** accepted, 2026-12

**Context:** two simultaneous bookings of the same slot must end in a single visit, even with several API instances.

**Decision:** the constraint `exclude using gist (business_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed')` with the `btree_gist` extension. A violation is turned into 409 `slot_taken`. `Idempotency-Key` makes a retried request return the same visit.

**Consequences:** no locks in the code. RDS for PostgreSQL 18 has `btree_gist`. An integration test sends parallel bookings and expects exactly one to succeed.
