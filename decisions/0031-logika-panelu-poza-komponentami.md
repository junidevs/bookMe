# 0031. Logika panelu poza komponentami, stany panelu w e2e z udawanym API

**Status:** przyjęta, 2026-12

**Kontekst:** panel miał testy tylko w e2e na pełnym systemie. Testy komponentów Vue wymagałyby `@vitejs/plugin-vue` albo `@vue/test-utils`, a tych paczek nie ma w katalogu. Niektórych stanów zdrowy backend prawie nigdy nie pokazuje: błąd 500 po ponowieniach, ucięta lista, wygasła sesja przy odwoływaniu, odmowy zaproszeń.

**Decyzja:**

- Logika bez Vue trafiła do `apps/panel/app/lib/agenda.ts` z testami `node --test`:
  - `groupByDay`: grupowanie po dniu w strefie salonu;
  - `teamProblem`: błąd API → komunikat albo powrót do logowania.
- `e2e/tests/panel-states.spec.ts` odpowiada na `/api/*` w przeglądarce (`page.route`). Te stany są więc testowane we wszystkich pięciu projektach, bez danych w bazie, także na klastrze.

**Po co:** panel jest testowany na trzech poziomach (logika, stany interfejsu, cały system) bez nowych paczek.

**Odrzucone:**

- `@vue/test-utils` z `@vitejs/plugin-vue`: dwie nowe paczki dla 400 linii panelu.
- Wywoływanie błędów na prawdziwym API (np. zatrzymanie bazy w trakcie testu): wolne i kruche.

**Skutki:** testy z udawanym API muszą trzymać się schematów z `packages/contracts`. Jeśli odpowiedź się zmieni, a test nie, klient odrzuci ją jako `invalid_response` i test to pokaże.
