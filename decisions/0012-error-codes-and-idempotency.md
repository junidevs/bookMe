# 0012. Booking error codes and idempotency

**Status:** accepted, 2026-12

**Context:** the client has to tell "someone has taken the slot" apart from "this slot does not exist" and safely retry a booking after a dropped connection.

**Decision:**

- 409 `slot_taken` when the database excludes it.
- 422 `slot_unavailable` for a slot outside the grid or in the past.
- The `Idempotency-Key` header: a retry with the same key and the same data returns the same visit. The same key with different data gives 422 `idempotency_conflict`.
- The codes were added to the contract.

**Why:** the widget shows the right message. A retry after a timeout does not create a second visit or a false `slot_taken`.

**Rejected:** 400 for everything, because the widget would not know what to tell the client.

**Consequences:** idempotency keys are stored in the database together with the booking.
