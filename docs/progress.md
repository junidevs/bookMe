# Postęp

Dziennik pracy nad bookMe. Każdy etap z `docs/plan.md` ma tu wpis: co zrobione, jakie komendy przeszły, jakie decyzje zapadły i czego nie udało się sprawdzić.

## Środowisko pracy

- Folder był pusty, więc projekt powstał od zera (nie było starszego mini-booking do przeniesienia).
- Na komputerze jest Node 24.21.0, a plan wymaga Node 26.15.0. Pobranie przenośnego Node 26 do `.tools/` zostało zablokowane przez uprawnienia sesji, a globalnej instalacji nie robiłem. Dlatego:
  - `package.json` wymaga `node >=26.15.0` i `pnpm-workspace.yaml` ma `engineStrict: true`, zgodnie z planem;
  - lokalnie uruchamiam pnpm z `pnpm_config_engine_strict=false`, a Node 24 też uruchamia pliki `.ts` bez kompilacji;
  - obrazy Dockera używają Node 26.15.0, więc klaster działa na właściwej wersji.
  - **Do zrobienia przez Ciebie:** `nvm install 26.15.0 && nvm use 26.15.0`, potem zwykłe `pnpm install`.

## Etap 1: Fundament

Zrobione:

- pnpm workspace z katalogiem wersji przepisanym bez zmian z planu, Turborepo, wspólne tsconfigi (`packages/tsconfig`: `base`, `dom`, `node`), oxlint, oxfmt, husky.
- `scripts/check-names.ts`: commit i tytuł PR `typ(scope): opis`, branch `typ/slowa-z-myslnikami`. Hooki: `commit-msg` (commit), `pre-commit` (oxlint i oxfmt), `pre-push` (branch).
- `packages/contracts`: schematy w `zod/mini` z `jitless`, zdarzenia na `document` z odtwarzaniem ostatniego zdarzenia, klient API z ponowieniami tylko dla GET, czas strefy salonu, dane demo, udawane API w MSW pod `/mocks`.
- `packages/i18n`: teksty pl i en (brak klucza w en to błąd typów), formaty ceny, czasu trwania, godzin i dni.

Decyzje:

- Wewnętrzne paczki eksportują źródła `.ts`; importy względne mają rozszerzenie `.ts`, bo Node uruchamia je bez kompilacji, a bundlery to rozumieją (`allowImportingTsExtensions`).
- Schematy są pisane raz, w `zod/mini`. API przyjmuje je przez Standard Schema, więc nie ma drugiej kopii w pełnym Zod.
- Nieznane pola w `POST /bookings` są odrzucane po cichu (`z.object` je usuwa), więc nie trafią do bazy, a starsze widgety nie dostaną 400 po dodaniu pola.
- Dodałem `GET /api/v1/businesses/:slug/slots/next?limit=3` dla listy „Najbliższe wolne terminy” (plan pozwala dodawać do API).
- Dodatkowe scope'y bez folderu: `deps` (Dependabot), `release` (release-please), `repo` (pliki w katalogu głównym).
- Ceny są w groszach (`priceMinor`), nazwy usług w obu językach (`name.pl`, `name.en`).

## Etap 2: API i dane

Zrobione:

- `apps/api`: NestJS 12.6.3 w ESM na Fastify, moduły `businesses`, `bookings`, `reviews`, `auth`, `panel`, `health`, `database`. Budowane przez Vite 8 w trybie SSR (`oxc.decorator.legacy`), wejścia `main`, `migrate`, `seed`.
- Walidacja wyłącznie schematami z `@bookme/contracts` (`@Body({ schema })`, `@Param`, `@Query`) i globalny `StandardSchemaValidationPipe`. Jeden globalny filtr zamienia błędy na `{ "error": kod }`.
- Migracje w SQL (`src/database/migrations.ts`) pod blokadą doradczą. Podwójną rezerwację blokuje `exclude using gist` z `btree_gist`.
- Seed: Studio Fala, trzy usługi, godziny, cztery opinie, rezerwacje demo na 7 dni (`demo = true`). Ponowny seed podmienia tylko rezerwacje demo.
- Logowanie OIDC z PKCE, `state` i `nonce` przez `openid-client` 6. Sekrety przepływu leżą w bazie pod skrótem ciasteczka `bookme_flow`. Sesja to losowy token w ciasteczku `HttpOnly; SameSite=Lax` (na HTTPS `__Host-` i `Secure`), w bazie tylko SHA-256. Salon przypina się do konta przy pierwszym logowaniu potwierdzonym e-mailem, potem liczy się `sub`.
- Globalny guard (domyślnie odmowa, `@Public()` dla publicznych tras), limit żądań `@nestjs/throttler` z licznikiem w Postgresie (`insert … on conflict do update`), `trustProxy` z listą adresów ingressa.
- `apps/dev-idp`: `oidc-provider` 9 z własnym ekranem logowania po polsku (login `anna`, dowolne hasło), odmawia startu, gdy issuer nie jest na localhost albo `BOOKME_ENV=production`.

Komendy, które przeszły:

- `pnpm check` (lint, format, typy, testy jednostkowe).
- `TEST_DATABASE_URL=postgres://booking:booking@localhost:5432/booking_test pnpm --filter @bookme/api test:integration`: 38 testów na Postgresie 18.7, w tym puste ciało → 400, sześć równoczesnych rezerwacji tego samego terminu → jedna 201 i pięć 409, idempotencja, pełne logowanie OIDC przez dev-idp, izolacja salonów, wygasłe i unieważnione sesje, 429 z `Retry-After` także przy dwóch instancjach API i podrobionym `X-Forwarded-For`.

Decyzje:

- Fastify nie jest zależnością API (nie ma go na liście paczek), więc typy żądania i odpowiedzi są zapisane lokalnie w `src/common/http.ts`.
- `@Headers()` w NestJS nie przyjmuje `schema`, więc nagłówek `Idempotency-Key` sprawdza kontroler tym samym schematem z kontraktów.
- Zły termin (nie na siatce albo w przeszłości) to 422 `slot_unavailable`; ten sam klucz idempotencji z innymi danymi to 422 `idempotency_conflict`. Oba kody są nowe w kontrakcie.
- Podwójna rezerwacja jest blokowana dla całego salonu (jedno stanowisko naraz), dokładnie jak w regule z planu.
- Sentry 11 nie ma już `sendDefaultPii`; zamiast tego `dataCollection` wyłącza dane osobowe, ciasteczka, nagłówki, ciała i zapytania.
- Reguła oxlint `no-unused-private-class-members` jest wyłączona, bo myli się przy polach używanych w szablonach `this.sql\`…\``.
- Commit etapu 1 czeka na podpis GPG (w repo jest `commit.gpgsign=true`), a hasła do klucza nie mam. Nie omijam podpisu, więc commity powstaną, gdy wpiszesz hasło.

## Etap 3: design system, loader i widgety

Zrobione:

- `packages/ui` (Lit): tokeny z `light-dark()`, przyciski, kafelki, pigułki, pola, gwiazdki, ikony SVG. `--bookme-accent` nadpisuje akcent, `--bookme-radius` pigułki i pola.
- `packages/widget-kit`: `defineWidget(tag, mount)` tworzy custom element z shadow DOM, atrybutami `business`, `lang` i `api`, stylami przez `adoptedStyleSheets` (bez `<style>`, więc CSP strony ich nie blokuje) i granicą błędu z „Spróbuj ponownie”. Pod `/build` wspólna konfiguracja Vite (cele chrome123, firefox120, safari17.5 także dla CSS) i manifest z SHA-384.
- `modules/loader`: wczytuje `ui` raz, potem moduł, gdy element zbliża się do ekranu (600 px przed ekranem albo od razu przy `loading="eager"`). Plik ładuje natywne SRI (`<script type="module" integrity>`); przy złej sumie moduł nie rusza, a w miejscu widgetu jest komunikat i ponowienie.
- `modules/calendar` (Solid), `modules/booking-form` (Angular 22, zoneless), `modules/reviews` (Svelte 5).
- `examples/embed`: cudza strona z akcentem śliwkowym, `--bookme-radius: 4px` i krojem Georgia.

Komendy, które przeszły:

- `pnpm check`.
- `pnpm test:browser`: 24 testy w Chromium (ui 5, widget-kit 2, loader 4, calendar 7, booking-form 5, reviews 1).
- Ręcznie w Playwright na `examples/embed`: przycisk ma tło `rgb(122, 36, 87)` (akcent strony), zaokrąglenie 4 px i krój Georgia; rezerwacja przechodzi, konsola bez błędów.

Decyzje:

- Angular: sygnałowe `input()` nie działają przy `createComponent` bez kompilacji AOT szablonu hosta (NG0950), więc konfiguracja idzie przez `InjectionToken`. `ViewEncapsulation.None`, bo style dodaje widget-kit do shadow root. Budowanie przez `@angular/build:application` (Angular CLI), potem manifest.
- `ui` importuje konfigurację z `widget-kit/build` ścieżką względną, żeby nie było cyklu paczek w Turbo.
- Na tym komputerze port 8080 zajmuje inny program (AgentService), a 3001 i 4000 inny projekt w Dockerze. Port bramy ustawia `BOOKME_PORT` (domyślnie 8080), a porty `pnpm dev` to 3100–3104. Sprawdzałem na 18080 i 18081.
- Escapowanie w pliku `.ics` naprawione (wcześniej `\` nie było escapowane).

## Etap 4: strona i panel bez 3D

Zrobione:

- `apps/web` (Next 16.5.1, React 19.3.1, `output: 'standalone'`): `/` po polsku, `/en` po angielsku (dwa główne layouty w grupach tras). Nagłówek ze znakiem z siedmiu kresek i zmianą języka, scena jako gładkie zielone tło (`#1d625e`), karta 448 px z trzema krokami (kalendarz, formularz, potwierdzenie; strona tylko przełącza `hidden` na podstawie zdarzeń), pasek z oceną, cytatem i godzinami, lista najbliższych terminów (klik wysyła `bookme:choice-requested` i w razie potrzeby `bookme:slot-cleared`), makieta z pinezkami jako przyciskami, opinie z widgetu.
- Dane tekstowe (salon, opinie, najbliższe terminy) renderuje serwer z `API_INTERNAL_URL`. Gdy API nie odpowiada, strona i tak się renderuje, a widgety wczytują dane same.
- CSP z nonce na każde żądanie (`src/proxy.ts`, Next 16 zamiast `middleware`): `script-src 'self' 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `base-uri 'none'`, plus `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS tylko po HTTPS. Tokeny strony idą w `<style nonce>`.
- `apps/panel` (Nuxt 4.7.1, `ssr: false`, `nuxt generate`, baza `/panel/`): logowanie przez `/api/auth/login`, agenda na 7 dni pogrupowana po dniach (lista, nie tabela), „Wcześniej”/„Później”, „Odwołaj” z potwierdzeniem, komunikat „Nie udało się zalogować.” po `?login=failed`, język z wyboru albo przeglądarki. Tokeny przez `adoptedStyleSheets` (bez stylów inline).
- `scripts/static-server.ts --prefix /panel/` serwuje panel pod prefiksem (lokalnie, zanim powstaną obrazy).
- Ikona w zaznaczonym kafelku dziedziczy kolor (`color: inherit` w `bookme-icon`); wcześniej była ciemna na ciemnozielonym tle. Test w `packages/ui`.

Komendy, które przeszły:

- `pnpm check` (17 zadań, w tym `tsc` strony i `vue-tsc` panelu), `next build`, `nuxt generate`.
- Ręcznie w Playwright przez bramę na 18080: rezerwacja ze strony na 1280 i 390 px (klik w termin z listy trafia do karty, „Dalej”, dane, potwierdzenie; termin znika z listy), logowanie `anna` przez dev-idp i odwołanie wizyty na 1280 (jasny) i 390 px (ciemny), bez przewijania w bok; konsola bez błędów (poza oczekiwanym 401 z `/api/auth/me` przed logowaniem). Zrzuty 390, 768 i 1280 px, jasny i ciemny, obejrzane.

Decyzje:

- Strona renderuje się dynamicznie, bo nonce CSP wymaga renderowania na żądanie.
- Panel jest statyczny (SPA): nie potrzebuje serwera, a dane i tak wymagają ciasteczka sesji. Nuxt wstawia dwa skrypty inline (`importmap` i `window.__NUXT__`); CSP panelu w obrazie dostanie ich skróty SHA-256 liczone po buildzie (etap 5).
- Sentry w stronie i panelu dołożę razem z błędami WebGL w etapie 6. Paczki są już w zależnościach.

Nie sprawdzone:

- `next dev` przez bramę (HMR po WebSocket): brama nie przekazuje jeszcze `upgrade`. Zrobię to w etapie 5 razem z `pnpm dev`.
- Testy e2e i axe dla strony i panelu powstaną w etapie 5 (pakiet `e2e`).

## Etap 5: jedna komenda

Zrobione:

- `scripts/start.ts` (tylko wbudowane moduły Node): sprawdza Dockera i porty (zanim cokolwiek pobierze), pobiera k3d 5.9.0 i kubectl 1.37.3 do `.tools/` i sprawdza SHA-256 wpisane w skrypcie dla Linuksa, macOS i Windows, buduje obrazy `docker buildx bake`, tworzy albo wznawia klaster k3d (`rancher/k3s:v1.37.3-k3s1`), wczytuje obrazy, wdraża `infra/k8s/local`, czeka na rollout, robi seed i sprawdza adresy. Własny kubeconfig w `.tools/kubeconfig`; `~/.kube/config` zostaje nietknięty. `--stop` i `--reset`.
- Porty: `BOOKME_PORT` (8080) i `BOOKME_EMBED_PORT` (8081). Klaster pamięta porty w `.tools/state.json`; inne porty wymagają `pnpm reset`.
- Obrazy mają tag z ID obrazu, więc zmieniony obraz dostaje nowy tag i Kubernetes go wdraża, a niezmieniony nie jest wczytywany drugi raz.
- `infra/docker/Dockerfile` z wspólnymi etapami `deps` (pnpm fetch) i `build` (jeden `turbo run build`), cele: `api`, `web`, `dev-idp` (Node 26.15.0 slim, bez npm, użytkownik 1000), `panel`, `embed` i `module` (nginx-unprivileged 1.31.7, użytkownik 101). Obrazy bazowe przypięte digestem. `infra/docker/docker-bake.hcl` buduje 10 obrazów.
- Kustomize: `infra/k8s/module` (szablon mikrofrontendu), `apps/*` (api, web, panel, ui, loader, calendar, booking-form, reviews), `base` (namespace z profilem `restricted`, ingress), `local` (Postgres 18.7 jako StatefulSet, dev-idp, cudza strona na NodePort 30081, jawne sekrety tylko lokalne), `production` (TLS na ingressie, sekrety spoza repo; do rozbudowy w P2). Każdy pod: `runAsNonRoot`, `readOnlyRootFilesystem`, `drop: [ALL]`, `seccompProfile: RuntimeDefault`, bez tokenu konta usługi.
- Migracje robi init container API (blokada doradcza chroni przed równoległymi podami). API ma dwie repliki.
- Nagłówki nginx: moduły z CORS `*`, CORP `cross-origin`, CSP `default-src 'none'`, `immutable` dla wersji i `no-cache` dla manifestów; panel z CSP ze skrótami SHA-256 dwóch skryptów inline Nuxta (`apps/panel/scripts/csp.ts`, liczone po każdym buildzie).
- `scripts/dev.ts` (`pnpm dev`): pisze `.env` (sekret klienta OIDC losowy, zachowany między uruchomieniami), stawia Postgresa w Dockerze (`bookme-postgres` z bazą `booking_test` do testów integracyjnych), migracje, seed, a potem API, stronę (`next dev`), panel (`nuxt dev`), moduły (`vite build --watch`), dev-idp, bramę i cudzą stronę. `--built` robi to samo z buildów produkcyjnych (dla `pnpm build && pnpm test:e2e`).
- Brama deweloperska przekazuje WebSocket (HMR Next i Nuxt) i nie pada, gdy przeglądarka zerwie połączenie.
- Pakiet `e2e` (Playwright i axe): rezerwacja z karty, termin z listy trafia do karty, „Dalej” widać na 1280 × 900, wersja angielska, rezerwacja bez WebGL, akcent, zaokrąglenie i krój cudzej strony (także zaznaczony kafelek), rezerwacja na cudzej stronie, logowanie i odwołanie wizyty bez przewijania w bok, nieudane logowanie, konto bez salonu, axe w jasnym i ciemnym trybie na stronie, w panelu i na ekranie logowania. Projekty: chromium, firefox, webkit i telefon (Pixel 7).

Komendy, które przeszły:

- `BOOKME_PORT=28080 BOOKME_EMBED_PORT=28081 pnpm start`: nowy klaster, drugie uruchomienie, `pnpm stop` i ponowny start. Rezerwacje zostają (38 rezerwacji spoza demo przed i po).
- Symulacja świeżego klonu: kopia plików z gita bez `node_modules`, `.tools` i buildów, `node scripts/start.ts` bez `pnpm install`: przeszło (na istniejącym klastrze; tworzenie klastra od zera sprawdziłem pierwszym uruchomieniem).
- `E2E_BASE_URL=http://localhost:28080 E2E_EMBED_URL=http://localhost:28081 pnpm test:e2e`: 63 testy w czterech projektach (jeden pominięty: układ tylko dla komputera).
- `pnpm build && BOOKME_PORT=18080 pnpm test:e2e` (system z `scripts/dev.ts --built`): 63 testy.
- `pnpm check` (19 zadań), `TEST_DATABASE_URL=… pnpm test:integration` (39 testów).
- `pnpm dev` na 18080: strona, panel, API, moduły, dev-idp, cudza strona; HMR Next i Nuxt przez bramę działa.

Decyzje:

- Na tym komputerze port 8080 jest zajęty, więc wszystko sprawdzałem na 28080/28081 (klaster) i 18080/18081 (dev). Skrypt przy zajętym 8080 mówi jednym zdaniem, co zrobić.
- `k3d image import` na Windows psuje ścieżki z literą dysku, a przy magazynie containerd w Docker Desktop indeksy wieloplatformowe nie dają się wczytać. Obrazy idą więc `docker save --platform linux/<arch>`, `docker cp` i `ctr -n k8s.io images import` prosto do węzła; potem skrypt sprawdza `crictl images`, bo k3d zgłaszał sukces mimo błędu.
- Wygenerowana nakładka leży w `.tools/k8s/`, bo wewnątrz `infra/k8s/local` Kustomize widzi cykl.
- Node nie usuwa typów z plików w `node_modules`; obraz dev-idp przenosi pakiety workspace (źródła `.ts`) poza `node_modules` i zostawia dowiązania.
- Za load balancerem k3d wszystkie przeglądarki na laptopie mają jeden adres. Lokalnie (`infra/k8s/local` i `pnpm dev`) limity to 1200 żądań i 120 rezerwacji/logowań na minutę zamiast 120 i 10, żeby e2e w czterech przeglądarkach nie dostawało 429. Limiter działa; domyślne wartości sprawdzają testy integracyjne, a produkcja ich nie zmienia. Ostry limit ustawia nowa zmienna `RATE_LIMIT_STRICT_PER_MINUTE` (test w `auth.test.ts`).
- `TRUST_PROXY` w klastrze to `10.42.0.0/16` (pody k3s, w tym Traefik). Traefik nadpisuje `X-Forwarded-For` z zewnątrz. Zawężenie do samego Traefika (NetworkPolicy) zostaje na P1.
- Panel pobiera do 200 wizyt tygodnia (maksimum API); przy 100 lista się ucinała po wielu odwołaniach.
- W `next dev` CSP pozwala na style inline, bo nakładka deweloperska Next dodaje `<style>` bez nonce. Produkcja ma nonce.
- `pnpm dev` na Windows zatrzymuje całe drzewa procesów (`taskkill /T`), bo sygnał dociera tylko do powłoki.

Nie sprawdzone:

- Linux i macOS (`start.ts` ma sumy i ścieżki dla nich, ale uruchomiłem go tylko na Windows).
- Node 26: lokalnie jest Node 24.21; obrazy używają Node 26.15.0.
- Prawdziwie świeży komputer bez obrazów w cache Dockera.

## Etap 6: scena 3D, makieta i obrazy zastępcze

Zrobione:

- `apps/web/src/scene/` (TypeScript, three.js 0.187.0, bez Reacta): `textures.ts` (lastryko z 1100 odłamków, udawane odbicie w lustrze), `salon.ts` (190 listew w `InstancedMesh` z falą `0.09·sin(1.15x + φ) + 0.05·sin(2.6x − 0.8)`, fotele, lustra w łuku ze świecącą ramką, półki z butelkami z `LatheGeometry`, nożyczki, wózek z trzema farbami i wzornik 12 kolorów, suszarka, rośliny z 22 liśćmi, lampy, niewidoczna fasada z łukami, która tylko rzuca cień), `lighting.ts` (słońce według godziny, czyste liczby, testy), `motion.ts` (tweeny o stałym czasie i tłumienie, testy), `index.ts` (`createSalonScene` z interfejsem z planu).
- Kamera według tabeli z planu, `setViewOffset` centruje fotel w miejscu wolnym od karty. Otwarcie strony: jeden przejazd do pierwszego stanowiska. Wybór usługi: przejazd i obrót fotela. Godzina: płynne światło i lampy po południu. Kursor: listwy wysuwają się do 0,24 m. Kliknięcie: obrót fotela. Rezerwacja: obrót wszystkich foteli i fala przez ścianę. Makieta: płyta 10,6 × 0,3 × 4,1, ściana 2,5 m, przezroczyste tło, obrót ±0,95 rad, uniesiony fotel przy wskazaniu usługi.
- Klatki tylko w ruchu (`canvas[data-scene]` = `moving`/`idle`), każdy ruch kończy się sam (najdłuższy tween 2,4 s, tłumienie poniżej 2 s).
- Strona: `SceneHost.tsx` (obraz stanowiska od razu, three.js przez `import()` po `load` i chwili bezczynności; bez tego przy `prefers-reduced-motion`, `saveData`, braku WebGL i po utracie kontekstu; błędy do Sentry), `SalonModel.tsx` (makieta startuje przy zbliżeniu do ekranu, pinezki to przyciski położone z `onFrame`, przeciąganie i dwa przyciski obrotu, wskazanie usługi na liście lub pinezki unosi fotel i pokazuje cenę), etykieta godziny nad fotelem.
- Sentry w przeglądarce: `src/site/sentry.ts` i `src/instrumentation-client.ts`, ładowane tylko, gdy serwer poda `SENTRY_DSN` (atrybut `data-sentry-dsn`); bez danych osobowych. CSP `connect-src` dopuszcza wtedy adres Sentry.
- `pnpm scene:images` (`apps/web/scripts/scene-images.ts`): serwuje scenę z usuniętymi typami (`stripTypeScriptTypes`) i three.js przez import map, robi zrzuty w Playwright i koduje je do WebP w przeglądarce: `public/salon/station-{1,2,3}.webp` (1600 × 724) i `model.webp` (1000 × 760, przezroczysty), oraz `src/site/model-pins.ts` (położenie pinezek na obrazie makiety).
- Testy e2e (`e2e/tests/scene.spec.ts`): scena wraca do spoczynku w 5 s po każdym ruchu i po odejściu kursora; obraz zastępczy zmienia się z usługą i three.js nie startuje przy reduced motion; czas CPU na klatkę przy 4× spowolnieniu (CDP); makieta obraca się przyciskami, a pinezka wybiera usługę. Test „rezerwacja bez WebGL” sprawdza też obraz zastępczy. Chromium w testach ma programowy WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader`).

Komendy, które przeszły:

- `pnpm check` (20 zadań, w tym nowe testy sceny w `@bookme/web`), `pnpm build`.
- e2e na `pnpm dev` (18080): chromium i telefon 38 testów, firefox i webkit (strona, scena, axe) 22 testy.
- `BOOKME_PORT=28080 BOOKME_EMBED_PORT=28081 pnpm start`, potem `E2E_BASE_URL=http://localhost:28080 pnpm test:e2e`: 72 testy, 8 pominiętych (WebGL tylko w Chromium, układy tylko dla komputera).
- Zrzuty obejrzane: 1280 jasny, 1280 ciemny (makieta), 768, 390 ciemny, scena przy każdej usłudze.

Decyzje:

- three.js ze sceną to osobny chunk: 151 KB po gzip (plan: 154 KB). Pobiera się dopiero po `load`.
- Budżet 8 ms: liczony jako czas JS jednej klatki (`render`). Sama, przy 4× spowolnieniu, scena ma średnio ok. 6,6 ms (najwolniejsza klatka 8–9 ms) w pełnej jakości. Żeby tyle osiągnąć: wszystkie materiały kompilowane na starcie (`renderer.compile`), cień rysowany ponownie tylko, gdy rusza się coś, co go rzuca (nie przy ruchu kamery), a statyczne siatki i każdy fotel scalone w jedną siatkę na materiał. Gdy średnia z ostatnich klatek przekroczy 8 ms, scena przechodzi na mapę cieni 1024 i rozdzielczość 1 (`data-quality="reduced"`). Przy czterech równoległych testach i klastrze na tym samym komputerze średnia rośnie i scena się obniża, czyli zabezpieczenie działa; test dopuszcza oba wyniki.
- Słońce: pozycje z planu to pozycje bezwzględne, cel światła (3.7, 0.4, −1.2). Fasada jest wysoka (16 m), a łuki sięgają 5,45 m, żeby słońce nie wpadało nad fasadą i żeby plamy w kształcie okien leżały na ścianie, nie tylko na podłodze. Plan nie podaje wysokości łuków.
- Makieta: przy proporcjach węższych niż 1,7:1 kąt 20° rośnie tak, żeby cała płyta mieściła się w szerokości. Lustra makiety są zmniejszone do 0,82, bo ściana ma 2,5 m.
- Fotele stoją tyłem do kamery, przodem do lustra, obrócone o 0,45 rad, żeby było widać skórę i przeszycia.
- Obraz zastępczy sceny: `object-position` 30% na komputerze i 76% na telefonie, żeby fotel stał tam, gdzie postawi go żywa scena.
- Widgety dostają `suppressHydrationWarning`: loader dopisuje im `data-state` przed hydratacją Reacta, co w `next dev` dawało ostrzeżenie.
- Podświetlenie stanowiska (lista, pinezka → makieta) to lokalna lista funkcji w `events.ts`, nie publiczne zdarzenie.

Nie sprawdzone:

- 3D na prawdziwym telefonie i na prawdziwym GPU (tylko SwiftShader w Chromium). WebGL w Firefoksie i WebKicie headless: tam testy sceny są pominięte, a strona pokazuje obraz albo scenę zależnie od silnika.
- Wysłanie błędu do Sentry (brak DSN; sprawdziłem tylko, że bez DSN nic się nie ładuje).
- Commity: nadal czekają na podpis GPG (pinentry), patrz etap 1. Zmiany są w indeksie, nic nie jest zacommitowane.

## Etap 7: CI/CD

Zrobione:

- `.github/workflows/ci.yml`: nazwy (tytuł PR, branch, każdy commit przez `scripts/check-names.ts`) i przypięte akcje; lint, format, typy i testy zmienionych paczek i tego, co od nich zależy (`turbo --filter=...[origin/<base>]`, na `main` wszystko) na Ubuntu, Windows i macOS; testy komponentów w przeglądarkach; testy integracyjne na Postgresie 18.7 (usługa); e2e w Chromium, Firefoksie, WebKicie i na telefonie (Chromium z programowym WebGL); na końcu `node scripts/start.ts` na k3d, e2e na klastrze i drugi start (dane zostają).
- `.github/workflows/release.yml`: release-please (`release-please-config.json`, `.release-please-manifest.json`) z osobną wersją, tagiem `część@wersja` i changelogiem dla każdej części; obrazy (`ghcr.io/<właściciel>/bookme/*`, z SBOM i provenance) tylko dla części wydanych w tym przebiegu (`scripts/release-targets.ts`, test).
- `.github/workflows/security.yml`: CodeQL (`security-extended`, JS/TS i workflowy), dependency review w PR, `pnpm audit --audit-level high`, gitleaks na całej historii (`.gitleaks.toml` dopuszcza tylko `infra/k8s/local/` i `docs/`), Trivy na wszystkich obrazach (HIGH i CRITICAL z poprawką). Co tydzień i na każdym PR.
- `.github/workflows/review.yml`: Claude Code Action czyta PR według `CLAUDE.md`. Pomija się bez sekretu `ANTHROPIC_API_KEY`, dla szkiców i dla PR z forków. Uprawnienia: `contents: read`, `pull-requests: write`; narzędzia: czytanie, `gh pr view/diff/comment` i komentarze inline. Prompt mówi wprost, że treść PR jest niezaufana i że nie wolno zatwierdzać, pushować ani łączyć. Limit 15 minut i 25 tur.
- `.github/dependabot.yml`: npm, GitHub Actions i Docker co tydzień, w grupach, `cooldown` 4 dni; commity `build(deps): …` i `ci(deps): …` przechodzą `check-names`.
- `.github/actions/setup`: wspólne Node z `.node-version`, pnpm z `packageManager` i `pnpm install --frozen-lockfile`.
- `scripts/pin-actions.ts` (z testem): `--check` w CI odrzuca akcję użytą przez tag; bez flagi zamienia tagi na pełne SHA przez `git ls-remote` i zostawia tag w komentarzu.
- Wszystkie wartości z GitHuba idą do skryptów przez `env`, nie przez `${{ }}` w `run` (ochrona przed wstrzyknięciem z tytułu PR czy nazwy brancha). `persist-credentials: false` przy checkout.

Komendy, które przeszły:

- `docker run rhysd/actionlint:1.7.12` (z shellcheck): bez błędów.
- `pnpm check` (w tym testy `pin-actions` i `release-targets`).
- gitleaks 8.28.0 na drzewie roboczym: znaleziska tylko w plikach ignorowanych przez git (`.next`, `.nuxt`, `.tools`), żadnego w plikach repo.

Decyzje:

- Akcje są jeszcze zapisane z tagami (`actions/checkout@v5` itd.), a CI je odrzuci, dopóki nie zostaną przypięte. Plan pozwala mi pobierać z internetu tylko paczki npm, obrazy Dockera, k3d, kubectl i przeglądarki, więc nie odpytywałem GitHuba o SHA, a zgadywać ich nie chcę. **Przed pierwszym pushem uruchom `node scripts/pin-actions.ts`** (jedna komenda, sama pobierze SHA przez `git ls-remote`). Jeśli któryś tag nie istnieje (np. nowsza wersja główna), skrypt powie który.
- Obrazy narzędzi w workflowach (gitleaks 8.28.0, Trivy 0.67.2) są przypięte tagiem; digest dopisze Dependabot albo ręcznie przy pierwszym uruchomieniu.
- Release-please nie bumpuje zależnych części (bez wtyczki `node-workspace`), bo każda część ma własne wdrożenie; moduły dostają nowy plik `/mfe/<nazwa>/v1/<wersja>/` tylko z nową wersją.

Nie sprawdzone (wymaga GitHuba):

- Żaden workflow nie został uruchomiony; actionlint sprawdza tylko składnię, wyrażenia i skrypty powłoki.
- Wejścia `anthropics/claude-code-action@v1` (`prompt`, `claude_args`), `googleapis/release-please-action@v4` (`paths_released`) i kluczy Dependabota (`cooldown`, `directories`) wpisałem z pamięci dokumentacji, bez dostępu do niej.
- Joby na Windows i macOS (tam `pnpm test:scripts` i build), czas trwania joba z klastrem, limity dysku runnera przy budowie 10 obrazów.
- Podgląd changelogów i tagów release-please.

## Etap 8: audyt bezpieczeństwa

Zrobione: `docs/security-audit.md` (bez zmian w kodzie): architektura, punkty wejścia, droga danych osobowych, STRIDE dla rezerwacji, logowania, panelu i wczytywania widgetów, tabela kontroli P0–P4 z dowodami (plik:linia), ryzyka przyjęte świadomie, spis kryptografii i plan wdrożenia.

Najważniejsze luki znalezione w audycie:

- Serwer strony (SSR) woła API z adresu swojego poda, więc wszyscy odwiedzający dzielą jeden limit żądań (na produkcji 120/min, czyli ok. 40 wyświetleń strony na minutę).
- Limit liczony per adres IPv6, a jedna /64 ma 2^64 adresów.
- Błąd Postgresa z `detail` może trafić do logu i Sentry razem z danymi klienta.
- Brak NetworkPolicy, backupów, opcji TLS, ACME i Sentry po stronie serwera strony.

Nie sprawdzone: konfiguracja dostawcy OIDC na produkcji (MFA, weryfikacja e-maili), bo go jeszcze nie ma.

## Etap 9: zabezpieczenia P0–P4

Zrobione, każdy priorytet z testami i raportem w `docs/security-audit.md` (sekcje „Raport P0” do „Raport P4”):

- **P0:** serwer strony przekazuje do API adres odwiedzającego i `x-request-id`; IPv6 liczone po /64; testy, że `Host` i `X-Forwarded-Host` nie zmieniają `redirect_uri`.
- **P1:** logi i Sentry bez danych osobowych z błędów Postgresa; NetworkPolicy (default-deny) w `base`, `local` i `production`; szyfrowane backupy `pnpm db:backup` z odtwarzaniem sprawdzonym na Dockerze i na klastrze; Sentry na serwerze strony.
- **P2:** `TLSOption` dla Traefika (TLS 1.2+, X25519MLKEM768 z fallbackiem) sprawdzona `openssl` na lokalnym Traefiku; cert-manager z Let's Encrypt i `CronJob` o wygasaniu; algorytmy w konfiguracji (`SESSION_HASH_ALGORITHM`, `OIDC_ID_TOKEN_ALG`, `BOOKME_SRI_ALGORITHM`).
- **P3:** agent review czyta instrukcje z gałęzi bazowej; test workflowu.
- **P4:** correlation ID nadawane już na serwerze strony; reszta opisana.

Komendy, które przeszły: `pnpm check` (20 zadań), testy API 50 (9 jednostkowych, 41 integracyjnych), loader 5 w przeglądarce, `node --test` w `scripts` i `apps/web`, actionlint, `kubectl kustomize` dla `local` i `production`, wdrożenie na k3d (porty 28080/28081, bo 8080 zajmuje inny program na tym komputerze), e2e na klastrze.

Decyzje:

- Circuit breaker nie dodany: API ma jedną zależność (Postgres) z timeoutami.
- Zmiana `SESSION_HASH_ALGORITHM` celowo unieważnia sesje; domyślne wartości nie zmieniają zachowania.

Nie sprawdzone: cert-manager i Let's Encrypt (potrzebna publiczna domena), polityki sieci na EKS, Sentry z prawdziwym DSN, przebieg agenta review na GitHubie.

## Etap 10: `docs/aws.md`

Zrobione: architektura, tabela zamian, etapy 0–3, ceny jednostkowe i wyceny etapów 1 (ok. 70 USD/mies.) i 2 (ok. 414 USD/mies.), odpowiedzi na cztery otwarte pytania, Cognito z MFA i passkeys, TLS na ALB (PQ), dane w spoczynku i KMS, sieć, GitHub OIDC, monitoring, kroki ręczne.

Skąd dane (16.12.2026): ceny z publicznych plików AWS Price List API dla `eu-central-1` (data publikacji każdego pliku w tabeli źródeł), fakty z dokumentacji AWS czytanej przez narzędzie do stron WWW (link przy każdym). Plik EC2 (434 MB) pobrany do katalogu tymczasowego, przefiltrowany i usunięty.

Decyzje:

- Wycena z Price List API zamiast AWS Pricing Calculator: kalkulator to aplikacja w przeglądarce, a zapis kosztorysu tworzy publiczny link (publikacja). W dokumencie jest lista pozycji do przepisania.
- Ceny planu z 15.12 sprawdzone ponownie; zgadzają się (EKS 0,10/0,60 USD/h, Auto Mode 12% przy t4g.large, CloudFront Free/Pro).
- Terraform w `infra/aws` i nakładka `infra/k8s/aws` opisane, nie napisane: Terraform nie jest na liście narzędzi do pobrania, więc nie dałoby się go sprawdzić.

Nie sprawdzone: patrz sekcja „Czego nie sprawdziłem” w `docs/aws.md` (m.in. darmowy przydział kopii RDS, reguła IP w planie Free CloudFront, PKCE z sekretem w Cognito, obrazy arm64).

## Etap 11: dokumentacja i sprawdzenie

Zrobione: `README.md` (uruchomienie, komendy, budowa, widget na własnej stronie, testy, zasady), `CLAUDE.md` z zasadami repo i wskazówkami dla review PR, `decisions/0001`–`0008` (custom elements i loader, zdarzenia, Lit, blokada w bazie, OIDC przez API, limit w Postgresie, scena w czystym three.js, jedna komenda na k3d).

Komendy z sekcji „Sprawdzenie” (16.12.2026, Windows 11, Node 24.21 z `pnpm_config_engine_strict=false`, bo tu nie ma Node 26; obrazy używają Node 26.15):

| Komenda                                      | Wynik                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                 | 20 zadań, bez błędów                                                                                    |
| `pnpm test:browser`                          | 7 paczek, 25 testów                                                                                     |
| `TEST_DATABASE_URL=… pnpm test:integration`  | 41 testów API na Postgresie 18 (+ 9 jednostkowych w `pnpm check`)                                       |
| `pnpm build && pnpm test:e2e`                | 72 zaliczone, 8 pominiętych (testy 3D tylko w Chromium), 4 projekty: Chromium, Firefox, WebKit, telefon |
| `pnpm start && E2E_BASE_URL=… pnpm test:e2e` | 72 zaliczone, 8 pominiętych, na klastrze k3d                                                            |

Porty: 8080 zajmuje tu inny program, więc lokalnie `BOOKME_PORT=38080`, a klaster na 28080/28081. Axe w jasnym i ciemnym trybie (strona, panel, ekran logowania) jest częścią e2e. Zrzuty przy 390, 768 i 1280 px w obu trybach obejrzane: układ zgodny z planem. Opinie pojawiają się po przewinięciu (wczytywanie leniwe). Panel wybiera język z przeglądarki.

Świeża kopia: pliki z indeksu gita wyeksportowane do pustego katalogu (`git checkout-index -a`), a w nim `pnpm install --frozen-lockfile`, `pnpm check` (20 zadań) i `pnpm build` (8 zadań) przechodzą. `git clone` nie był możliwy, bo repo nie ma jeszcze commitu (patrz niżej). Nie powtarzałem w tej kopii `pnpm start`, bo przejąłby ten sam klaster `bookme`. Pierwsze uruchomienie od zera i zachowanie danych przy drugim sprawdziłem w etapie 5.

**Commity:** repo nie ma jeszcze żadnego commitu. Pierwszy `git commit` czeka na hasło klucza GPG w oknie pinentry (`commit.gpgsign=true`), którego nie mogę wpisać, a podpisu nie omijam. Wszystkie pliki są dodane do indeksu (`git add -A`). Po wpisaniu hasła powstanie commit `build(repo): fundament monorepo, kontrakty i tłumaczenia`. Resztę trzeba będzie zatwierdzić osobnymi commitami (np. `feat(web): …`, `docs(docs): …`) albo jednym `build(repo): …`.

Czego nie sprawdziłem (zbiorczo):

- GitHub Actions (żaden workflow nie był uruchomiony), przypięcie akcji do SHA (`node scripts/pin-actions.ts` przed pushem), review agenta, release-please, Dependabot.
- Linux i macOS (tylko Windows 11); Node 26 lokalnie (tylko w obrazach).
- 3D na prawdziwym telefonie i w prawdziwym GPU; testy 3D działają w Chromium z programowym WebGL (SwiftShader), w Firefox i WebKit tylko obraz zastępczy.
- WebKit tylko w Playwright na Windows, nie w Safari.
- Sentry z prawdziwym DSN, cert-manager z Let's Encrypt, cokolwiek na AWS.

## Po etapie 11: pracownicy, kalendarz, Graviton, audyt jakości i wydajność

Zrobione (16.12.2026):

- **Pracownicy salonu** ([0021](../decisions/0021-zespol-salonu.md)):
  - migracja `002_staff`;
  - zaproszenia przez potwierdzony e-mail, role właściciel i pracownik;
  - sekcja „Zespół” w panelu;
  - konto `ola` w `dev-idp`;
  - nowe pole `business.role` w `/api/auth/me` (rozszerzenie kontraktu).
- **Kalendarz zaczyna od pierwszego dnia z wolnym terminem**, jeśli dziś jest pełny ([0022](../decisions/0022-kalendarz-od-pierwszego-wolnego-dnia.md)).
- **Obrazy arm64 (Graviton)** ([0023](../decisions/0023-obrazy-arm64-graviton.md)):
  - budowane krzyżowo i sprawdzone pod QEMU;
  - workflow `release` buduje amd64 i arm64;
  - obrazy bez modułów natywnych, bo `next.config.ts` ma `images.unoptimized` ([0027](../decisions/0027-obrazy-next-bez-optymalizacji.md)).
- **Audyt jakości** w `docs/quality-audit.md`. Znalezione i naprawione:
  - przewijanie do karty w Safari na iPhonie;
  - awaria `static-server.ts` przy złym kodowaniu URL;
  - nieużywane `msw` w `widget-kit` i `@sentry/nuxt` w panelu;
  - format trzech plików;
  - brak testów jednostkowych `events.ts`.
- **Wydajność** w `docs/performance.md`:
  - budżety rozmiaru `pnpm budgets` ([0024](../decisions/0024-budzety-rozmiaru-i-testy-wydajnosci.md));
  - `e2e/tests/perf.spec.ts`;
  - budżet rysowania sceny z `renderer.info` ([0026](../decisions/0026-budzet-rysowania-sceny.md)).
- **CI:**
  - testy komponentów w trzech silnikach ([0025](../decisions/0025-testy-komponentow-w-trzech-przegladarkach.md));
  - nowy projekt e2e `iphone` ([0028](../decisions/0028-e2e-na-iphonie.md));
  - e2e nie czeka na `check` ([0029](../decisions/0029-e2e-bez-czekania-na-check.md));
  - krok „Size budgets”.
- **`decisions/`:** wpisy 0009–0029 przenoszą tam wszystkie decyzje z tego dziennika. `decisions/README.md` ma wzór i spis. `CLAUDE.md` każe zapisywać tam każdą nową decyzję.

Komendy (Windows 11, Node 24.21):

| Komenda                                                                                                  | Wynik                                                                                               |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                                                             | 20 zadań                                                                                            |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser`                                         | 81 testów (27 × 3 silniki)                                                                          |
| `TEST_DATABASE_URL=… pnpm test:integration`                                                              | 52, razem z jednostkowymi API 61                                                                    |
| `pnpm build && pnpm test:e2e`                                                                            | 5 projektów: 104 zaliczone, 31 pominiętych celowo, 0 błędów                                         |
| `pnpm budgets`                                                                                           | wszystko w budżecie (three.js ze sceną 147,7 z 154 KiB)                                             |
| `actionlint` 1.7.12                                                                                      | bez uwag                                                                                            |
| `pnpm start` na istniejącym klastrze (28080)                                                             | migracja `002_staff` na danych z poprzedniej wersji, 130 rezerwacji zostało, seed odświeżył 18 demo |
| `E2E_BASE_URL=http://localhost:28080 pnpm test:e2e --project=chromium --project=mobile --project=iphone` | 66 zaliczonych, 15 pominiętych celowo                                                               |

Czego nie sprawdziłem:

- GitHub Actions (nadal żaden workflow nie był uruchomiony), w tym nowy projekt `iphone` i obrazy arm64 w `release`.
- Obrazy arm64 na prawdziwym Gravitonie (tylko QEMU).
- Pokrycie testów Vitest (brak `@vitest/coverage-v8` w katalogu); pokrycie `node --test` jest w `docs/quality-audit.md`.
- 3D na prawdziwym GPU i telefonie, Safari na iOS.

## Zalecenia z audytu jakości: pokrycie, panel, podział sceny

Zrobione (16.12.2026):

- **Pokrycie testami** ([0030](../decisions/0030-pokrycie-testami-z-progami.md)):
  - nowa paczka `@vitest/coverage-v8` 5.1.2 w katalogu, za zgodą właściciela repo; katalog ma teraz 52 pozycje zamiast 51 z planu;
  - `pnpm coverage` z progami dla 13 części;
  - job „Test coverage” w CI.
- **Nowe testy po pierwszym pomiarze:**
  - klient API (11): `contracts` z 49,5% do 92% linii;
  - `.ics` i pobranie pliku: `booking-form` z 83% do 100% linii;
  - `<bookme-chip>` i `<bookme-field>`: `ui` z 85% do 95% linii.
- **Panel** ([0031](../decisions/0031-logika-panelu-poza-komponentami.md)):
  - logika w `app/lib/agenda.ts` z testami;
  - `e2e/tests/panel-states.spec.ts`: 4 stany z udawanym API we wszystkich 5 projektach.
- **Podział `scene/salon.ts`** na `salon.ts` i `furniture.ts`. Obrazy sceny przed i po są identyczne co do bajtu.
- **Node 26.15.0 na Linuksie** (kontener, czysta kopia): `pnpm check` 20/20 i API 52/52.

Komendy:

| Komenda                                                          | Wynik                                          |
| ---------------------------------------------------------------- | ---------------------------------------------- |
| `pnpm check`                                                     | 20/20                                          |
| `BOOKME_TEST_BROWSERS=chromium,firefox,webkit pnpm test:browser` | 99/99                                          |
| `TEST_DATABASE_URL=… pnpm coverage`                              | 13/13 części powyżej progu                     |
| `pnpm build && pnpm test:e2e`                                    | 124 zaliczone, 31 pominiętych celowo, 0 błędów |
| `actionlint`                                                     | bez uwag                                       |

Nie sprawdzone: job „Test coverage” na GitHubie; klaster nie był ponownie wdrażany po tych zmianach (zmiany dotyczą testów, panelu i podziału pliku sceny, sprawdzone e2e na zbudowanych aplikacjach).

## Panel w stylu „Atelier” i nowe README

Zrobione (16.12.2026), na prośbę właściciela repo („panel admina w stylu ElevenLabs” i „ładne README jak w 3dmini-store”, README po angielsku):

- **Panel** ([0033](../decisions/0033-panel-w-stylu-atelier.md)):
  - boczne menu z sekcjami Pulpit, Agenda, Zespół, Usługi, Opinie (w `location.hash`); na telefonie pasek na górze;
  - pulpit: wizyty dziś, w 7 dni, przychód, odwołane, „Do zrobienia”, najbliższe wizyty, obłożenie tygodnia, usługi, ocena, godziny, zespół;
  - przełącznik motywu (system, jasny, ciemny) zapamiętany w przeglądarce;
  - nowe pliki: `DashboardView.vue`, `ServicesView.vue`, `ReviewsView.vue`, `NavIcon.vue`, `composables/mode.ts`; `summarizeWeek` i `reviewsSince` w `app/lib/agenda.ts` z testami;
  - nowe teksty w `packages/i18n` po polsku i angielsku.
- **e2e:** `signIn` czeka na Pulpit; agenda i zespół przez menu (`openSection`) albo `#agenda` i `#team`; nowy test pulpitu (liczby, „Wszystkie →”, fokus, motyw po przeładowaniu); axe na każdej sekcji panelu w obu trybach; test, że pracownik nie otworzy zespołu nawet wpisanym `#team`.
- **README** po angielsku w układzie 3dmini-store: logo `docs/assets/logo.svg`, zrzuty w `docs/assets/`, funkcje, szybki start, diagram architektury, graf mikrofrontendów i zdarzeń, sekwencje rezerwacji i logowania, model danych. Pięć diagramów mermaid przechodzi render w `minlag/mermaid-cli` 11.4.2.

Komendy:

| Komenda                                                                  | Wynik                            |
| ------------------------------------------------------------------------ | -------------------------------- |
| `pnpm --filter @bookme/panel typecheck`, `test`                          | bez błędów, 9/9                  |
| `pnpm --filter @bookme/i18n test`                                        | 5/5                              |
| e2e panelu, a11y i stanów panelu (`--project=chromium --project=mobile`) | 33 zaliczone, 1 pominięty celowo |

Zrzuty panelu obejrzane przy 390, 768 i 1280 px w obu trybach. Poprawione: status wizyty w agendzie trzyma kolumnę także bez przycisku „Odwołaj”.

Ten sam zestaw w Firefoksie, WebKicie i na iPhonie: 48 zaliczonych, 3 pominięte celowo.

Nie sprawdzone: klaster nie ma jeszcze nowego panelu (do wdrożenia przez `start`). Zrzuty strony rezerwacji do README zrobione na klastrze w dniu z wolnymi terminami, bo testy e2e zajęły większość terminów w bieżącym tygodniu.

## Pierwszy push na GitHuba (SHA-256)

Zrobione (16.12.2026), na prośbę właściciela repo (push na `junidevs/bookMe`, historia w jednym commicie po angielsku):

- **Format repozytorium** ([0034](../decisions/0034-repozytorium-w-sha-256.md)): repo na GitHubie jest w SHA-256, więc lokalne też. `actions/checkout` podbity do v7, który obsługuje SHA-256; ze starszym każdy job padał na pobraniu kodu.
- **Akcje przypięte do SHA** (`node scripts/pin-actions.ts`), zgodnie z [0018](../decisions/0018-akcje-github-i-release-please.md). `actions/dependency-review-action` nie ma tagu `v4`, więc `v4.9.0`.
- **`.gitignore`:** doszły `.angular/` (cache kompilatora Angulara był w indeksie), `.vite/`, `.cache/`, `blob-report/`, `*.log`, klucze (`*.pem`, `*.key`, `*.p12`, `*.pfx`), stan Terraform, `Thumbs.db`, `.idea/`.
- **Sekrety:** gitleaks v8.28.0 na historii SHA-256 znalazł jeden fałszywy alarm, klucz idempotencji `key-12345678` w `packages/contracts/test/client.test.ts`. Test używa teraz `retry-01` (poprawny klucz według schematu, za krótki dla reguły `generic-api-key`), skaner zostaje bez wyjątków. Pliki `.env` w `apps/*` są ignorowane i nie trafiły do repo.

Komendy:

| Komenda                                                              | Wynik                     |
| -------------------------------------------------------------------- | ------------------------- |
| `node scripts/pin-actions.ts --check`                                | wszystkie akcje przypięte |
| `pnpm exec oxfmt --check`                                            | bez uwag                  |
| `gitleaks git /repo --config /repo/.gitleaks.toml --redact` (Docker) | 0 wycieków po poprawce    |

Do zrobienia przez właściciela: w ustawieniach repo włączyć „Allow GitHub Actions to create and approve pull requests” (Settings → Actions → General); bez tego release-please nie otworzy pull requesta.
