# 0028. Testy e2e także na iPhonie (WebKit)

**Status:** przyjęta, 2026-12

**Kontekst:** telefon w e2e to był tylko Pixel 7 (Chromium). W Polsce dużą część telefonów stanowią iPhone'y, a tam każda przeglądarka to WebKit. Pierwszy przebieg na iPhonie od razu znalazł błąd: Safari przerywa płynne przewijanie do karty rezerwacji.

**Decyzja:** w `e2e/playwright.config.ts` jest projekt `iphone` (`devices['iPhone 15']`, WebKit), lokalnie i w macierzy CI. `apps/web/src/site/events.ts` sprawdza po 800 ms, czy karta jest na ekranie, i jeśli nie, skacze do niej bez animacji.

**Po co:** błędy układu i zachowania na iOS wychodzą przed wydaniem, a nie w zgłoszeniach klientów.

**Odrzucone:**

- Tylko desktopowy WebKit: ma inny układ (karta jest od razu na ekranie), więc tego błędu nie widział.
- Prawdziwe iPhone'y w chmurze testowej (BrowserStack itp.): płatna usługa i konto.

**Skutki:** w CI jest jeden job e2e więcej. WebKit w Playwright to nie Safari na iOS, więc przed wydaniem warto raz przejść rezerwację na prawdziwym telefonie.
