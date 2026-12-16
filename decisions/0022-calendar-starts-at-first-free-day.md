# 0022. The calendar starts at the first free day

**Status:** accepted, 2026-12

**Context:** in the evening or on a Sunday, today has no free slots, and the calendar showed "Wybierz inny dzień" ("Choose another day").

**Decision:**

- When the automatically opened day has no free slots, the calendar queries `slots/next?limit=1` and moves to that day, including in the following week.
- It does not do this when the customer chose the day (clicking a day, the week arrows, `bookme:choice-requested` with a time).
- An error from this query leaves today selected.

**Why:** the customer immediately sees a time to choose. There is no need to click through the days one by one.

**Rejected:** always starting at the first free day. A customer who chose a day should see it, even when it is full.

**Consequences:** one extra query, only when today is full. The tests are in `modules/calendar/test/calendar.test.ts`.
