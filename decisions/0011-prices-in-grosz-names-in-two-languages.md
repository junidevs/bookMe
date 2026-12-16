# 0011. Prices in grosz, service names in two languages

**Status:** accepted, 2026-12

**Context:** floating-point numbers lose grosz, and the site works in Polish and English.

**Decision:** prices are `priceMinor` (an integer in grosz) plus a currency. Service names take the form `name.pl` and `name.en`.

**Why:** exact amounts and formatting with `Intl.NumberFormat` on the client side. Translating a name does not need a second request.

**Consequences:** a new language means a new field in the contract. Adding fields is allowed.
