# 0025. Testy komponentów w Chromium, Firefoksie i WebKicie

**Status:** przyjęta, 2026-12

**Kontekst:** widgety działają na cudzych stronach w każdej przeglądarce, a testy komponentów szły tylko w Chromium.

**Decyzja:** `BOOKME_TEST_BROWSERS` wybiera przeglądarki dla Vitest w trybie przeglądarki. Lokalnie domyślnie jest Chromium, w CI wszystkie trzy.

**Po co:** różnice silników (shadow DOM, `light-dark()`, formularze, `Intl`) wychodzą na poziomie komponentu, szybciej niż w e2e.

**Skutki:** job „Components in browsers” trwa dłużej. Lokalnie pełny przebieg to `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser`.
