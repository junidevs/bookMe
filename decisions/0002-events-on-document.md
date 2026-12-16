# 0002. Modules talk through events on `document`

**Status:** accepted, 2026-12

**Context:** the calendar, the form, the 3D scene and the site have to work together, and modules must not import each other.

**Decision:** `bookme:*` events with types in `packages/contracts` (`BookingEventMap`). The last event of each type is remembered, and a module loaded later receives the one it missed. The calendar sends `bookme:choice-changed`, and the site replies with `bookme:choice-requested`. Confirming a slot is `bookme:slot-selected`.

**Consequences:** the events are a public API: fields and types may be added, but must not be changed or removed.
