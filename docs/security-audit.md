# Audyt bezpieczeństwa bookMe

Stan na 16 grudnia 2026, przed etapem 9 („Zabezpieczenia”). Audyt nie zmienia kodu. Wymagania P0 były stosowane od początku, więc większość z nich już jest; ten dokument pokazuje, gdzie (plik i linia), i wskazuje luki. Raporty z wdrożenia kolejnych priorytetów są na końcu.

Nie twierdzę, że aplikacja jest w pełni bezpieczna. Audyt obejmuje kod z tego repozytorium i lokalny klaster; nie obejmuje kont w chmurze, DNS ani dostawcy OIDC na produkcji.

## 1. Architektura i punkty wejścia

```
przeglądarka ─┬─ GET /                  ─► web (Next, SSR) ── HTTP ──► api
              ├─ /panel/                ─► panel (nginx, statyczny Nuxt)
              ├─ /mfe/<moduł>/v1/...    ─► nginx per moduł (pliki JS, manifest)
              ├─ /api/...               ─► api (NestJS na Fastify) ──► Postgres 18
              └─ /idp/...  (tylko lokalnie) ─► dev-idp (oidc-provider)
cudza strona ── <script loader.js> ─► /mfe/...  i  fetch /api/v1/businesses/... (CORS *)
```

Wszystko za jednym ingressem (Traefik lokalnie, ALB w planie AWS). Pody działają bez roota, z dyskiem tylko do odczytu, w namespace z profilem `restricted` (`infra/k8s/base/namespace.yaml:7`).

| Punkt wejścia                                                       | Kto                       | Uwierzytelnienie                        |
| ------------------------------------------------------------------- | ------------------------- | --------------------------------------- |
| `GET /api/v1/businesses/:slug`, `/slots`, `/slots/next`, `/reviews` | każdy, także cudze strony | brak (publiczne, oznaczone `@Public()`) |
| `POST /api/v1/businesses/:slug/bookings`                            | każdy                     | brak; ostry limit żądań                 |
| `GET /api/auth/login`, `/callback`                                  | właściciel                | OIDC (PKCE, state, nonce)               |
| `GET /api/auth/me`, `/api/v1/panel/*`, `POST /api/auth/logout`      | właściciel                | ciasteczko sesji                        |
| `GET /healthz`, `/readyz`                                           | kubelet                   | brak, bez limitu                        |
| strona `/`, `/en`                                                   | każdy                     | brak; SSR czyta publiczne API           |
| `/mfe/*`                                                            | każdy                     | brak; pliki statyczne, SRI              |

### Wrażliwe dane i ich droga

- **Imię i e-mail klienta:** formularz (widget Angular) → `POST /bookings` (walidacja Zod) → tabela `bookings`. Wychodzą tylko do panelu właściciela tego salonu (`apps/api/src/panel/panel.controller.ts:63-69`). Publiczne API zwraca rezerwację bez danych klienta (`packages/contracts/src/schemas.ts:115`).
- **Konto właściciela:** `sub`, e-mail i imię z ID tokenu → tabela `users`. Hasła trzyma dostawca OIDC, nie bookMe.
- **Sesja:** losowy token 32 bajty w ciasteczku `HttpOnly`; w bazie tylko SHA-256 (`apps/api/src/auth/sessions.service.ts:8,26-30`).
- **Tokeny OAuth:** użyte raz w `callback`, nigdzie nie zapisywane (`apps/api/src/auth/oidc.service.ts:136-152`).
- **Logi i audyt:** logi żądań mają tylko metodę i ścieżkę (`apps/api/src/app.ts:42-48`); `audit_log` ma tylko identyfikatory (`apps/api/src/database/audit.service.ts`).

## 2. Model zagrożeń STRIDE

### Rezerwacja (publiczne API i widgety)

|     | Zagrożenie                                          | Obrona                                                                                           | Stan               |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------ |
| S   | ktoś rezerwuje pod cudzym e-mailem                  | e-mail nie jest weryfikowany; rezerwacja nie daje dostępu do niczego, właściciel może ją odwołać | akceptowane ryzyko |
| T   | zmiana ceny, statusu, salonu w żądaniu              | schemat bez tych pól, nieznane pola schemat pomija, INSERT z jawnych kolumn                      | jest               |
| T   | podwójna rezerwacja w wyścigu                       | `exclude using gist` w bazie                                                                     | jest, test         |
| R   | klient wypiera się rezerwacji                       | `created_at`, klucz idempotencji, `request_id` w logach                                          | częściowo          |
| I   | wyciek danych innych klientów                       | publiczne odpowiedzi bez danych klientów; `free` mówi tylko, że termin jest zajęty               | jest               |
| D   | zalewanie rezerwacjami, zajęcie wszystkich terminów | limit 10/min na adres; **IPv6: każdy adres z /64 liczy się osobno**                              | częściowo          |
| D   | serwer strony (SSR) wyczerpuje limit za wszystkich  | **SSR woła API z adresu poda `web`, bez adresu klienta**                                         | brak               |
| E   | dostęp do panelu bez sesji                          | globalny guard „domyślnie odmowa”                                                                | jest, test         |

### Logowanie (OIDC)

|     | Zagrożenie                                            | Obrona                                                                            | Stan                          |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------- |
| S   | podszycie się pod właściciela                         | OIDC z PKCE, `state`, `nonce`, walidacja ID tokenu przez `openid-client`          | jest                          |
| S   | login CSRF / wstrzyknięcie cudzego kodu               | flow związany z ciasteczkiem i hashem w bazie, jednorazowy (`delete … returning`) | jest                          |
| S   | przejęcie salonu przez konto z tym samym e-mailem     | przypięcie tylko przy `email_verified`, potem liczy się `sub`                     | jest; zależy od dostawcy OIDC |
| T   | open redirect po logowaniu                            | `safeReturnTo` dopuszcza tylko `/panel/…`                                         | jest, test                    |
| R   | kto się zalogował                                     | `audit_log`: `login`, `login_failed`, `logout`, `business_claimed`                | jest                          |
| I   | wyciek tokenów lub kodu                               | kody i tokeny nie trafiają do logów (ścieżki bez query), tokeny nie są zapisywane | jest                          |
| D   | zalewanie `/login` (każde tworzy wiersz `auth_flows`) | limit 10/min, sprzątanie co 10 min                                                | jest; IPv6 jak wyżej          |
| E   | MFA                                                   | po stronie dostawcy OIDC; trzeba włączyć na produkcji                             | brak (konfiguracja)           |

### Panel

|     | Zagrożenie                                         | Obrona                                                                                                       | Stan       |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| S   | kradzież sesji                                     | `HttpOnly`, `SameSite=Lax`, `Secure` i `__Host-` na HTTPS, CSP z hashami                                     | jest       |
| T   | CSRF na odwołanie wizyty                           | SameSite=Lax plus sprawdzenie `Origin` przy każdym nie-GET (`apps/api/src/app.ts:86-92`)                     | jest, test |
| R   | kto odwołał wizytę                                 | `audit_log` `booking_cancelled` z `user_id`, `business_id`, `target_id`                                      | jest       |
| I   | IDOR: wizyty innego salonu                         | każde zapytanie z `business_id` właściciela, cudza wizyta wygląda jak brak (404)                             | jest, test |
| D   | —                                                  | limit 120/min na konto                                                                                       | jest       |
| E   | konto bez salonu widzi panel                       | 403 `forbidden`                                                                                              | jest, test |
| E   | pracownik zarządza zespołem albo usuwa właściciela | `/api/v1/panel/team/*` tylko dla roli `owner` (`team.controller.ts:35`); właściciela nie da się usunąć (404) | jest, test |
| S   | cudze zaproszenie przyjęte nieswoim adresem        | zaproszenie przyjmuje tylko logowanie z **potwierdzonym** e-mailem, jedno konto = jeden salon                | jest, test |

### Wczytywanie widgetów

|     | Zagrożenie                             | Obrona                                                                                    | Stan                                    |
| --- | -------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------- |
| S   | podmiana pliku modułu (CDN)            | SRI SHA-384 z manifestu (`modules/loader/src/loader.ts:56-78`)                            | jest                                    |
| T   | podmiana manifestu i pliku naraz       | manifest z tego samego źródła co pliki; SRI tego nie wykryje                              | częściowo (ryzyko przyjęte, opis niżej) |
| I   | widget czyta dane cudzej strony        | shadow DOM nie jest granicą bezpieczeństwa; widget działa w kontekście strony z jej zgodą | nie dotyczy (model zaufania)            |
| D   | awaria modułu blokuje stronę           | izolacja błędów w loaderze, przycisk „Spróbuj ponownie”                                   | jest                                    |
| E   | XSS przez treści z API (opinie, nazwy) | Solid, Angular, Svelte, Lit escapują tekst; brak `innerHTML` z danymi                     | jest, test                              |

## 3. Tabela kontroli

Nakład: S (godziny), M (dzień), L (kilka dni).

| Obszar                                                                        | Stan                 | Dowód                                                                                                                                                                                                                                | Ryzyko                                                                                                                                                      | Poprawka                                                                                                | Nakład |
| ----------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------ |
| **P0**                                                                        |                      |                                                                                                                                                                                                                                      |                                                                                                                                                             |                                                                                                         |        |
| Autoryzacja: guard globalny, domyślnie odmowa                                 | jest                 | `apps/api/src/app.module.ts:59-60`, `apps/api/src/auth/auth.guard.ts:12-20`                                                                                                                                                          | —                                                                                                                                                           | —                                                                                                       | —      |
| IDOR/BOLA w panelu                                                            | jest                 | `apps/api/src/panel/panel.controller.ts:67,87`; test `auth.test.ts:173`                                                                                                                                                              | —                                                                                                                                                           | —                                                                                                       | —      |
| Hasła i MFA                                                                   | częściowo            | hasła u dostawcy OIDC; dev-idp tylko lokalnie (`apps/dev-idp/src/idp.ts:19`)                                                                                                                                                         | przejęcie konta właściciela bez MFA                                                                                                                         | opisać włączenie MFA/passkey w Cognito (`docs/aws.md`)                                                  | S      |
| Sesje: nowy ID, wygasanie, unieważnianie                                      | jest                 | `sessions.service.ts:25-35,60,79-83`; `auth.controller.ts:46`; testy `auth.test.ts:84,109,208`                                                                                                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| Ciasteczko `HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-`                    | jest                 | `apps/api/src/auth/cookies.ts:21-39`; test `unit/auth.test.ts:6`                                                                                                                                                                     | —                                                                                                                                                           | —                                                                                                       | —      |
| Walidacja schematem                                                           | jest                 | `app.module.ts:42-57`; `@Body/@Param/@Query({ schema })`                                                                                                                                                                             | —                                                                                                                                                           | —                                                                                                       | —      |
| SQL z parametrami                                                             | jest                 | wyłącznie tagged templates postgres.js; jedyne `unsafe` wykonuje stałe migracje z kodu (`apps/api/src/database/migrate.ts:19`)                                                                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| XSS                                                                           | jest                 | brak `innerHTML` z danymi (jedyne `dangerouslySetInnerHTML` to stały CSS tokenów: `apps/web/src/site/Document.tsx:15`); CSP z nonce i `strict-dynamic` (`apps/web/src/proxy.ts:17`)                                                  | —                                                                                                                                                           | —                                                                                                       | —      |
| CSRF                                                                          | jest                 | `app.ts:86-92`, SameSite=Lax                                                                                                                                                                                                         | —                                                                                                                                                           | —                                                                                                       | —      |
| SSRF                                                                          | jest                 | API łączy się tylko z `OIDC_ISSUER` z konfiguracji; `redirect_uri` z `PUBLIC_URL`, nie z nagłówka `Host` (`oidc.service.ts:43-45`)                                                                                                   | —                                                                                                                                                           | test, że `Host` i `X-Forwarded-Host` nie zmieniają adresów                                              | S      |
| Command injection                                                             | nie dotyczy          | aplikacja nie uruchamia poleceń; skrypty deweloperskie składają polecenia ze stałych (`scripts/dev.ts:149`)                                                                                                                          | —                                                                                                                                                           | —                                                                                                       | —      |
| Path traversal                                                                | jest                 | produkcja: nginx; dev: `safeJoin` (`scripts/static-server.ts`) z testem                                                                                                                                                              | —                                                                                                                                                           | —                                                                                                       | —      |
| Mass assignment                                                               | jest                 | schematy bez pól serwera; test `api.test.ts:224`                                                                                                                                                                                     | —                                                                                                                                                           | —                                                                                                       | —      |
| Wysyłanie plików                                                              | nie dotyczy          | aplikacja nie przyjmuje plików                                                                                                                                                                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| Sekrety poza repo                                                             | jest                 | produkcja: `api-secrets` spoza repo (`infra/k8s/production/kustomization.yaml:1-3`); jawne wartości tylko w `infra/k8s/local` i w `.env` z `pnpm dev` (ignorowane); gitleaks czysty                                                  | sekret lokalny użyty na produkcji                                                                                                                           | dev-idp odmawia startu poza localhost; `OIDC_ISSUER` http tylko dla localhost (`oidc.service.ts:61-66`) | —      |
| Limit żądań na IP i konto, 429 z `Retry-After`                                | częściowo            | `common/throttler.ts`; licznik w Postgresie; testy `auth.test.ts:231-307`                                                                                                                                                            | **IPv6: atakujący z /64 ma 2^64 adresów**; **SSR strony zużywa limit wspólny dla wszystkich odwiedzających**                                                | licz IPv6 po /64; serwer strony przekazuje adres klienta w `X-Forwarded-For` (jest w `TRUST_PROXY`)     | S      |
| **P1**                                                                        |                      |                                                                                                                                                                                                                                      |                                                                                                                                                             |                                                                                                         |        |
| Nagłówki: CSP z `frame-ancestors`, HSTS, nosniff, Referrer-Policy             | jest                 | strona `apps/web/src/proxy.ts:13-41`; panel `apps/panel/scripts/csp.ts:22-31` i `infra/docker/nginx/panel.conf`; moduły `infra/docker/nginx/module.conf`; API `app.ts:101-111`                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| CORS                                                                          | jest                 | publiczne `*` bez ciasteczek (`app.ts:70-82`), panel i logowanie bez CORS; test `api.test.ts:81`                                                                                                                                     | —                                                                                                                                                           | —                                                                                                       | —      |
| Limity: body, stronicowanie, czas zapytań                                     | jest                 | body 16 KB (`app.ts:29`), panel ≤200 i ≤31 dni (`schemas.ts:152-157`), opinie ≤100, `statement_timeout` 5 s (`database.ts:17`)                                                                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| Idempotencja `POST /bookings`                                                 | jest                 | `bookings.service.ts:55-94`, unikalny `(business_id, idempotency_key)`; test `api.test.ts:205`                                                                                                                                       | —                                                                                                                                                           | —                                                                                                       | —      |
| Audit log                                                                     | jest                 | `audit.service.ts`; logowanie, wylogowanie, odwołanie                                                                                                                                                                                | —                                                                                                                                                           | —                                                                                                       | —      |
| Brak danych osobowych w logach i Sentry                                       | częściowo            | logi bez query i nagłówków; Sentry bez PII (`apps/api/src/instrument.ts`)                                                                                                                                                            | błąd Postgresa z `detail` („Failing row contains …”) może zawierać imię i e-mail klienta, a filtr błędów loguje cały obiekt błędu (`error.filter.ts:29-30`) | logować i wysyłać tylko kod i komunikat błędu bazy, bez `detail`, `where`, `parameters`                 | S      |
| Sentry na serwerze strony i w panelu                                          | częściowo            | przeglądarka strony tak (`apps/web/src/site/sentry.ts`), serwer Next i panel nie                                                                                                                                                     | błędy SSR i panelu nie trafiają do Sentry                                                                                                                   | `instrumentation.ts` w Next; `@sentry/browser` w panelu                                                 | M      |
| CI: SAST, zależności, sekrety, obrazy, lockfile, przypięte wersje, opóźnienie | jest                 | `.github/workflows/security.yml`, `pnpm-workspace.yaml` (`minimumReleaseAge`, `trustPolicy`), Dependabot z `cooldown`                                                                                                                | akcje przypięte tagiem do czasu `node scripts/pin-actions.ts`                                                                                               | uruchomić przed pushem                                                                                  | S      |
| Niezawodność: timeouty, ponowienia, health, graceful shutdown                 | jest                 | klient: timeout 8 s, ponowienia tylko GET z full jitter (`packages/contracts/src/client.ts:55-104`); Fastify `requestTimeout` 15 s; `/healthz`, `/readyz`; `enableShutdownHooks` i `sql.end` (`database.module.ts:26-28`); `preStop` | —                                                                                                                                                           | circuit breaker: nie, jedna zależność (Postgres), timeouty wystarczą                                    | —      |
| NetworkPolicy                                                                 | brak                 | `infra/k8s` nie ma żadnej                                                                                                                                                                                                            | każdy pod może łączyć się z Postgresem i API; każdy pod z 10.42/16 może podać `X-Forwarded-For`                                                             | default-deny i jawne zezwolenia                                                                         | M      |
| Backupy szyfrowane z testem odtwarzania                                       | brak                 | —                                                                                                                                                                                                                                    | utrata danych                                                                                                                                               | `scripts/db-backup.ts` (pg_dump, AES-256-GCM, test odtwarzania); RDS w `docs/aws.md`                    | M      |
| Webhooki                                                                      | nie dotyczy          | aplikacja ich nie ma                                                                                                                                                                                                                 | —                                                                                                                                                           | —                                                                                                       | —      |
| **P2**                                                                        |                      |                                                                                                                                                                                                                                      |                                                                                                                                                             |                                                                                                         |        |
| TLS 1.3/1.2 na ingressie                                                      | częściowo            | `infra/k8s/production/kustomization.yaml:16-27` (TLS bez opcji)                                                                                                                                                                      | słabe szyfry z domyślnej konfiguracji                                                                                                                       | `TLSOption` Traefika: min 1.2, preferowane 1.3                                                          | S      |
| X25519MLKEM768                                                                | brak                 | —                                                                                                                                                                                                                                    | „zbierz teraz, odszyfruj później”                                                                                                                           | `curvePreferences` w `TLSOption` (Traefik na Go ≥ 1.24), fallback X25519                                | S      |
| Szyfrowanie w spoczynku, KMS, rotacja                                         | nie dotyczy lokalnie | —                                                                                                                                                                                                                                    | —                                                                                                                                                           | opis w `docs/aws.md` (RDS, S3, EBS z KMS)                                                               | S      |
| Spis kryptografii                                                             | brak                 | —                                                                                                                                                                                                                                    | nieznane miejsca do wymiany                                                                                                                                 | sekcja w tym dokumencie                                                                                 | S      |
| Algorytmy w konfiguracji                                                      | częściowo            | SHA-256 sesji i SHA-384 modułów są stałymi w kodzie                                                                                                                                                                                  | wymiana wymaga zmian w kodzie                                                                                                                               | algorytm ID tokenu i sum modułów w konfiguracji; skrót sesji z prefiksem wersji                         | S      |
| Certyfikaty ACME, alert o wygasaniu                                           | brak                 | `secretName: bookme-tls` bez źródła                                                                                                                                                                                                  | wygasły certyfikat                                                                                                                                          | cert-manager z ACME i alert                                                                             | S      |
| **P3**                                                                        |                      |                                                                                                                                                                                                                                      |                                                                                                                                                             |                                                                                                         |        |
| Agent w CI                                                                    | jest                 | `.github/workflows/review.yml`: bez forków, tylko odczyt i komentarze, limit czasu i tur, prompt o niezaufanej treści                                                                                                                | akcja przypięta tagiem do czasu `pin-actions`                                                                                                               | —                                                                                                       | —      |
| AI w aplikacji                                                                | nie dotyczy          | aplikacja nie używa AI                                                                                                                                                                                                               | —                                                                                                                                                           | —                                                                                                       | —      |
| **P4**                                                                        |                      |                                                                                                                                                                                                                                      |                                                                                                                                                             |                                                                                                         |        |
| Bezstanowe usługi                                                             | jest                 | sesje i limity w Postgresie, API w dwóch replikach                                                                                                                                                                                   | —                                                                                                                                                           | —                                                                                                       | —      |
| Indeksy                                                                       | jest                 | `migrations.ts:62,72,92-93,122`                                                                                                                                                                                                      | —                                                                                                                                                           | —                                                                                                       | —      |
| Pula połączeń                                                                 | jest                 | `database.ts:10-21` (max 10)                                                                                                                                                                                                         | —                                                                                                                                                           | —                                                                                                       | —      |
| Correlation ID                                                                | częściowo            | `x-request-id` w API (`app.ts:33-36,67`)                                                                                                                                                                                             | SSR strony nie przekazuje ID do API                                                                                                                         | przekazywać `x-request-id` z serwera strony                                                             | S      |
| Cache, kolejki, metryki, tracing, WAF, ochrona przed botami                   | nie teraz            | brak ruchu                                                                                                                                                                                                                           | —                                                                                                                                                           | dopiero gdy uzasadni to ruch; opis w `docs/aws.md`                                                      | —      |
| Sharding, multi-region, service mesh                                          | nie dotyczy          | brak danych, że są potrzebne                                                                                                                                                                                                         | —                                                                                                                                                           | —                                                                                                       | —      |

### Ryzyka przyjęte świadomie

- **Manifest modułu bez podpisu.** Manifest i pliki pochodzą z tego samego serwera, więc ktoś, kto go przejmie, zmieni oba. SRI chroni przed zepsutym lub podmienionym plikiem w cache CDN i przed pomyłką wersji. Podpisany manifest (klucz w KMS, weryfikacja w loaderze) można dodać, gdy moduły trafią na osobny CDN.
- **E-mail klienta niezweryfikowany.** Rezerwacja nie daje żadnego dostępu; właściciel widzi ją i może odwołać. Ochronę przed masowym zajmowaniem terminów da WAF i limity (P4).
- **Klucze podglądu Next w obrazie.** `next build` zapisuje losowe klucze trybu podglądu w obrazie (`.next/server/preview-props.json`). Aplikacja nie używa trybu podglądu ani draft mode, więc nie dają dostępu do niczego.

## 4. Spis kryptografii

| Miejsce                      | Algorytm                                                    | Gdzie                                                                   | Do czego                                    |
| ---------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------- |
| Token sesji                  | 256 bitów z `crypto.randomBytes`                            | `sessions.service.ts:28`                                                | identyfikator w ciasteczku                  |
| Skrót sesji i flow logowania | SHA-256 (`SESSION_HASH_ALGORITHM`, od P2)                   | `sessions.service.ts:9`, `oidc.service.ts:95,134`                       | w bazie nie ma tokenów                      |
| PKCE                         | S256                                                        | `oidc.service.ts:101`                                                   | ochrona kodu autoryzacji                    |
| `state`, `nonce`             | losowe z `openid-client`                                    | `oidc.service.ts:90-91`                                                 | CSRF i powtórzenie ID tokenu                |
| ID token                     | RS256 (`OIDC_ID_TOKEN_ALG`, od P2), klucze z JWKS           | `oidc.service.ts:74`                                                    | podpis tożsamości                           |
| Klucz dev-idp                | RSA 2048 generowany przy starcie                            | `apps/dev-idp/src/idp.ts:40`                                            | tylko lokalnie                              |
| Sumy modułów                 | SHA-384 (SRI, `BOOKME_SRI_ALGORITHM`, od P2)                | `packages/widget-kit/build/index.ts`, `modules/loader/src/loader.ts:37` | integralność plików                         |
| Skrót żądania idempotentnego | SHA-256                                                     | `bookings.service.ts:44`                                                | wykrycie innego żądania z tym samym kluczem |
| CSP panelu                   | SHA-256 skryptów inline                                     | `apps/panel/scripts/csp.ts`                                             | zezwolenie na dwa skrypty Nuxta             |
| Nonce CSP strony             | 122 bity (`randomUUID`)                                     | `apps/web/src/proxy.ts:5`                                               | zezwolenie na skrypty strony                |
| TLS                          | 1.3/1.2, X25519MLKEM768 → X25519 → P-256, ECDHE + AEAD (P2) | `infra/k8s/production/tls.yaml`                                         | ruch z przeglądarki                         |
| JWT                          | tylko ID token od dostawcy; aplikacja sama JWT nie wydaje   | —                                                                       | —                                           |
| VPN                          | nie dotyczy                                                 | —                                                                       | —                                           |
| Backupy                      | AES-256-GCM, nagłówek z wersją formatu (P1)                 | `scripts/db-backup.ts`                                                  | —                                           |

## 5. Plan wdrożenia (od największego ryzyka)

1. **P0, limity:** adres klienta z serwera strony do API (`X-Forwarded-For`, `x-request-id`); IPv6 liczone po /64. Testy: SSR nie zużywa limitu klientów; adresy z jednej /64 dzielą limit.
2. **P0, SSRF/adresy:** test, że `Host` i `X-Forwarded-Host` nie zmieniają `redirect_uri` ani przekierowań.
3. **P0, MFA:** opis włączenia MFA/passkey u dostawcy OIDC (Cognito) w `docs/aws.md`.
4. **P1, dane osobowe w logach:** filtr błędów loguje tylko kod i komunikat błędu bazy. Test: błąd z `detail` z e-mailem nie trafia do logu.
5. **P1, NetworkPolicy:** default-deny w namespace i zezwolenia ingress → web, panel, moduły, api; web → api; api → postgres i DNS; api → dostawca OIDC. Sprawdzenie na klastrze k3d i e2e.
6. **P1, backupy:** `scripts/db-backup.ts` z szyfrowaniem i odtworzeniem do osobnej bazy; test na lokalnym Postgresie.
7. **P1, Sentry:** serwer strony.
8. **P2:** `TLSOption` (TLS 1.2+, X25519MLKEM768 z fallbackiem), cert-manager z ACME, alert o wygasaniu, algorytmy w konfiguracji.
9. **P3:** sprawdzenie workflowu agenta względem listy.
10. **P4:** correlation ID przez wszystkie usługi; reszta tylko opisana.

## Raport P0

**Co się zmieniło:**

- Serwer strony przekazuje do API adres odwiedzającego (`X-Forwarded-For` od ingressu) i `x-request-id`: `apps/web/src/site/forwarded.ts`, `apps/web/src/site/data.ts`. Klient API przyjmuje stałe nagłówki (`headers` w `ClientOptions`, `packages/contracts/src/client.ts`; dodane pole, nic nie usunięte). API ufa temu nagłówkowi, bo pod strony jest w `TRUST_PROXY` (lokalnie `10.42.0.0/16`, w `pnpm dev` `127.0.0.1`), a ingress (Traefik, brama deweloperska) nadpisuje nagłówek od klienta.
- Limit żądań liczy IPv6 po sieci /64, IPv4 po adresie, adresy IPv4 zapisane jako IPv6 (`::ffff:`) jak IPv4: `apps/api/src/common/client-key.ts`, `apps/api/src/common/throttler.ts`.
- Pozostałe wymagania P0 były już spełnione (tabela w sekcji 3).

**Testy uruchomione:**

- `vitest` jednostkowe API: 6 (nowe: `test/unit/client-key.test.ts`).
- `TEST_DATABASE_URL=… vitest --project integration`: 41 (nowe: cała sieć /64 dostaje 429 mimo nowego adresu przy każdym żądaniu; `Host: evil.example` i `X-Forwarded-Host` nie zmieniają `redirect_uri`).
- `node --test` w `apps/web`: 7 (nowe: przekazywanie adresu i odrzucanie złego `x-request-id`).
- Istniejące testy obejścia: salon A nie czyta ani nie odwołuje wizyt salonu B; 429 na dwóch instancjach i przy dopisanym `X-Forwarded-For`; wygasła, unieważniona i zmyślona sesja; SQLi w identyfikatorach i parametrach (400), `<script>` zapisany jako tekst i zwracany jako JSON; dodatkowe pola nie trafiają do bazy; jedna wizyta dla jednego klucza idempotencji przy dwóch równoczesnych żądaniach; CSRF bez `Origin`; open redirect po logowaniu.

**MFA i hasła (do zrobienia przy wyborze dostawcy):** bookMe nie przechowuje haseł. Na produkcji dostawca OIDC musi wymagać od właścicieli drugiego składnika. W Cognito: pula użytkowników z `MfaConfiguration = ON`, TOTP lub passkey (WebAuthn) jako metoda, `email_verified` tylko po potwierdzeniu adresu (bez tego przypinanie salonu po e-mailu byłoby furtką), samodzielna rejestracja wyłączona albo bez dostępu do istniejących adresów. Szczegóły w `docs/aws.md`.

**Nie zrobione albo nie sprawdzone:**

- Konfiguracja MFA u prawdziwego dostawcy (dostawcy jeszcze nie ma).
- Ścieżka SSR → API na klastrze: logika i testy jednostkowe są, e2e na klastrze uruchomię po P1 razem z NetworkPolicy.

**Ręcznie:** nic na tym etapie.

**Jak wycofać:** `git revert` zmian w `client-key.ts`, `throttler.ts`, `forwarded.ts`, `data.ts`; pole `headers` w kliencie można zostawić (opcjonalne).

**Ryzyka, które zostają:** atakujący z wieloma sieciami /64 albo adresami IPv4 (botnet) nadal może zajmować terminy; to zadanie dla WAF i ochrony przed botami (P4). `TRUST_PROXY` lokalnie obejmuje cały zakres podów, więc każdy pod mógłby podać fałszywy adres; ogranicza to NetworkPolicy w P1.

## Raport P1

**Co się zmieniło:**

- **Dane osobowe w logach:** nieoczekiwany błąd trafia do logu i Sentry tylko z nazwą, komunikatem, stosem i (dla Postgresa) kodem; bez `detail`, `where` i wartości zapytania: `apps/api/src/common/scrub.ts`, `apps/api/src/common/error.filter.ts`.
- **NetworkPolicy:** `infra/k8s/base/network-policies.yaml` (domyślnie zakaz w obie strony, DNS, web → api), `infra/k8s/local/network-policies.yaml` (Traefik → aplikacje, api → Postgres i dev-idp, cudza strona otwarta), `infra/k8s/production/network-policies.yaml` (podsieci load balancera → aplikacje, api → RDS na 5432 i HTTPS poza adresy prywatne). Dzięki temu do API dochodzą tylko Traefik i serwer strony, więc tylko one mogą podać `X-Forwarded-For` z zakresu `TRUST_PROXY`.
- **Backupy:** `scripts/db-backup.ts` (`pnpm db:backup backup|restore|verify`): `pg_dump -Fc` szyfrowany AES-256-GCM (Node/OpenSSL) kluczem z `BACKUP_KEY`, plik `0600`, odtwarzanie tylko do nowej bazy, `verify` odtwarza do osobnej bazy i porównuje liczbę wierszy w każdej tabeli. Katalog `backups/` w `.gitignore`. Produkcja (RDS, KMS, PITR) w `docs/aws.md`.
- **Sentry na serwerze strony:** `apps/web/src/instrumentation.ts` (tylko z `SENTRY_DSN`; zgłoszenie z metodą i ścieżką, bez nagłówków).
- **Test a11y** nie zakłada już, że dziś jest wolny termin (wcześniejsze przebiegi e2e potrafią zapełnić dzień).

**Bez zmian, bo już było (dowody w sekcji 3):** nagłówki, CORS, limity body i stronicowania, `statement_timeout`, idempotencja, audit log logowania i odwołań, timeouty i ponowienia z backoff i jitter tylko dla GET, health checks, graceful shutdown, skany w CI. Circuit breaker nie dodany: API ma jedną zależność (Postgres) i timeouty na każdym połączeniu; breaker nic by tu nie dodał. Webhooki: nie dotyczy.

**Testy uruchomione:**

- API: 49 testów (8 jednostkowych, 41 integracyjnych na Postgresie), w tym nowy `test/unit/scrub.test.ts` (e-mail klienta z `detail` nie trafia do logu).
- `node --test scripts/db-backup.test.ts`: 3 (odszyfrowanie, inny IV za każdym razem, zmieniony bajt i zły klucz odrzucone).
- `pnpm db:backup verify --source docker` i `--source cluster`: odtworzone bazy mają te same liczby wierszy we wszystkich 11 tabelach (53 i 72 rezerwacje).
- Na klastrze z politykami: pod `web` nie łączy się z Postgresem (odrzucone), pod `api` nie wychodzi do internetu, `web` → `api` działa, wszystkie pody gotowe (sondy działają).
- e2e na klastrze: 38 testów w Chromium i na telefonie, 0 błędów (pełny przebieg we czterech projektach przed poprawką testu a11y: 71 z 72; jeden niestabilny test makiety przy obciążeniu, przeszedł trzy razy z rzędu osobno).
- `pnpm check`: 20 zadań.

**Nie zrobione albo nie sprawdzone:**

- Sentry w panelu: panel to statyczny build bez zmiennych w czasie działania; DSN trzeba by podać w pliku konfiguracyjnym serwowanym przez nginx. Zostawiam na moment, gdy będzie konto Sentry.
- Polityki produkcyjne mają przykładowe zakresy (`10.0.0.0/16`) i nie były uruchomione na EKS; w VPC CNI egzekwowanie NetworkPolicy trzeba włączyć (`enableNetworkPolicy`).
- Sentry nie było wywołane (brak DSN).
- Test „termin z listy trafia do karty” może rzadko zawieść, gdy równoległy test zarezerwuje ten sam najbliższy termin; CI ma jedno ponowienie.

**Ręcznie:** wygenerować i przechowywać `BACKUP_KEY` poza repozytorium i poza katalogiem z kopiami; ustawić prawdziwe zakresy adresów w `infra/k8s/production/network-policies.yaml`.

**Jak wycofać:** usunąć `network-policies.yaml` z `resources` w trzech kustomizacjach i `kubectl delete networkpolicy --all -n bookme`; `git revert` pozostałych zmian. Skrypt backupu nie zmienia aplikacji.

**Ryzyka, które zostają:** `TRUST_PROXY` lokalnie to cały zakres podów (bezpieczny tylko razem z NetworkPolicy); kopie zapasowe lokalne nie są automatyczne (na produkcji robi je RDS); `audit_log` nie ma retencji ani ochrony przed zmianą przez osobę z dostępem do bazy.

## Raport P2

**Co się zmieniło:**

- **TLS na ingressie produkcyjnym:** `infra/k8s/production/tls.yaml`, `TLSOption` `bookme` i `default` dla Traefika: minimum TLS 1.2, TLS 1.3 preferowany (klient i serwer wybierają najwyższą wersję), krzywe `X25519MLKEM768`, `X25519`, `CurveP256` w tej kolejności, w TLS 1.2 tylko ECDHE z AES-GCM lub ChaCha20-Poly1305, `sniStrict`. Ingress w `infra/k8s/production/kustomization.yaml` dostał adnotacje `router.tls`, `router.entrypoints: websecure` i `router.tls.options`.
- **Certyfikaty:** `ClusterIssuer` `letsencrypt` (ACME, HTTP-01 przez Traefika); cert-manager odnawia 30 dni przed końcem. Do tego `CronJob` `certificate-expiry` (codziennie 6:15, obraz `bookme/api`, bez sieci i bez tokenu konta usługi): kończy się błędem, gdy certyfikat w `bookme-tls` ma mniej niż 14 dni, co uruchamia alert na nieudane zadania.
- **Algorytmy w konfiguracji:** `SESSION_HASH_ALGORITHM` (sha256, sha384, sha512, sha3-256, sha3-512; domyślnie sha256) dla skrótów sesji i flow logowania, `OIDC_ID_TOKEN_ALG` (domyślnie RS256) przekazywany do `openid-client` jako `id_token_signed_response_alg` (`apps/api/src/env.ts`, `sessions.service.ts`, `oidc.service.ts`). `BOOKME_SRI_ALGORITHM` (sha256, sha384, sha512; domyślnie sha384) przy budowaniu modułów (`packages/widget-kit/build/index.ts`); loader przyjmuje sumy SHA-256, SHA-384 i SHA-512 i nic innego (`modules/loader/src/loader.ts`). Backup ma w nagłówku wersję formatu (`BKME1`), więc nowy algorytm dostanie nową wersję bez łamania starych kopii.
- **Spis kryptografii** w sekcji 4 zaktualizowany.
- **Dane w spoczynku, KMS i rotacja kluczy:** opisane w `docs/aws.md` (RDS, S3, Secrets Manager, EBS).

**Testy uruchomione:**

- TLS na lokalnym Traefiku z k3s (te same `TLSOption`, certyfikat testowy, osobny namespace usunięty po sprawdzeniu), `openssl s_client`: z `X25519MLKEM768` wynegocjowane TLS 1.3 z grupą X25519MLKEM768; klient bez ML-KEM dostaje X25519; TLS 1.2 z ECDHE-GCM działa; TLS 1.1 serwer odrzuca alertem `protocol_version`; same szyfry CBC odrzucone; nieznane SNI odrzucone.
- Skrypt `certificate-expiry` w obrazie `bookme/api:local` (`--read-only`, użytkownik 1000): certyfikat ważny 10 dni daje kod 1, ważny 60 dni kod 0 (ten drugi sprawdzony w Node na hoście).
- `kubectl kustomize infra/k8s/production` (30 obiektów) i `infra/k8s/local` (39) renderują się.
- API: 50 testów (9 jednostkowych, 41 integracyjnych na Postgresie); nowy test: skrót sesji ma 32 bajty domyślnie, 64 przy sha512, a sha3-256 daje inny wynik. Logowanie przez OIDC z jawnie ustawionym `id_token_signed_response_alg` przechodzi.
- Loader w przeglądarce: 5 testów, w tym nowy „przyjmuje sumy SHA-256, SHA-384 i SHA-512, i nic innego”.
- `integrityOf` odrzuca `md5`; `pnpm check`: 20 zadań.

**Nie zrobione albo nie sprawdzone:**

- cert-manager i Let's Encrypt nie były uruchomione (wymagają publicznej domeny); `ClusterIssuer` sprawdzony tylko co do składni Kustomize.
- Na AWS TLS kończy się na ALB, a nie na Traefiku. Polityka ALB z ML-KEM (`ELBSecurityPolicy-TLS13-1-2-PQ-…`) jest opisana w `docs/aws.md`, ale nie była sprawdzona.
- Alert na nieudane zadania `CronJob` zależy od monitoringu, którego jeszcze nie ma (P4).

**Ręcznie:** zainstalować cert-manager; wpisać prawdziwy e-mail w `ClusterIssuer` i prawdziwe hosty w ingressie; podłączyć alert na `kube_job_status_failed` (lub `certmanager_certificate_expiration_timestamp_seconds`).

**Jak wycofać:** usunąć `tls.yaml` z `resources` i adnotacje TLS w `infra/k8s/production/kustomization.yaml`. Zmienne algorytmów mają domyślne wartości równe wcześniejszemu zachowaniu, więc wystarczy ich nie ustawiać.

**Ryzyka, które zostają:** zmiana `SESSION_HASH_ALGORITHM` unieważnia wszystkie sesje i trwające logowania (to celowe, ale wyloguje właścicieli); zmiana `BOOKME_SRI_ALGORITHM` wymaga loadera w wersji z tego etapu na stronach, które go cache'ują; `sniStrict` odrzuca klientów bez SNI (dziś praktycznie żadnych).

## Raport P3

Aplikacja nie używa AI, więc P3 dotyczy tylko agenta, który czyta pull requesty (`.github/workflows/review.yml`).

**Co się zmieniło:**

- Agent pracuje na kodzie gałęzi bazowej (`ref: base.sha`), a zmianę czyta przez `gh pr diff`. Wcześniej sprawdzał scalony kod PR, więc PR mógł zmienić `CLAUDE.md`, czyli instrukcje agenta.
- `scripts/review-workflow.test.ts` pilnuje listy kontrolnej na tekście workflowu: narzędzia tylko z allowlisty (czytanie i komentarze), brak `contents: write`, `actions: write` i `id-token: write`, brak `pull_request_target`, wykluczenie forków, gałąź bazowa, `persist-credentials: false`, tytuł i opis PR nie są wstawiane do promptu, limit czasu i tur.

**Lista kontrolna:**

| Wymaganie                                     | Stan                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Treść PR, komentarzy i plików jako niezaufana | prompt mówi to wprost; instrukcje z gałęzi bazowej; tytuł i opis PR nie trafiają do promptu                              |
| Tylko czytanie i komentarze                   | `permissions: contents: read, pull-requests: write`; `--allowedTools` bez edycji, `git` i `gh pr review/merge`           |
| Bez sekretów przy PR z forków                 | job pomija PR z forków (`head.repo.full_name == github.repository`); zdarzenie `pull_request`, nie `pull_request_target` |
| Limit czasu i kosztu                          | `timeout-minutes: 15`, `--max-turns 25`, `concurrency` przerywa poprzedni przebieg                                       |
| Akcja przypięta do SHA                        | po `node scripts/pin-actions.ts`; CI (`pin-actions --check`) odrzuca nieprzypiętą akcję                                  |

**Testy uruchomione:** `node --test scripts/review-workflow.test.ts` (4), `scripts/pin-actions.test.ts` (2), actionlint 1.7.12 bez uwag.

**Nie sprawdzone:** sam przebieg akcji na GitHubie (brak repo i klucza); czy `claude-code-action` w trybie z `prompt` nie potrzebuje checkoutu gałęzi PR. Jeśli będzie go potrzebować, agent dalej ma `gh pr diff`, a `CLAUDE.md` z bazy można wskazać w prompcie.

**Ręcznie:** `node scripts/pin-actions.ts` przed pierwszym pushem; sekret `ANTHROPIC_API_KEY` z limitem wydatków ustawionym w konsoli Anthropic; ochrona gałęzi `main` wymagająca review człowieka (agent nie może zatwierdzać).

**Jak wycofać:** usunąć `ref:` z kroku checkout; test `review-workflow` wtedy to zgłosi, więc trzeba go poprawić razem z workflowem.

**Ryzyka, które zostają:** prompt injection w diffie może zmienić treść komentarzy agenta (nie jego uprawnienia); komentarz agenta to tylko podpowiedź dla człowieka. Lista z planu dla AI w samej aplikacji nie dotyczy, dopóki AI tam nie ma.

## Raport P4

**Co się zmieniło:**

- **Correlation ID od pierwszego serwera:** `apps/web/src/proxy.ts` nadaje każdemu żądaniu strony `x-request-id` (przyjmuje poprawne ID z wejścia, inaczej tworzy UUID), zwraca go w odpowiedzi i przekazuje do API przy renderowaniu (`site/forwarded.ts`, `requestIdOf`). API loguje je jako `reqId` przy każdym żądaniu i błędzie, zapisuje w `audit_log` i zwraca w nagłówku. Widgety w przeglądarce dostają ID od API.

**Już było (dowody w sekcji 3):** bezstanowe usługi (sesje, limity i idempotencja w Postgresie, API w dwóch replikach), indeksy (`migrations.ts`), pula połączeń z limitem i timeoutami (`database.ts`).

**Świadomie nie dodane, bo nie ma ruchu, który by to uzasadniał:** cache, kolejki z DLQ, metryki, tracing, alerty na anomalie, WAF, ochrona przed DDoS i botami. Kiedy i czym je włączyć na AWS: `docs/aws.md`. Sharding, multi-region i service mesh: nie.

**Testy uruchomione:** `node --test` w `apps/web` (8, w tym nowy test `requestIdOf`); na klastrze k3d: żądanie strony z `x-request-id: corr-test-12345678` wraca z tym nagłówkiem, a w logach API to ID pojawia się przy obu wywołaniach z renderowania; żądanie bez ID dostaje nowy UUID.

**Nie sprawdzone:** zbieranie logów poza klastrem (Loki, CloudWatch); dziś logi żyją tyle, co pod.

**Jak wycofać:** `git revert`; API nadal tworzy własne ID.

**Ryzyka, które zostają:** brak metryk i alertów, więc przeciążenie albo nadużycie widać dopiero w logach; licznik limitów w Postgresie dokłada zapis przy każdym żądaniu (przy dużym ruchu warto przenieść limity na WAF).

## Uzupełnienie: zespół salonu (po P4)

Nowa funkcja z listy „warto dodać później”: właściciel zaprasza pracowników ([decyzja 0021](../decisions/0021-zespol-salonu.md)). Zabezpieczenia projektowałem od początku według zasad P0.

**Co się zmieniło:**

- Migracja `002_staff` w `apps/api/src/database/migrations.ts` dodaje tabele `business_staff` i `staff_invitations`.
  - `user_id` jest unikalne, więc jedno konto należy do jednego salonu.
  - Otwarte zaproszenie na dany adres w danym salonie może być tylko jedno.
  - Zaproszenie wygasa po 7 dniach.
- `apps/api/src/auth/users.service.ts`: przy logowaniu z potwierdzonym e-mailem konto przyjmuje najstarsze otwarte zaproszenie (`for update skip locked`). Konto, które jest już pracownikiem, nie przejmie salonu jako właściciel.
- `apps/api/src/auth/sessions.service.ts`: sesja przy każdym żądaniu wylicza salon i rolę (właściciel albo pracownik). Usunięcie pracownika działa więc od następnego żądania, bez czekania na wygaśnięcie sesji.
- `apps/api/src/panel/team.controller.ts`: lista zespołu, zaproszenie, odwołanie zaproszenia, usunięcie pracownika.
  - Wszystko tylko dla właściciela. Pracownik, obcy salon i niezalogowany dostają ten sam 403.
  - Każde zapytanie filtruje po `business_id` salonu właściciela.
  - Limity: 20 otwartych zaproszeń, 50 osób.
- Audit log: `staff_invited`, `staff_invitation_revoked`, `staff_joined`, `staff_removed`. Adres e-mail nie trafia do logów aplikacji.

**Testy, które próbują obejść zabezpieczenia** (`apps/api/test/integration/team.test.ts`, 11 testów):

- Pracownik nie zobaczy zespołu ani nikogo nie zaprosi.
- Usunięty pracownik traci dostęp przy następnym żądaniu.
- Właściciel nie usunie siebie ani pracownika innego salonu (IDOR).
- Odwołane albo wygasłe zaproszenie nie działa.
- Niepotwierdzony e-mail nie przyjmuje zaproszenia.
- Pracownik jednego salonu nie dołączy do drugiego.
- Pola `role` i `businessId` w ciele żądania są ignorowane (mass assignment).
- Złe dane dają 400, a przekroczony limit 409 `limit_reached`.
- Żądanie bez sesji albo z obcym `Origin` jest odrzucane.

E2E (`e2e/tests/panel.spec.ts`): właściciel zaprasza, pracownik widzi agendę bez zespołu, a po usunięciu traci dostęp. Axe sprawdza panel zalogowany w jasnym i ciemnym trybie.

**Testy uruchomione:** API 61/61 na Postgresie 18.7 (jednostkowe i integracyjne); e2e w 5 projektach: 104 zaliczone, 31 pominiętych celowo, 0 błędów.

**Migracja na istniejących danych:** `pnpm start` na klastrze z bazą z poprzedniej wersji zastosował `002_staff`, a 130 rezerwacji sprzed migracji zostało. e2e na klastrze w trzech projektach: 66 zaliczonych, 15 pominiętych celowo.

**Nie sprawdzone:** prawdziwy dostawca OIDC z weryfikacją e-maila (tylko `dev-idp`).

**Jak wycofać:** `git revert`. Tabele `business_staff` i `staff_invitations` można zostawić, bo stary kod ich nie czyta.

**Ryzyka, które zostają:**

- Zaproszenie wiąże się z adresem e-mail, więc bezpieczeństwo zależy od tego, czy dostawca OIDC naprawdę potwierdza adresy. W Cognito trzeba włączyć weryfikację e-maila.
- Pracownik może odwoływać wizyty, czyli ma te same uprawnienia do agendy co właściciel. Węższe role (tylko podgląd) wymagają nowej decyzji.
