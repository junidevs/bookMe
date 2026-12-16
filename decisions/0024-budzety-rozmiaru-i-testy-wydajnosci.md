# 0024. Budżety rozmiaru i testy wydajności w CI

**Status:** przyjęta, 2026-12

**Kontekst:** widgety trafiają na cudze strony, a scena 3D ma limit 154 KB. Bez pomiaru rozmiar rośnie niezauważony.

**Decyzja:**

- `pnpm budgets` (`scripts/check-budgets.ts`) sprawdza rozmiar po gzip każdego modułu, `ui` i chunka three.js ze sceną. Działa w CI po buildzie.
- `e2e/tests/perf.spec.ts` mierzy w przeglądarce cały JS potrzebny do rezerwacji, gzip liczony w stronie przez `CompressionStream`. Sprawdza też, że three.js pobiera się raz, po `load`, a nie przy `prefers-reduced-motion` ani bez WebGL.

**Po co:** regresja rozmiaru albo przypadkowy statyczny import three.js zatrzymuje PR.

**Odrzucone:** Lighthouse CI (nowa paczka spoza katalogu, wyniki zależne od maszyny); rozmiar z nagłówka `Content-Length` (lokalny serwer nie kompresuje, więc wynik zależał od serwera).

**Skutki:** budżety mają zapas 10–15%. Podniesienie limitu to świadoma zmiana w jednym pliku.
