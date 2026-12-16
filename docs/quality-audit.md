# Audyt jakości kodu i testów

Stan z 16 grudnia 2026. Uzupełnienie `docs/security-audit.md`: tam bezpieczeństwo, tu jakość kodu, testy, CI i wydajność (szczegóły wydajności w `docs/performance.md`).

## Wynik w skrócie

- **Kod jest spójny i ściśle typowany.** Nie ma `any`, `@ts-ignore`, asercji `!.` ani komentarzy TODO. Lint działa z `--deny-warnings`.
- **Testy obejmują każdą warstwę**, od logiki po system na klastrze. Wszystkie przechodzą (tabela niżej).
- **Audyt znalazł i naprawił:**
  - prawdziwy błąd w Safari na telefonie;
  - błąd, przez który lokalny serwer plików padał od złego URL;
  - dwie nieużywane zależności;
  - rozjechane formatowanie;
  - brak testów jednostkowych logiki strony.
- **Zostają słabsze miejsca:** brak pomiaru pokrycia, panel testowany tylko przez e2e, 3D sprawdzane tylko w Chromium z programowym WebGL i kilka dużych plików.

## Uruchomione testy

Lokalnie na Windows 11 i Node 24.21, 16 grudnia 2026, po zmianach z audytu:

| Komenda                                                          | Co sprawdza                                                                | Wynik                                          |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| `pnpm check`                                                     | format, lint, typy wszystkich paczek, testy jednostkowe i skryptów         | 20/20 zadań                                    |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser` | widgety, loader i design system w prawdziwych przeglądarkach z MSW         | 99/99 (33 testy × 3 silniki)                   |
| `TEST_DATABASE_URL=… pnpm test:integration`                      | API na prawdziwym Postgresie 18.7                                          | 52/52, razem z jednostkowymi API 61/61         |
| `TEST_DATABASE_URL=… pnpm coverage`                              | pokrycie każdej części z progami                                           | 13/13 części powyżej progu                     |
| `pnpm build && pnpm test:e2e`                                    | cały system w 5 projektach (Chromium, Firefox, WebKit, Pixel 7, iPhone 15) | 124 zaliczone, 31 pominiętych celowo, 0 błędów |
| `pnpm budgets`                                                   | rozmiary po gzip                                                           | wszystkie w budżecie                           |
| `actionlint` 1.7.12                                              | składnia workflowów                                                        | bez uwag                                       |

Ten sam `pnpm check` (20/20) i testy integracyjne API (52/52) przeszły też na **Node 26.15.0 w Linuksie**: w kontenerze `node:26.15.0-slim` na czystej kopii repo, z instalacją od zera.

Pominięte testy e2e to te, które z założenia działają w jednym projekcie:

- scena 3D i wydajność: tylko Chromium, bo tylko tam jest programowy WebGL;
- zarządzanie zespołem: tylko Chromium, bo zmienia wspólne dane;
- test układu 1280 × 900: tylko komputer.

**Regresja.** Pełny przebieg tych komend to test regresyjny. Każdy błąd naprawiony w projekcie ma test, który go odtwarza. Przykłady: `.ics` z ukośnikiem, utrata kolorów na cudzej stronie, kliknięty termin, który nie trafia do karty, przewijanie w Safari.

## Liczby

Linie kodu bez testów i z testami. Przypadki testowe liczone w plikach `*.test.ts` i `*.spec.ts`, bez mnożenia przez przeglądarki.

| Część          | Kod  | Testy   | Uwagi                                               |
| -------------- | ---- | ------- | --------------------------------------------------- |
| `apps/api`     | 2241 | 1126    | najlepiej pokryte, bo tu są zabezpieczenia          |
| `apps/web`     | 2519 | ok. 240 | scena i logika strony w `node --test`, reszta w e2e |
| `apps/panel`   | 514  | 20      | tylko test CSP; zachowanie w e2e                    |
| `apps/dev-idp` | 257  | 36      |                                                     |
| `modules/*`    | 1033 | 538     | testy w przeglądarce z MSW                          |
| `packages/*`   | 2111 | 303     |                                                     |
| `scripts`      | 1546 | 268     |                                                     |
| `e2e`          |      | 435     |                                                     |
| **Razem**      |      |         | **199 przypadków**                                  |

Największe pliki:

- `apps/web/src/scene/salon.ts`: 635 linii;
- `scripts/start.ts`: 471;
- `apps/web/src/scene/index.ts`: 427;
- `apps/api/test/integration/auth.test.ts`: 358.

## Przegląd statyczny

| Sprawdzenie                             | Wynik                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `strict` w każdym `tsconfig`            | tak                                                                                       |
| `any`, `@ts-ignore`, `@ts-expect-error` | 0                                                                                         |
| asercje non-null `!.` w kodzie          | 0                                                                                         |
| wyłączenia lintera w kodzie             | 1: `apps/api/src/app.ts:2`, import `reflect-metadata` dla efektu ubocznego, z komentarzem |
| TODO, FIXME                             | 0                                                                                         |
| `console.log`                           | tylko w programach CLI (`migrate`, `seed`, `dev-idp`)                                     |
| SQL sklejany z tekstu (`sql.unsafe`)    | tylko runner migracji (stałe pliki z repo) i pomocnik testów                              |
| paczki spoza `catalog`                  | 0                                                                                         |
| nieużywane zależności                   | 2, usunięte (patrz niżej)                                                                 |

## Co audyt znalazł i co zrobiłem

| #   | Znalezisko                                                                                                                                                                                                               | Waga                                   | Co zrobione                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Safari na iPhonie:** po kliknięciu terminu z listy karta rezerwacji się nie przewijała. WebKit przerywa płynne przewijanie, gdy kalendarz zmienia wysokość, więc klient widział listę zamiast karty.                   | wysoka, dotyczy dużej części telefonów | Poprawka w `apps/web/src/site/events.ts`: jeśli po 800 ms karta nadal jest poza ekranem, strona skacze do niej. Nowy projekt e2e `iphone` (WebKit, iPhone 15) lokalnie i w CI. Test jednostkowy odtwarza przerwane przewijanie. |
| 2   | Logika strony (`requestChoice`, `stationOf`, `minutesIn`) nie miała testów jednostkowych                                                                                                                                 | średnia                                | `apps/web/src/site/events.test.ts`: 7 testów, w tym kolejność zdarzeń, przewijanie, `prefers-reduced-motion` i zmiana czasu na letni                                                                                            |
| 3   | `pnpm check` nie przechodził przez format trzech plików                                                                                                                                                                  | średnia, bo CI by stanęło              | sformatowane                                                                                                                                                                                                                    |
| 4   | Nieużywane zależności: `msw` w `widget-kit` i `@sentry/nuxt` w panelu                                                                                                                                                    | niska                                  | usunięte; Sentry w panelu zostaje opisaną luką                                                                                                                                                                                  |
| 5   | Testy komponentów szły tylko w Chromium                                                                                                                                                                                  | średnia                                | wszystkie trzy silniki w CI ([decyzja 0025](../decisions/0025-testy-komponentow-w-trzech-przegladarkach.md))                                                                                                                    |
| 6   | Brak budżetów rozmiaru i testu, że three.js nie blokuje rezerwacji                                                                                                                                                       | średnia                                | `pnpm budgets` i `e2e/tests/perf.spec.ts` ([0024](../decisions/0024-budzety-rozmiaru-i-testy-wydajnosci.md))                                                                                                                    |
| 7   | Test czasu klatki przechodzi zawsze (pełna albo obniżona jakość), więc nie wykryje rozrostu sceny                                                                                                                        | średnia                                | budżet rysowania z `renderer.info` ([0026](../decisions/0026-budzet-rysowania-sceny.md))                                                                                                                                        |
| 8   | e2e czekało na `check` na trzech systemach                                                                                                                                                                               | niska                                  | e2e startuje od razu                                                                                                                                                                                                            |
| 9   | `scripts/static-server.ts`: zapytanie ze złym kodowaniem (`/mfe/%E0`) rzucało `URIError` w obsłudze żądania i zatrzymywało serwer, którego używają `pnpm dev` i e2e. Produkcji nie dotyczy, bo moduły serwuje tam nginx. | średnia                                | `safeJoin` zwraca wtedy `null` (404); nowy test w `static-server.test.ts`                                                                                                                                                       |

## Pokrycie testami

`pnpm coverage` (`scripts/coverage.ts`, [decyzja 0030](../decisions/0030-pokrycie-testami-z-progami.md)) mierzy każdą część i zatrzymuje CI, gdy linie albo gałęzie spadną poniżej progu. Progi to wynik pomiaru zaokrąglony w dół do 5. Pomiar z 16.12.2026, API z bazą:

| Część                            | Linie %          | Gałęzie %        | Funkcje % | Próg (linie/gałęzie) |
| -------------------------------- | ---------------- | ---------------- | --------- | -------------------- |
| api (jednostkowe i integracyjne) | 88,8             | 73,0             | 89,3      | 85/70                |
| contracts                        | 92,0 (było 49,5) | 88,0 (było 29,6) | 71,7      | 90/85                |
| i18n                             | 88,9             | 62,2             | 88,2      | 85/60                |
| ui                               | 94,9 (było 84,7) | 61,3 (było 48,4) | 94,7      | 90/60                |
| widget-kit                       | 92,5             | 61,5             | 85,7      | 90/60                |
| loader                           | 86,5             | 74,1             | 85,7      | 85/70                |
| calendar                         | 93,4             | 77,5             | 93,9      | 90/75                |
| booking-form                     | 100 (było 82,9)  | 65,7 (było 54,3) | 96,2      | 95/65                |
| reviews                          | 100              | 100              | 93,3      | 95/95                |
| web (logika strony i sceny)      | 78,2             | 85,7             | 66,7      | 75/85                |
| panel (logika)                   | 88,5             | 95,7             | 100       | 85/95                |
| dev-idp                          | 42,4             | 60,0             | 33,3      | 40/60                |
| scripts                          | 49,0             | 82,7             | 45,5      | 45/80                |

Niskie liczby są wyjaśnione:

- **`scripts`:** nie są pokryte funkcje `main`, które sterują Dockerem i klastrem (`start.ts`, `dev.ts`, `db-backup.ts`). Działają w całości w jobie „Images on k3d” i przy każdym e2e.
- **`dev-idp`:** to serwer logowania tylko do pracy lokalnej, testowany przez e2e logowania.
- **`web`:** `sceneAllowed`, `hasWebGL` i `sentry.ts` potrzebują przeglądarki. Sprawdzają je `perf.spec.ts` i „booking works without WebGL”.

Co dopisałem po pierwszym pomiarze:

- **`packages/contracts/test/client.test.ts`** (11 testów): klient API, z którego korzystają wszystkie widgety.
  - GET jest ponawiany po 5xx i błędzie sieci, POST nigdy, żeby rezerwacja nie powstała dwa razy. Test mutacyjny potwierdził, że złamanie tej reguły kończy się czerwonym testem.
  - `Retry-After` działa, z limitem 10 s.
  - Backoff ma pełny jitter.
  - Kody błędów z kontraktu przechodzą dalej, a nieznane albo nieczytelne zamieniają się na `internal`.
  - Odpowiedź niezgodna ze schematem kończy się `invalid_response`.
  - Nazwy i identyfikatory są escapowane, więc wartość nie trafi do innego endpointu.
  - Ciasteczka idą tylko na życzenie (`credentials`).
- **`modules/booking-form/test/ics.test.ts`** i test pobrania pliku `.ics` w widgecie: escapowanie RFC 5545, CRLF, czas UTC, „Umów kolejną wizytę”.
- **Testy `<bookme-chip>` i `<bookme-field>`**: oba elementy nie są nigdzie używane, ale są publiczne, więc zostają ([decyzja 0032](../decisions/0032-elementy-design-systemu-sa-publiczne.md)).
- **Logika panelu w `apps/panel/app/lib/agenda.ts`** z testami ([decyzja 0031](../decisions/0031-logika-panelu-poza-komponentami.md)).

## Co zostaje (zalecenia)

| Zalecenie                                       | Stan                                                                                                                                                                                                                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pomiar pokrycia API i widgetów                  | **zrobione**: `pnpm coverage` z progami, job „Test coverage” w CI                                                                                                                                                                                                          |
| Testy panelu poza pełnym systemem               | **zrobione**: logika w `lib/agenda.ts` z `node --test` i stany interfejsu w `e2e/tests/panel-states.spec.ts` z udawanym API (`page.route`), we wszystkich 5 projektach. Testy samych komponentów Vue wymagałyby `@vue/test-utils` lub `@vitejs/plugin-vue` spoza katalogu. |
| Podział `scene/salon.ts`                        | **zrobione**: `salon.ts` (334 linie, układ sali, ściana, światła) i `furniture.ts` (339, poszczególne elementy). Obrazy sceny przed i po podziale są identyczne co do bajtu (SHA-256).                                                                                     |
| Sentry w panelu                                 | otwarte, czeka na konto Sentry                                                                                                                                                                                                                                             |
| 3D w Firefoksie i Safari na prawdziwym sprzęcie | otwarte, ręcznie przed wydaniem                                                                                                                                                                                                                                            |
| Testy mutacyjne dla `apps/api` (np. Stryker)    | otwarte, nowa paczka. Jeden ręczny test mutacyjny klienta API wykonany.                                                                                                                                                                                                    |

## CI: co testuje i gdzie

| Job                        | Linux | Windows | macOS | Przeglądarki                                  | Co daje                                                                                                 |
| -------------------------- | ----- | ------- | ----- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Names and pinned actions   | tak   |         |       |                                               | konwencja nazw, akcje przypięte do SHA                                                                  |
| Build, types and tests     | tak   | tak     | tak   |                                               | lint, format, typy, testy jednostkowe i skryptów, build; budżety rozmiaru na Linuksie                   |
| Components in browsers     | tak   |         |       | Chromium, Firefox, WebKit                     | widgety, loader i design system z MSW                                                                   |
| API on Postgres            | tak   |         |       |                                               | API, zabezpieczenia, IDOR, limity, idempotencja, zespół                                                 |
| End to end (5 projektów)   | tak   |         |       | Chromium, Firefox, WebKit, Pixel 7, iPhone 15 | rezerwacja, panel, cudza strona, axe w jasnym i ciemnym trybie, 3D i wydajność w Chromium               |
| Images on k3d              | tak   |         |       | Chromium, Pixel 7                             | obrazy, manifesty, migracje, dane zostają po drugim `pnpm start`                                        |
| Test coverage              | tak   |         |       | Chromium                                      | pokrycie każdej części z progami (`pnpm coverage`), tabela w podsumowaniu przebiegu                     |
| security (osobny workflow) | tak   |         |       |                                               | CodeQL, przegląd nowych zależności, `pnpm audit`, gitleaks, Trivy na obrazach; co tydzień też bez zmian |
| release                    | tak   |         |       |                                               | obrazy amd64 i arm64 (Graviton) tylko dla wydanych części                                               |

### Czy CI testuje to, co najważniejsze

- **Tak:**
  - rezerwacja od początku do końca we wszystkich silnikach i na obu typach telefonów;
  - podwójna rezerwacja i limity na prawdziwym Postgresie;
  - autoryzacja panelu (IDOR, cudzy salon, pracownik kontra właściciel);
  - widgety na cudzej stronie;
  - rezerwacja bez WebGL;
  - dostępność;
  - działanie po wdrożeniu na Kubernetesie.
- **Słabiej:**
  - Windows i macOS sprawdzają tylko build i testy bez przeglądarki. Runnery macOS nie mają Dockera, a Windows nie uruchamia kontenerów Linuksa, więc Postgres, e2e i `pnpm start` działają w CI tylko na Linuksie. `pnpm start` na Windows sprawdziłem ręcznie na tym komputerze.
  - WebKit w Playwright to nie Safari: brakuje m.in. zabezpieczeń prywatności Safari (ITP) i prawdziwego iOS. Przed wydaniem warto raz przejść rezerwację na iPhonie.
  - 3D sprawdza tylko Chromium z programowym WebGL, bez prawdziwego GPU.

## Czego nie sprawdziłem

- Żaden workflow nie był uruchomiony na GitHubie. actionlint sprawdza tylko składnię i wyrażenia.
- Node 26 poza kontenerem: lokalnie jest Node 24.21. Testy na Node 26.15.0 przeszły w kontenerze z Linuksem.
- Linux i macOS jako komputer dewelopera: skrypty mają gałęzie dla nich, ale uruchamiałem je tylko na Windows.
