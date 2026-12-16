# 0014. Strona renderowana na żądanie, panel statyczny

**Status:** przyjęta, 2026-12

**Kontekst:** CSP z nonce wymaga renderowania na każde żądanie. Panel pokazuje dane wyłącznie po zalogowaniu.

**Decyzja:**

- Strona (Next) renderuje się dynamicznie, a `proxy.ts` daje nonce i `x-request-id`.
- Panel (Nuxt) to statyczna SPA. Dwa skrypty inline, które wstawia Nuxt, dostają w CSP skróty SHA-256 liczone po buildzie.

**Po co:** ścisła CSP bez `unsafe-inline` na obu. Panel nie potrzebuje serwera Node, wystarcza nginx.

**Odrzucone:** statyczna strona z `unsafe-inline`, bo słabsza ochrona przed XSS; SSR panelu, bo dodatkowy serwer bez korzyści.

**Skutki:** strony nie da się trzymać w samym CDN. Na AWS stoi za ALB.
