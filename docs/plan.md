# Prompt do Cursora: bookMe z salonem 3D

Zbuduj **bookMe**: rezerwację wizyt złożoną z mikrofrontendów, z salonem w 3D na stronie głównej. Cały system ma stawiać jedna komenda, `pnpm start`.

Folder może być pusty, wtedy tworzysz wszystko od zera. Jeśli jest w nim starszy projekt mini-booking, nie pisz go od nowa: przenieś go na nową nazwę, porównaj z tym opisem i zrób to, czego brakuje. Backend w Hono przepisz na NestJS. Testy API zostaw: mają przejść z tymi samymi oczekiwaniami.

## Nazwa

- **bookMe** to nazwa widoczna dla ludzi. Studio Fala to tylko przykładowy salon w danych demo.
- **`bookme`** małymi literami jest wszędzie w kodzie, bo npm, Docker i Kubernetes nie przyjmują wielkich liter: paczki `@bookme/calendar`, obrazy `bookme/api`, klaster i namespace `bookme`.
- **Nazwy publiczne**, z których korzystają cudze strony, też mają ten przedrostek: tag `<bookme-calendar>`, zdarzenie `bookme:slot-selected`, zmienna `--bookme-accent`.

## Zasady pracy

- **Pracuj samodzielnie do końca.** Nie pytaj o zgodę na plan, kolejny etap ani zwykłe decyzje. Gdy coś jest niejasne, wybierz najprostsze rozwiązanie zgodne z tym opisem i zapisz je w `docs/progress.md`.
- **Zatrzymaj się tylko przed czymś, czego nie da się cofnąć:** usunięciem prawdziwych danych, zmianą na produkcji, płatną usługą, publikacją albo zmianą, która zepsuje cudze strony. Lokalną bazę, klaster i kontenery tego projektu możesz kasować bez pytania.
- **Nie czekaj na żadne pliki ode mnie.** Kod, scenę 3D, ikony, obrazy i dane demo tworzysz sam. Z internetu pobierasz tylko paczki npm, obrazy Dockera, k3d, kubectl i przeglądarki do testów.
- **Cały kod to TypeScript w trybie `strict`**, także scena 3D, skrypty i konfiguracja. Poza API, które używa dekoratorów NestJS, Node 26 uruchamia pliki `.ts` bez kompilacji.
- **Nie zgaduj API paczek.** Wersje mogą być nowsze niż Twoja wiedza, więc sprawdzaj typy w `node_modules` i dokumentację.
- **Dodawaj tylko paczki, bez których się nie da.** Lista jest w części „Wersje”.
- **Nie rób nic na zewnątrz:** nie zakładaj kont, nie wdrażaj na AWS, nie publikuj repo. Commituj lokalnie, a push na GitHuba robię ja.
- **Pisz wprost, czego nie udało się sprawdzić.**

## Efekt końcowy

- **`localhost:8080`** to strona rezerwacji: salon w 3D z kartą rezerwacji. Wybór usługi przesuwa kamerę do właściwego stanowiska, a wybór godziny zmienia światło.
- **`localhost:8080/panel/`** to panel właściciela za logowaniem: agenda i odwoływanie wizyt.
- **`localhost:8081`** to cudza strona, na której te same widgety działają po wstawieniu jednego skryptu.
- **Rezerwacja działa bez 3D.** Scena wczytuje się po formularzu. Gdy przeglądarka jej nie obsłuży, zostaje nieruchomy obraz.
- **Wszystko działa** po polsku i po angielsku, w jasnym i ciemnym trybie, na telefonie i komputerze.
- **`docs/aws.md`** opisuje drogę na AWS: architekturę, etapy, koszty i otwarte pytania.

## Budowa projektu

To monorepo na pnpm workspace i Turborepo. Każdy mikrofrontend jest w innym frameworku, ma własną wersję i własne wdrożenie.

| Część | Technologia | Rola |
| --- | --- | --- |
| `apps/web` | Next, React | strona rezerwacji i scena 3D |
| `apps/panel` | Nuxt, Vue | panel właściciela |
| `apps/api` | NestJS, postgres.js | rezerwacje, sesje, logowanie |
| `apps/dev-idp` | `oidc-provider` | udawany serwer logowania, tylko lokalnie |
| `modules/calendar` | Solid | `<bookme-calendar>`: usługa, dzień, godzina |
| `modules/booking-form` | Angular | `<bookme-booking-form>`: dane klienta |
| `modules/reviews` | Svelte | `<bookme-reviews>`: opinie |
| `modules/loader` | TypeScript | wczytuje moduły na dowolnej stronie |
| `packages/ui` | Lit | design system jako Web Components |
| `packages/contracts` | Zod, MSW | schematy API, zdarzenia, klient API; pod `/mocks` udawane API do testów |
| `packages/widget-kit` | TypeScript, Vite | zamienia funkcję `mount` w custom element; pod `/build` wspólna konfiguracja Vite i manifest modułu |
| `packages/i18n` | TypeScript | teksty po polsku i angielsku |
| `packages/tsconfig` | TypeScript | wspólne ustawienia kompilatora |
| `e2e` | Playwright | testy całego systemu |

### Mikrofrontendy

1. Widget to custom element z shadow DOM i atrybutami `business` oraz `lang`. Framework jest schowany za jedną funkcją `mount`.
2. Moduł buduje się do jednego pliku, np. `/mfe/calendar/v1/1.2.3/index.js`. Plik `/mfe/calendar/v1/manifest.json` podaje aktualną wersję i sumę SHA-384.
3. Loader pobiera moduł, gdy element zbliża się do ekranu, i uruchamia go tylko przy zgodnej sumie. `packages/ui` wczytuje raz na stronę.
4. Moduły nie importują siebie nawzajem ani aplikacji. Rozmawiają zdarzeniami na `document`. Moduł wczytany później dostaje ostatnie zdarzenie, które go ominęło.
5. Awaria jednego modułu nie zatrzymuje reszty. Strona pokazuje w jego miejscu komunikat i przycisk „Spróbuj ponownie”.
6. Cudza strona dopasowuje wygląd zmiennymi `--bookme-accent` i `--bookme-radius`.
7. CSS modułów buduj z `cssTarget` chrome123, firefox120 i safari17.5. Dla starszych minifikator psuje `light-dark()` i widgety tracą kolory na cudzych stronach.

### Zdarzenia

```ts
interface BookingEventMap {
  /** Every change of service, day or hour in the calendar. The 3D scene follows it. */
  'bookme:choice-changed': { business: string; service: Service; startsAt: string | null };
  /** The page asks the calendar to show a service or a slot, e.g. after a click on a pin. */
  'bookme:choice-requested': { business: string; serviceId: string; startsAt?: string };
  /** The customer confirmed the slot. */
  'bookme:slot-selected': { business: string; service: Service; startsAt: string; timeZone: string };
  /** The confirmed slot no longer stands. */
  'bookme:slot-cleared': { business: string };
  'bookme:booking-created': { business: string; booking: Booking };
  'bookme:module-error': { module: string; version?: string; error: unknown };
}
```

### API

| Adres | Co robi |
| --- | --- |
| `GET /api/v1/businesses/:slug` | nazwa, strefa czasowa, godziny otwarcia, usługi |
| `GET /api/v1/businesses/:slug/slots?serviceId=&date=` | terminy jednego dnia z polem `free` |
| `POST /api/v1/businesses/:slug/bookings` | nowa rezerwacja; zajęty termin to 409 i `slot_taken` |
| `GET /api/v1/businesses/:slug/reviews` | opinie |
| `GET /api/auth/login`, `/callback`, `/me` i `POST /api/auth/logout` | logowanie właściciela |
| `GET /api/v1/panel/bookings` i `POST /api/v1/panel/bookings/:id/cancel` | agenda i odwołanie wizyty |
| `GET /healthz`, `/readyz` | stan usługi dla Kubernetesa |

Te same schematy Zod sprawdzają dane w API i w przeglądarce. Widgety używają `zod/mini`, żeby były małe, i trybu `jitless`, bo CSP blokuje `eval`. Czas w API to UTC, a na ekranie strefa salonu.

Terminy idą jeden po drugim od otwarcia, co długość usługi, i kończą się przed zamknięciem. Minionych API nie zwraca.

### Backend w NestJS

- **NestJS 12 w ESM, na adapterze Fastify.** Moduły: `businesses`, `bookings`, `reviews`, `auth`, `panel`, `health` i `database`.
- **Walidację robią schematy z `packages/contracts`**, podane wprost: `@Body({ schema: createBookingSchema })`, tak samo `@Param` i `@Query`.
- **Włącz globalnie `StandardSchemaValidationPipe`.** Bez niego NestJS ignoruje schemat i po cichu przepuszcza złe dane. Napisz test, który wysyła puste ciało i oczekuje 400.
- **Dostęp do panelu** sprawdza jeden guard. Błędy zamienia jeden globalny filtr na `{ "error": "slot_taken" }` i inne kody z kontraktu.
- **Zależności wstrzykuj przez jawne `@Inject(...)`.** Wtedy wystarczy `experimentalDecorators`, bez `emitDecoratorMetadata`.
- **Node nie rozumie dekoratorów, więc API buduje Vite** w trybie `ssr`. W `pnpm dev` działają razem `vite build --watch` i `node --watch`.
- **Testy** uruchamiają aplikację przez `app.inject()`, bez otwierania portu.
- **Nie dodawaj** `class-validator`, `class-transformer`, `@nestjs/config`, `@nestjs/cli` ani ORM-a. Zapytania to zwykły SQL przez postgres.js.

### Baza i bezpieczeństwo

- **Podwójną rezerwację blokuje baza**, nie kod: `exclude using gist (business_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed')`, z rozszerzeniem `btree_gist`.
- **Logowanie prowadzi API** przez OpenID Connect z PKCE, `state` i `nonce`. Przeglądarka dostaje tylko ciasteczko `HttpOnly`. Tokenów OAuth nikt nie zapisuje, a w bazie leży skrót SHA-256 sesji.
- **Salon przypina się do konta** przy pierwszym logowaniu potwierdzonym adresem e-mail. Potem liczy się identyfikator `sub`.
- **Publiczne API nie zwraca danych klientów.** Panel widzi tylko rezerwacje swojego salonu.
- **Lokalne konto** to `anna` z dowolnym hasłem. `apps/dev-idp` odmawia startu poza localhost.
- **Zmienne środowiskowe** sprawdza t3-env z Zod. Błędy zbiera Sentry, a bez `SENTRY_DSN` jest wyłączone.

### Wersje

Lista ma 51 paczek, bo projekt celowo używa siedmiu frameworków, a każdy potrzebuje siebie, wtyczki do budowania i często typów. Żadna część nie instaluje całej listy, tylko swoje pozycje.

Ten zestaw instaluje się razem i 16 grudnia 2026 nie miał znanych luk. Wpisz go bez zmian do `pnpm-workspace.yaml`. Do tego Node 26.15.0, pnpm 11.28.5, Postgres 18.7 i k3s 1.37.3.

```yaml
packages:
  - apps/*
  - modules/*
  - packages/*
  - e2e
engineStrict: true
saveExact: true
linkWorkspacePackages: false
trustPolicy: no-downgrade
minimumReleaseAge: 1440
minimumReleaseAgeStrict: true
allowBuilds:
  '@parcel/watcher': true
  esbuild: true
  lmdb: true
  msgpackr-extract: true
  msw: false
  sharp: false
overrides:
  minimatch@>=10.0.0 <11.0.8: 11.0.13
  tar@<8.0.2: 8.1.8
catalog:
  # apps/web: Next i scena 3D
  next: 16.5.1
  react: 19.3.1
  react-dom: 19.3.1
  three: 0.187.0
  '@fontsource-variable/hanken-grotesk': 5.3.1
  # apps/panel: Nuxt
  nuxt: 4.7.1
  vue: 3.5.47
  # apps/api: NestJS
  '@nestjs/common': 12.6.3
  '@nestjs/core': 12.6.3
  '@nestjs/platform-fastify': 12.6.3
  '@nestjs/throttler': 6.8.0
  reflect-metadata: 0.2.2
  postgres: 4.3.0
  openid-client: 6.9.1
  # apps/dev-idp
  oidc-provider: 9.16.1
  # modules/calendar: Solid
  solid-js: 1.9.21
  vite-plugin-solid: 2.11.17
  # modules/booking-form: Angular (rxjs także dla NestJS)
  '@angular/build': 22.3.1
  '@angular/cli': 22.3.1
  '@angular/common': 22.3.3
  '@angular/compiler': 22.3.3
  '@angular/compiler-cli': 22.3.3
  '@angular/core': 22.3.3
  '@angular/platform-browser': 22.3.3
  rxjs: 7.8.2
  # modules/reviews: Svelte
  svelte: 5.61.0
  '@sveltejs/vite-plugin-svelte': 7.3.3
  # packages/ui
  lit: 3.3.3
  # walidacja danych i zmiennych środowiskowych
  zod: 4.6.7
  '@t3-oss/env-core': 0.13.11
  # błędy na produkcji, po jednej paczce na środowisko
  '@sentry/browser': 11.27.0
  '@sentry/nestjs': 11.27.0
  '@sentry/nextjs': 11.27.0
  '@sentry/nuxt': 11.27.0
  # testy
  vitest: 5.1.2
  '@vitest/browser-playwright': 5.1.2
  playwright: 1.66.0
  '@axe-core/playwright': 4.14.1
  msw: 3.0.10
  # budowanie i jakość kodu
  turbo: 2.11.14
  vite: 8.4.3
  typescript: 6.0.3
  svelte-check: 4.8.0
  vue-tsc: 3.4.1
  oxlint: 1.98.0
  oxfmt: 0.83.0
  husky: 9.1.7
  # typy
  '@types/node': 26.6.12
  '@types/oidc-provider': 9.16.1
  '@types/react': 19.3.3
  '@types/three': 0.187.0
```

Tych paczek celowo nie ma:

- **`@playwright/test`**: to samo daje import z `playwright/test`.
- **`commitlint`**: nazwy commitów, PR i branchy sprawdza jeden krótki skrypt `scripts/check-names.ts`.
- **`lint-staged`**: oxlint i oxfmt sprawdzają całe repo w kilka sekund.
- **`@t3-oss/env-nextjs` i `@t3-oss/env-nuxt`**: wszędzie wystarcza `@t3-oss/env-core`.
- **`happy-dom`**: testy loadera i widgetów działają w prawdziwej przeglądarce.
- **`@types/react-dom`**: kod strony nie importuje `react-dom`.

TypeScript 6 i Solid 1 są celowo starsze. Angular 22 przyjmuje tylko TypeScript `>=6.0 <6.1`, a stabilna wtyczka Vite dla Solida obsługuje tylko Solid 1.

NestJS jest w wersji 12.6.3, bo 12.7.0 wyszła 15 grudnia, a reguła `minimumReleaseAge` każe czekać dobę.

## Uruchamianie jedną komendą

`pnpm start` stawia cały system w lokalnym Kubernetesie. Na komputerze wystarczą Node 26, pnpm i włączony Docker. Skrypt leży w `scripts/start.ts`.

1. Sprawdza Dockera oraz porty 8080 i 8081. Gdy czegoś brakuje, mówi jednym zdaniem, co zrobić.
2. Pobiera k3d i kubectl w przypiętych wersjach do `.tools/` i sprawdza ich sumy SHA-256. Niczego nie instaluje globalnie.
3. Buduje obrazy Dockera.
4. Tworzy klaster k3d albo wznawia zatrzymany i wczytuje do niego obrazy.
5. Wdraża `infra/k8s/local`: Postgresa, API, stronę, panel, moduły, udawane logowanie i cudzą stronę z `examples/embed` na porcie 8081.
6. Robi migracje i wczytuje dane demo.
7. Czeka, aż wszystko odpowiada, i wypisuje adresy oraz login.

| Komenda | Co robi |
| --- | --- |
| `pnpm start` | cały system z danymi; uruchomiona ponownie wdraża zmiany i zachowuje dane |
| `pnpm stop` | zatrzymuje klaster, dane zostają |
| `pnpm reset` | usuwa klaster z danymi i stawia wszystko od nowa |
| `pnpm dev` | praca nad kodem z odświeżaniem na żywo; sama tworzy pliki `.env`, uruchamia Postgresa w Dockerze, robi migracje i seed |

Każda część ma własny obraz i własne wdrożenie. Jeden `infra/docker/Dockerfile` z `docker buildx bake` buduje wszystkie obrazy ze wspólną warstwą zależności. Manifesty są w Kustomize: `infra/k8s/module`, `apps`, `base`, `local` i `production`. Pody działają bez roota, z dyskiem tylko do odczytu i profilem `restricted`.

Skrypt działa na Linuksie, macOS i Windows. Używa tylko wbudowanych modułów Node, żeby ruszył na świeżym klonie przed `pnpm install`.

**Dane demo:**

- salon Studio Fala, adres `fala`, strefa Europe/Warsaw, poniedziałek do soboty od 9:00 do 17:00,
- strzyżenie 45 min za 120 zł, koloryzacja 120 min za 320 zł, modelowanie 30 min za 80 zł,
- cztery opinie z ocenami 5, 4, 5 i 4, w tym „Kolor dokładnie taki, jak chciałam.” od Oli,
- rezerwacje na siedem dni od dziś, żeby kalendarz miał zajęte terminy, a panel nie był pusty.

Ponowny seed odświeża tylko rezerwacje demo, a prawdziwych nie rusza.

## Wygląd

Strona ma trzy części: scenę 3D na całą szerokość z białą kartą rezerwacji, pasek z oceną i godzinami otwarcia oraz listę wolnych terminów obok makiety salonu.

### Zasady

1. **Scena jest jedyną ozdobą.** Wszystko wokół niej to spokojne białe i jasnozielone powierzchnie, bez dodatkowych ramek. Gradient ma tylko suwak godziny, bo pokazuje porę dnia.
2. **Ciemna zieleń oznacza wybór albo następny krok.** Ceglasty kolor mają tylko pinezki na makiecie.
3. **Każda informacja ze sceny jest też zwykłym tekstem na stronie.** Bez 3D nic nie ginie.
4. **Nagłówki mają grubość 700, przyciski i nazwy 600, reszta 400.**

### Krój i kolory

Krój to Hanken Grotesk z paczki `@fontsource-variable/hanken-grotesk` (licencja OFL), razem z polskimi znakami. Wczytują go tylko nasze strony. Widgety na cudzej stronie dziedziczą jej krój.

| Token | Jasny | Ciemny |
| --- | --- | --- |
| tło strony i karty | `#ffffff` | `#0b1c1a` |
| tło sekcji | `#dfe9e6` | `#12302d` |
| kafelek usługi | `#e6efed` | `#1a3b37` |
| tekst | `#0b2422` | `#eaf2f0` |
| akcent | `#0e4f4a` | `#8fd1c6` |
| tekst na akcencie | `#ffffff` | `#0b2422` |
| tekst drugorzędny | `#49615e` | `#a3b8b4` |
| ramka pola | `#6e8784` | `#7e9894` |
| pinezka | `#b04e1f` | `#b04e1f` |
| błąd | `#b3261e` | `#ffb4ab` |
| sukces | `#1b6b3a` | `#86d9a5` |

Tekst w tych kolorach ma na każdym z trzech teł kontrast co najmniej 4,5:1, a ramka pola 3:1. W ciemnym trybie ciemnieją strona i karta. Scena zostaje taka sama, bo jej światło zależy od wybranej godziny.

Przyciski, terminy i pinezki są pigułkami. Pola mają zaokrąglenie 14 px, kafelki usług 16 px, a karta 26 px. `--bookme-radius` nadpisuje pigułki i pola.

### Wymiary

| Element | Jak wygląda |
| --- | --- |
| Nagłówek strony | 68 px. Znak z siedmiu pionowych kresek ułożonych w falę, nazwa salonu, po prawej zmiana języka. |
| Karta rezerwacji | Szerokość 448 px, 64 px od lewej krawędzi, w środku 30 i 32 px, cień `0 24px 60px -12px rgba(5, 32, 30, 0.5)`. |
| Tytuł „Umów wizytę w Studio Fala” | 40 px, interlinia 1,04, odstęp liter −0,035em. |
| Kafelki usług | Trzy w rzędzie co 8 px, wysokość 92 px, ikona nad nazwą. |
| Dni | Siedem kolumn, wysokość 58 px, skrót dnia nad datą. Dzień zamknięty jest przekreślony. |
| Godzina | 62 px, grubość 600, cyfry równej szerokości. Obok „45 minut, 120 zł”. |
| Suwak godziny | Tor 6 px z gradientem `#bfd6d2`, `#f0c64e`, `#d9732f`, uchwyt 30 px. Pod nim pierwszy i ostatni wolny termin. |
| Główny przycisk | Wysokość 60 px, cała szerokość karty. |
| Wolne terminy i makieta | Lista 468 px po lewej, makieta na resztę szerokości, co najmniej 640 px wysokości. |
| Do 900 px szerokości | Scena 330 px, karta zachodzi na nią o 28 px i ma 12 px marginesu. Makieta 400 px nad listą. |

Ikony usług narysuj w SVG: `viewBox="0 0 24 24"`, bez wypełnienia, linia 1,7 w kolorze tekstu, zaokrąglone końce.

```ts
export const serviceIcons = {
  haircut:
    'M9 6a3 3 0 1 1-6 0a3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12',
  colouring: 'M3 12h18a9 8.5 0 0 1-18 0zM13 12l4.6-8.6l2.4 1.3L16 12',
  blowDry: 'M9 4h7l5 2v6l-5 2H9a5 5 0 0 1 0-10zM9.5 14l1.3 6.5h3.7L13.2 14M9 9h.01',
} as const;
```

### Ekrany

| Miejsce | Co ma powstać |
| --- | --- |
| Strona | Nagłówek z nazwą i zmianą języka, pod nim scena wysoka na 724 px, na telefonie 330 px. Na ekranie 1280 × 900 przycisk „Dalej” widać bez przewijania. |
| Karta rezerwacji | Trzy kroki w jednym miejscu: termin, dane klienta, potwierdzenie. Kalendarz i formularz zostają osobnymi widgetami, strona pokazuje właściwy. |
| Kalendarz | Usługi jako kafelki z ikoną, siedem dni ze strzałkami do kolejnych tygodni, duża godzina i suwak, który zatrzymuje się tylko na wolnych terminach. „Dalej” zatwierdza wybór. |
| Formularz | Na górze usługa, dzień, godzina i cena. Niżej imię, e-mail, „Zarezerwuj za 120 zł” i „Zmień termin”. |
| Pasek pod sceną | Średnia i liczba opinii, jeden cytat, godziny otwarcia. |
| Wolne terminy | Po trzy najbliższe terminy na usługę, z API. Kliknięcie wpisuje termin do karty. |
| Makieta salonu | Widok z góry z pinezką nad każdym stanowiskiem. Obraca się przeciągnięciem i dwoma przyciskami, bo nie każdy może przeciągać. |
| Opinie | Pełna lista z widgetu `bookme-reviews`, pod makietą. Gwiazdki w kolorze tekstu. |
| Potwierdzenie | „Zarezerwowane. Fotel czeka.”, termin i „Dodaj do kalendarza” jako główny przycisk. |
| Panel | Agenda pogrupowana po dniach: godzina, usługa, klient, status, „Odwołaj”. Lista zamiast tabeli, bez przewijania w bok na telefonie. Bez 3D. |
| Logowanie lokalne | Własny ekran po polsku z wpisanym z góry loginem `anna`. Serwer odmawia startu poza localhost. |

## Scena 3D i ruch

Scena to TypeScript i three.js 0.187.0 w `apps/web/src/scene/`. React tylko ją montuje i usuwa. Cały salon powstaje z kodu: nie szukaj modeli 3D, tekstur ani zdjęć w internecie.

| Paczka | Rozmiar po gzip | Decyzja |
| --- | --- | --- |
| three.js razem z kodem sceny | 154 KB | tak |
| React Three Fiber | 54 KB ponad three.js | nie, scena nie potrzebuje Reacta |
| GSAP | 27 KB | nie, wystarcza ruch napisany w scenie |
| Anime.js | 15 KB | nie, z tego samego powodu |

Scena odpowiada na to, co robi klient:

| Co robi klient | Co robi scena |
| --- | --- |
| otwiera stronę | kamera raz dojeżdża do pierwszego stanowiska |
| wybiera usługę | kamera przejeżdża do jej stanowiska, a fotel robi obrót |
| przesuwa godzinę | światło przechodzi od poranka do złotego popołudnia i zapalają się lampy |
| rusza myszą | listwy zielonej ściany falują pod kursorem |
| klika scenę | fotel się obraca |
| wskazuje usługę na liście | jej fotel na makiecie się unosi, a pinezka pokazuje nazwę i cenę |
| rezerwuje | fotele się obracają, a przez ścianę przechodzi fala |

### Interfejs sceny

```ts
export interface SceneOptions {
  /** The room behind the booking card, or the small model seen from above. */
  view: 'salon' | 'model';
  /** Right edge of the card in px. The station is centred in what the card leaves free. */
  inset?: () => number;
  /** Where every station is, in px, for pins and the time label above the chair. */
  onFrame?: (stations: readonly { x: number; y: number }[]) => void;
}

export interface SalonScene {
  focus(station: number): void;
  highlight(station: number): void;
  setTime(minutesSinceMidnight: number): void;
  /** From -1 to 1, the model only. */
  turn(amount: number): void;
  pointer(x: number, y: number): void;
  pointerLeft(): void;
  /** One turn of the chair in focus. */
  spin(): void;
  celebrate(): void;
  dispose(): void;
}

export function createSalonScene(canvas: HTMLCanvasElement, options: SceneOptions): SalonScene;
```

### Jak wygląda salon

Jednostka to metr. Ściana stoi przy `z = -2.2`, stanowiska przy `x = 0.5`, `3.7` i `6.9`, a kamera patrzy od strony dodatniego `z`. Wszystkie pudełka mają zaokrąglone krawędzie (`RoundedBoxGeometry`).

| Element | Jak go zbudować |
| --- | --- |
| Ściana | 190 pionowych listew 0,075 × 4,2 × 0,2 co 0,115 m (`InstancedMesh`), kolor `#1d625e`. Ich głębokość tworzy falę: `0.09·sin(1.15x + φ) + 0.05·sin(2.6x − 0.8)`. Pod kursorem listwy wysuwają się do 0,24 m. |
| Podłoga | Lastryko z canvasu: tło `#e4e7e4` i 1100 nieregularnych odłamków w `#cdd3d0`, `#b3bfbb`, `#d9b698`, `#f6f7f5`, `#93a9a4`. |
| Fotel | Koniakowa skóra `#8f431b` z lekkim połyskiem. Siedzisko 0,64 × 0,17 × 0,6 na wysokości 0,54, odchylone oparcie 0,6 × 0,66 z trzema ciemnymi przeszyciami, zagłówek na dwóch prętach, podłokietniki, podnóżek, chromowana okrągła stopa. |
| Lustro | Łuk 1,08 × 1,72 od wysokości 0,98, ze świecącą ramką `#fff3df`. Odbicie jest udawane: jasny gradient z trzema rozmytymi oknami, który przesuwa się z kamerą. |
| Półka pod lustrem | Drewno `#8a5a38`, 1,36 m, na niej butelki z `LatheGeometry`. |
| Strzyżenie | Nożyczki z mosiężnymi uchwytami na półce. |
| Koloryzacja | Wózek z trzema miseczkami farby `#e2487f`, `#2f6fe0`, `#f2b632` i wzornik dwunastu kolorów włosów na ścianie. |
| Modelowanie | Stojąca suszarka z żółtą kopułą `#f3b93f`. |
| Rośliny | Białe donice między stanowiskami, po 22 liście ułożone spiralą. |
| Lampy | Kula o promieniu 0,15 nad każdym fotelem i ciepłe światło punktowe `#ffd9a3`. |
| Okna | Niewidoczna fasada przy `z = 3.1` z łukowymi otworami szerokości 2,3 m co 3,2 m. Tylko rzuca cień, dzięki czemu na ścianie i podłodze leżą plamy słońca w kształcie okien. To ona robi nastrój, więc jej nie pomijaj. |

Makieta to ten sam salon na białej płycie 10,6 × 0,3 × 4,1, ze ścianą wysoką na 2,5 m i przezroczystym tłem. Obraca się o 0,95 radiana w każdą stronę.

### Kamera i światło

| Ujęcie | Pozycja | Cel | Kąt |
| --- | --- | --- | --- |
| otwarcie strony | 3.7, 1.9, 9.4 | 3.7, 1.3, −1 | 34° |
| stanowisko `x` | x + 1.2, 1.7, 6.1 | x + 0.34, 1.45, −1 | 34° |
| makieta | 8.2, 10.6, 16.6 | 3.75, 0.55, −0.75 | 20° |

Środek kadru przesuwaj przez `camera.setViewOffset`, żeby fotel stał na środku miejsca, którego nie zasłania karta.

| Godzina | Kolor słońca | Siła | Pozycja słońca |
| --- | --- | --- | --- |
| 9:00 | `#fff0d6` | 4,6 | −6.4, 6.6, 9 |
| 12:45 | `#fffaf2` | 4,8 | −2.6, 7.8, 9 |
| 16:30 | `#ffac62` | 5,2 | −9.5, 4.6, 9 |

Między tymi godzinami przechodź płynnie. Lampy rozjaśniają się po południu. Obraz ma mapowanie ACES z ekspozycją 0,92, miękkie cienie 2048 px i delikatne światło otoczenia z `RoomEnvironment` (0,34).

### Obrazy zastępcze

`pnpm scene:images` otwiera scenę w Playwright i zapisuje do `apps/web/public/salon/` trzy stanowiska (1600 × 724) oraz makietę (1000 × 760). Skrypt jest w TypeScript, a obrazy trafiają do repo.

### Połączenie z widgetami

Stanowisko wynika z kolejności usługi: strzyżenie, koloryzacja, modelowanie. Czwarta i kolejne usługi używają pierwszego stanowiska.

Scena i kalendarz rozmawiają dwoma zdarzeniami:

- **`bookme:choice-changed`** wysyła kalendarz przy każdej zmianie usługi, dnia albo godziny. Słucha go scena.
- **`bookme:choice-requested`** wysyła strona, gdy ktoś kliknie pinezkę albo termin z listy. Słucha go kalendarz.

`bookme:slot-selected` oznacza zatwierdzony termin, czyli kliknięcie „Dalej”.

### Warunki

- Rezerwacja działa, zanim pojawi się scena. three.js pobiera się po wczytaniu strony, a do tego czasu widać gotowy obraz, osobny dla każdej usługi.
- Przy `prefers-reduced-motion` i w trybie oszczędzania danych zostaje obraz, a three.js się nie pobiera.
- Obraz wraca też wtedy, gdy przeglądarka nie ma WebGL albo straci go w trakcie. Taki błąd trafia do Sentry.
- Klatki rysują się tylko wtedy, gdy coś się rusza. Każdy ruch kończy się w mniej niż 5 sekund.
- Procesor potrzebuje na klatkę najwyżej 8 ms przy czterokrotnym spowolnieniu. Jeśli więcej, zmniejsz mapę cieni do 1024 i rozdzielczość do 1.
- Makieta uruchamia się dopiero, gdy zbliża się do ekranu. Obie sceny zwalniają pamięć po opuszczeniu strony.
- Pinezki są zwykłymi przyciskami, a obie sceny mają opis dla czytników ekranu.
- Widgety i panel mają tylko krótkie przejścia CSS, bez three.js, bo widgety trafiają też na cudze strony.

## Kolejność pracy

Zanim zaczniesz, zapisz cały ten opis w `docs/plan.md`. Dodaj też krótki `CLAUDE.md`, który każe zaczynać pracę od przeczytania `docs/plan.md` i `docs/progress.md`.

Nie przechodź dalej, dopóki warunek etapu nie jest spełniony. Jeśli blokuje go coś poza projektem, np. brak dostępu do sieci albo GitHuba, zapisz to w `docs/progress.md` i idź dalej.

1. **Fundament.** Repo, pnpm, Turborepo, tsconfigi, oxlint, oxfmt, husky, skrypt sprawdzający nazwy, kontrakty i tłumaczenia. Gotowe, gdy `pnpm check` przechodzi, a hook odrzuca źle nazwany commit.
2. **API i dane.** Migracje, seed, rezerwacje, logowanie. Gotowe, gdy testy na prawdziwym Postgresie przechodzą, złe dane dostają 400, a z dwóch równoczesnych rezerwacji tego samego terminu udaje się tylko jedna.
3. **Design system, loader i widgety.** Gotowe, gdy ich testy w przeglądarce przechodzą, a przykład w `examples/embed` zachowuje akcent i zaokrąglenie cudzej strony.
4. **Strona i panel bez 3D**, z gładkim zielonym tłem w miejscu sceny. Gotowe, gdy na komputerze i telefonie da się zarezerwować wizytę, zalogować i ją odwołać.
5. **Jedna komenda.** Gotowe, gdy na świeżym klonie `pnpm start` kończy się działającą stroną, panelem i cudzą stroną, drugie uruchomienie zachowuje rezerwacje, a testy e2e przechodzą na klastrze.
6. **Scena 3D, makieta i obrazy zastępcze.** Gotowe, gdy spełniają warunki z sekcji „Scena 3D i ruch”. Obejrzyj zrzuty: komputer, telefon, tryb ciemny. Popraw, co wygląda źle, i idź dalej.
7. **CI/CD.** Gotowe, gdy pliki workflow przechodzą `actionlint`. Wypisz, czego nie da się sprawdzić bez GitHuba.
8. **Audyt bezpieczeństwa.** Bez zmian w kodzie. Gotowe, gdy `docs/security-audit.md` zawiera wszystko z części „Audyt”.
9. **Zabezpieczenia.** Priorytety od P0 do P4, po kolei. Gotowe, gdy każdy ma testy i raport.
10. **`docs/aws.md`.** Gotowe, gdy każda cena ma link i datę, a otwarte pytania z sekcji „Wizja AWS” mają odpowiedź albo powód, dlaczego jej nie ma.
11. **Dokumentacja i sprawdzenie na świeżym klonie.** README, `CLAUDE.md` z zasadami repo i krótkie wpisy w `decisions/`. Gotowe, gdy przechodzą wszystkie komendy z sekcji „Sprawdzenie”.

## Jakość i CI/CD

- **Nazwy:** branch `feat/calendar-week-view`, commit `feat(calendar): widok tygodnia`. Scope jest wymagany i równy nazwie folderu. Pilnuje tego `scripts/check-names.ts` w hookach i w CI.
- **Testy:** logika w Vitest, komponenty w Vitest w prawdziwej przeglądarce z MSW, cały system w Playwright z axe.
- **Pull request:** sprawdzane są tylko zmienione paczki i to, co od nich zależy. Build, typy i testy na Linuksie, Windowsie i macOS, e2e w Chromium, Firefoksie i WebKicie, potem obrazy i te same testy na klastrze k3d.
- **Wydania:** release-please prowadzi osobną wersję i changelog każdej części. Obrazy powstają tylko dla tego, co się zmieniło.
- **Dependabot:** co tydzień, w grupach, z czterodniowym opóźnieniem dla świeżych wydań.
- **Review:** Claude Code Action czyta PR według `CLAUDE.md`. Bez sekretu `ANTHROPIC_API_KEY` ten krok się pomija.
- **Akcje GitHuba** są przypięte do pełnego SHA.

## Bezpieczeństwo

Tu pracujesz jak doświadczony inżynier bezpieczeństwa i backendu: zabezpieczasz gotową aplikację i nie psujesz działających funkcji. Audyt i wdrożenie to osobne etapy na końcu, ale wymagania P0 stosuj od pierwszej linii kodu.

### Kontekst

| Pytanie | Odpowiedź |
| --- | --- |
| Co robi aplikacja | rezerwacja wizyt w salonach, panel właściciela, widgety na cudzych stronach |
| Stack i hosting | NestJS, Postgres, Next, Nuxt; dziś lokalny Kubernetes, docelowo AWS |
| Użytkownicy i skala | na razie bez ruchu, cel nieustalony |
| Wrażliwe dane | imię i e-mail klienta, termin wizyty, konto właściciela; bez płatności i danych o zdrowiu |
| AI, agenci, MCP | aplikacja nie używa; agent czyta tylko pull requesty w CI |
| Wielu klientów (multi-tenant) | tak, każdy salon widzi tylko swoje dane |

### Zasady bezpieczeństwa

1. Najpierw przeczytaj kod. Nie zakładaj, że czegoś brakuje albo że coś działa.
2. Wdrażaj tylko to, co pasuje do tej aplikacji. Resztę oznacz „nie dotyczy” i podaj powód.
3. Używaj sprawdzonych bibliotek i funkcji frameworka. Nie pisz własnej kryptografii ani własnego systemu logowania.
4. Sprawdzaj w dokumentacji aktualne wersje i API. Nie zgaduj nazw paczek.
5. Rób małe zmiany, każdą z testami. Nie wyłączaj testów ani zabezpieczeń, żeby coś przeszło.
6. Nie wypisuj wartości sekretów. Jeśli jakiś znajdziesz, podaj tylko miejsce i zaleć rotację.
7. Pytaj tylko przed migracją lub usunięciem prawdziwych danych, zmianą na produkcji, zmianą łamiącą API, wylogowaniem prawdziwych użytkowników i dodaniem płatnej usługi.

### Audyt

Audyt nie zmienia kodu. Wynik zapisz w `docs/security-audit.md`:

- krótki opis architektury, punktów wejścia i przepływu wrażliwych danych,
- model zagrożeń STRIDE dla rezerwacji, logowania, panelu i wczytywania widgetów,
- tabela: obszar, stan (jest, częściowo, brak, nie dotyczy), dowód (plik i linia), ryzyko, poprawka, nakład pracy,
- plan wdrożenia od największego ryzyka.

Potem od razu wdrażaj plan, zaczynając od P0.

### P0: krytyczne

- **Autoryzacja na serwerze dla każdego obiektu (IDOR/BOLA).** Domyślnie odmowa: guard jest globalny, a publiczne endpointy oznaczasz wprost. Każde zapytanie panelu filtruje po salonie zalogowanego właściciela.
- **Hasła i MFA.** Aplikacja nie przechowuje haseł, robi to dostawca OpenID Connect. Na produkcji musi on wymagać od właścicieli MFA albo passkey. Opisz, jak to włączyć.
- **Sesje.** Nowy identyfikator po logowaniu, wygasanie i unieważnianie w bazie. Ciasteczko ma `HttpOnly`, `Secure`, `SameSite=Lax` i prefiks `__Host-`. Tylko lokalne HTTP działa bez `Secure`.
- **Dane wejściowe.** Walidacja schematem na serwerze i SQL wyłącznie z parametrami.
- **Ataki.** Ochrona przed XSS, CSRF, SSRF, command injection, path traversal i mass assignment. Wysyłania plików aplikacja nie ma.
- **Sekrety** poza kodem i historią repo. Jawne wartości wolno trzymać tylko w `infra/k8s/local`, i nie mogą działać poza localhost.
- **Limit żądań** na adres IP i konto, ostrzejszy dla logowania i rezerwacji. Kluczy API aplikacja nie ma. Przekroczenie to 429 z `Retry-After`.

Limit żądań zrób na `@nestjs/throttler`, z licznikiem w Postgresie:

- Zwiększaj licznik jednym zapytaniem `insert … on conflict do update`. Wtedy wszystkie instancje API liczą razem.
- Adres klienta bierz z `X-Forwarded-For` tylko wtedy, gdy żądanie przyszło z ingressa. Podaj jego adres w `trustProxy`. Liczba przeskoków tu nie działa: wszyscy klienci dostają wtedy wspólny limit.
- Zostaw limiterowi domyślną nazwę. Przy własnej nagłówek nazywa się `Retry-After-nazwa` i przeglądarki go nie rozumieją.

### P1: wysokie

- **Nagłówki** na stronie, w panelu i na serwerze modułów: CSP z `frame-ancestors`, HSTS, `X-Content-Type-Options`, `Referrer-Policy`.
- **CORS.** Panel i logowanie go nie mają. Publiczne endpointy są otwarte dla każdej strony, bo korzystają z nich widgety, ale nigdy nie przyjmują ciasteczek. To świadomy wyjątek od allowlisty.
- **Limity** rozmiaru body, stronicowania i czasu zapytań do bazy.
- **Idempotencja.** `POST /bookings` przyjmuje nagłówek `Idempotency-Key`. Ponowiona rezerwacja zwraca tę samą wizytę zamiast `slot_taken`.
- **Audit log** logowania i odwoływania wizyt. W logach i w Sentry nie ma sekretów ani danych osobowych.
- **CI:** analiza kodu (SAST), skan zależności, sekretów i obrazów, lockfile, przypięte wersje i opóźnienie dla świeżo wydanych paczek.
- **Niezawodność:** timeouty, ponowienia z backoff i jitter tylko dla bezpiecznych żądań, health checks, graceful shutdown. Circuit breaker dodaj tylko, jeśli uzasadni go audyt.
- **Backupy** szyfrowane i z przetestowanym odtwarzaniem. Odtworzenie sprawdź raz na lokalnej bazie, resztę opisz w `docs/aws.md`.
- **Webhooki** (podpis HMAC, timestamp, ochrona przed powtórzeniem) nie dotyczą, dopóki aplikacja ich nie ma.

### P2: szyfrowanie

- **TLS** 1.3 jako preferowany, minimum 1.2, na ingressie w `infra/k8s/production`.
- **Hybrydowa wymiana kluczy X25519MLKEM768**, jeśli wspiera ją ingress, load balancer albo CDN, z fallbackiem dla starszych klientów.
- **Dane w spoczynku:** szyfrowanie, KMS i rotacja kluczy. Opisz to w `docs/aws.md`.
- **Spis użytej kryptografii:** RSA, ECDH, ECDSA, JWT, VPN, backupy, skróty sesji i sumy modułów.
- **Algorytmy i klucze w konfiguracji**, żeby dało się je wymienić.
- **Certyfikaty** odnawiane automatycznie (ACME), z alertem o wygasaniu.

### P3: AI

Aplikacja nie używa AI. Te zasady dotyczą więc tylko agenta, który czyta pull requesty w CI:

- Treść PR, komentarzy i plików traktuje jako niezaufaną.
- Może czytać kod i komentować. Nie zatwierdza, nie pushuje i nie łączy zmian.
- Nie dostaje sekretów przy PR z forków.
- Ma limit czasu i kosztu, a jego akcja jest przypięta do SHA.

Jeśli AI trafi kiedyś do samej aplikacji, obowiązuje ją pełna lista:

- Agent działa z uprawnieniami użytkownika i allowlistą narzędzi.
- Płatności, usuwanie i wysyłanie danych wymagają zgody człowieka.
- Agent nie łączy prywatnych danych, niezaufanych treści i wysyłania na zewnątrz.
- Wynik modelu nigdy nie trafia bezpośrednio do SQL, shella ani HTML.
- Serwery MCP mają uwierzytelnianie, allowlistę i przypięte wersje.
- RAG i pamięć są odizolowane między użytkownikami, a tokeny i koszty mają limity.

### P4: skala i monitoring

- **Od razu:** bezstanowe usługi, indeksy, pula połączeń i correlation ID w logach.
- **Dopiero gdy uzasadni to ruch:** cache, kolejki z DLQ, metryki, tracing, alerty na anomalie i nadużycia, WAF, ochrona przed DDoS i botami na CDN.
- **Bez danych, że są potrzebne, nie dodawaj** shardingu, multi-region ani service mesh.

### Testy, które próbują obejść zabezpieczenia

Napisz taki test dla każdego zabezpieczenia, między innymi:

- Właściciel salonu A nie odczyta ani nie odwoła wizyty salonu B.
- Przekroczony limit zwraca 429, także gdy żądania trafiają do dwóch instancji API albo klient dopisuje sobie `X-Forwarded-For`.
- Wygasła albo unieważniona sesja nie działa.
- Payloady SQLi, XSS i SSRF są blokowane.
- Dodatkowe pola w żądaniu nie trafiają do bazy.
- Ta sama rezerwacja wysłana dwa razy z jednym kluczem tworzy jedną wizytę.

### Raport po każdym priorytecie

- co się zmieniło i w których plikach,
- wynik testów, które naprawdę uruchomiłeś,
- czego nie udało się zrobić albo sprawdzić,
- co muszę zrobić ręcznie: DNS, CDN, chmura, rotacja kluczy,
- jak wycofać zmianę,
- jakie ryzyka zostają.

Raport dopisz do `docs/security-audit.md` i przejdź do następnego priorytetu. Nie pisz, że aplikacja jest „w pełni bezpieczna”.

## Wizja AWS

To treść do rozwinięcia w `docs/aws.md`. Aplikacja, obrazy i manifesty zostają te same. Wymieniamy tylko to, co lokalnie udaje produkcję. Region: Frankfurt (`eu-central-1`), bo zakładamy klientów z Polski.

| Dziś lokalnie | Na AWS | Po co |
| --- | --- | --- |
| moduły w nginx | S3 i CloudFront | stare wersje zostają dostępne, więc wdrożenie nie psuje otwartych stron |
| k3d | EKS Auto Mode i nakładka `infra/k8s/aws` | te same manifesty, serwerami zarządza AWS |
| Traefik | Application Load Balancer | ruch w dwóch strefach, certyfikat z ACM |
| Postgres w klastrze | RDS for PostgreSQL 18, Multi-AZ | kopie zapasowe i przełączenie po awarii |
| `dev-idp` | Cognito albo inny dostawca OIDC | zmiana tylko w zmiennych środowiskowych |
| sekrety w manifeście | Secrets Manager | rotacja i dziennik dostępu |
| limit żądań w API | AWS WAF | odcina ataki, zanim dotrą do aplikacji |
| `kubectl apply` z laptopa | GitHub Actions przez OIDC | żadnych stałych kluczy AWS |

Rozszerzenie `btree_gist`, na którym stoi ochrona przed podwójną rezerwacją, [jest dostępne w RDS dla PostgreSQL 18](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html). Infrastrukturę opisz docelowo w Terraformie, w `infra/aws`.

### Etapy

| Etap | Co działa | Kiedy warto |
| --- | --- | --- |
| 0. Lokalnie | k3d na laptopie | teraz |
| 1. Pierwszy klient | jeden serwer EC2 z k3s i nakładką `production`, RDS, moduły na CloudFront | gdy ktoś naprawdę rezerwuje |
| 2. Bez przestojów | EKS Auto Mode, RDS Multi-AZ, WAF, wdrożenia z GitHuba | gdy godzina awarii kosztuje więcej niż klaster |
| 3. Wiele zespołów | środowisko na każdy PR, autoskalowanie, osobne konta AWS | gdy moduły rozwija kilka zespołów |

### Koszty, które już znamy

Ceny z 15 grudnia 2026, w USD. Sprawdź je ponownie w dniu pisania.

- **[EKS](https://aws.amazon.com/eks/pricing/):** 0,10 za godzinę, czyli ok. 73 miesięcznie za sam klaster, bez serwerów. Po 14 miesiącach na tej samej wersji Kubernetesa stawka rośnie do 0,60 za godzinę.
- **Auto Mode:** dopłata do każdego serwera. W przykładzie AWS (region Oregon) to 0,03672 przy serwerze za 0,306 za godzinę, czyli 12%.
- **[CloudFront](https://aws.amazon.com/cloudfront/pricing/):** plan Free za 0 obejmuje 1 mln żądań, 100 GB i 5 reguł WAF. Plan Pro za 15 miesięcznie: 10 mln żądań, 50 TB i 25 reguł. Free nie obsługuje serwerów ukrytych w prywatnej sieci VPC.

Nie proponuj App Runnera, bo [nie przyjmuje nowych klientów](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html).

### Pytania, na które `docs/aws.md` ma odpowiedzieć

- Ile miesięcznie kosztują etapy 1 i 2 we Frankfurcie według AWS Pricing Calculator?
- Czy tani plan CloudFront pozwala ograniczyć liczbę żądań z jednego adresu IP? Cennik tego nie mówi.
- Ile danych wolno stracić po awarii bazy i jak długo może trwać przywracanie?
- Czy Cognito wystarczy, gdy salonów będzie wiele, każdy z kilkoma pracownikami?

## Decyzje, których nie zmieniaj

- **Custom elements i własny loader zamiast Module Federation.** Widgety mają działać na stronach, które nie mają bundlera.
- **Jeden design system w Lit.** Dwa oznaczałyby podwójną pracę i wygląd, który się rozjeżdża.
- **Playwright zamiast Cypressa.** Testuje też silnik Safari i sam zagląda do shadow DOM.
- **Własne tłumaczenia w kilkudziesięciu liniach.** Jedna paczka działa we wszystkich frameworkach, a brak klucza to błąd typów.
- **three.js tylko w `apps/web`.** Nie może trafić do widgetów, bo te działają na cudzych stronach.
- **Zdarzenia, schematy API i atrybuty widgetów są publiczne.** Dodawać wolno, usuwać i zmieniać nie.

## Sprawdzenie

```bash
pnpm check
pnpm test:browser
TEST_DATABASE_URL=postgres://booking:booking@localhost:5432/booking_test pnpm test:integration
pnpm build && pnpm test:e2e
pnpm start && E2E_BASE_URL=http://localhost:8080 pnpm test:e2e
```

Dopisz testy, które wykryją: utratę kolorów na cudzej stronie, rezerwację, która nie działa bez WebGL, scenę, która nie wraca do spoczynku, kliknięty termin, który nie trafia do karty, i nieudane logowanie nowym ekranem. W CI uruchom Chromium z programowym WebGL.

Sprawdź axe w jasnym i ciemnym trybie na stronie, w panelu i na ekranie logowania. Obejrzyj zrzuty przy 390, 768 i 1280 px, bo same testy nie zauważą brzydkiego układu.

Niektórych rzeczy możesz nie uruchomić u siebie: GitHub Actions, innych systemów niż Twój, WebKita albo 3D na prawdziwym telefonie. Wypisz je wtedy wprost.

## Na koniec każdego etapu

- Zrób commit zgodny z konwencją.
- Obejrzyj zrzuty ekranów, które się zmieniły, i popraw, co wygląda źle.
- Dopisz do `docs/progress.md`, co zrobione, jakie komendy przeszły, jakie decyzje podjąłeś i czego nie udało się sprawdzić.
- Od razu zacznij następny etap, bez pytania o zgodę.
- Gdy kontekst się zapełnia, sam otwórz nowy czat. Jeśli nie masz takiej możliwości, przekaż etap subagentowi ze świeżym kontekstem. Nowy czat i subagent zaczynają od przeczytania `docs/plan.md` i `docs/progress.md`.

## Załącznik: obraz wzorcowy

Do opisu dołączony był zrzut „4. Salon 3D” (komputer i telefon): biała karta rezerwacji po lewej na scenie z zieloną listwową ścianą, fotelem, lustrem w łuku i roślinami; etykieta „10:30 do 11:15” nad fotelem; pasek „4,5 na 5, z czterech opinii · „Kolor dokładnie taki, jak chciałam.” Ola · Poniedziałek do soboty, 9:00 do 17:00”; sekcja „Najbliższe wolne terminy” z trzema usługami po trzy pigułki terminów i makietą salonu z ceglastymi pinezkami i etykietą „Koloryzacja, 320 zł”, pod nią „Przeciągnij, żeby obrócić salon”. Na telefonie karta zachodzi na scenę, a makieta stoi nad listą.
