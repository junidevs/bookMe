# Decyzje

Każda decyzja, która zmienia sposób budowania, testowania albo działania bookMe, ma tu krótki wpis. Wpis mówi, co postanowiono, po co i dlaczego tak, a nie inaczej. Kto za rok zobaczy dziwny fragment kodu, znajdzie tu powód i będzie wiedział, kiedy można go zmienić.

## Kiedy dopisać wpis

- **Wybór między kilkoma rozsądnymi drogami**, np. biblioteka, schemat danych, układ CI.
- **Świadome odejście od planu albo od przyjętej praktyki**, np. łagodniejsze limity lokalnie.
- **Obejście ograniczenia narzędzia**, np. `ctr import` zamiast `k3d image import`.

Drobne decyzje w obrębie jednej funkcji wystarczy opisać w komentarzu w kodzie. Dziennik pracy prowadzi `docs/progress.md`; tutaj trafia tylko to, co ma przetrwać dłużej niż etap.

## Wzór

```markdown
# NNNN. Krótki tytuł

**Status:** przyjęta | zastąpiona przez NNNN | wycofana, RRRR-MM

**Kontekst:** jaki problem albo ograniczenie wymusza decyzję.

**Decyzja:** co dokładnie robimy, z nazwami plików i ustawień.

**Po co:** jaki zysk daje ta decyzja.

**Odrzucone:** jakie były inne drogi i dlaczego nie.

**Skutki:** co z tego wynika, także złego, i kiedy wrócić do decyzji.
```

Wpisów się nie usuwa. Zmiana decyzji to nowy wpis, a stary dostaje status „zastąpiona przez NNNN”.

## Spis

| Nr                                                            | Decyzja                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------ |
| [0001](0001-custom-elements-i-wlasny-loader.md)               | Custom elements i własny loader zamiast Module Federation          |
| [0002](0002-zdarzenia-na-document.md)                         | Moduły rozmawiają zdarzeniami na `document`                        |
| [0003](0003-jeden-design-system-w-lit.md)                     | Jeden design system w Lit                                          |
| [0004](0004-podwojna-rezerwacja-blokuje-baza.md)              | Podwójną rezerwację blokuje baza                                   |
| [0005](0005-logowanie-przez-api-oidc.md)                      | Logowanie prowadzi API przez OpenID Connect                        |
| [0006](0006-limit-zadan-w-postgresie.md)                      | Limit żądań z licznikiem w Postgresie                              |
| [0007](0007-scena-3d-bez-bibliotek.md)                        | Scena 3D w czystym three.js                                        |
| [0008](0008-jedna-komenda-k3d.md)                             | Jedna komenda stawia lokalny Kubernetes                            |
| [0009](0009-paczki-eksportuja-zrodla-ts.md)                   | Wewnętrzne paczki eksportują źródła `.ts`                          |
| [0010](0010-jeden-schemat-zod-mini.md)                        | Jeden zestaw schematów w `zod/mini`                                |
| [0011](0011-ceny-w-groszach-nazwy-w-dwoch-jezykach.md)        | Ceny w groszach, nazwy usług w dwóch językach                      |
| [0012](0012-kody-bledow-i-idempotencja.md)                    | Kody błędów rezerwacji i idempotencja                              |
| [0013](0013-angular-widget-przez-injectiontoken.md)           | Widget Angulara dostaje konfigurację przez `InjectionToken`        |
| [0014](0014-strona-dynamiczna-panel-statyczny.md)             | Strona renderowana na żądanie, panel statyczny                     |
| [0015](0015-obrazy-do-k3d-przez-ctr.md)                       | Obrazy wczytywane do k3d przez `ctr import`                        |
| [0016](0016-lokalne-limity-i-trust-proxy.md)                  | Łagodniejsze limity lokalnie, `TRUST_PROXY` tylko dla ingressa     |
| [0017](0017-budzet-klatki-i-obnizanie-jakosci.md)             | Budżet 8 ms na klatkę i automatyczne obniżenie jakości             |
| [0018](0018-akcje-github-i-release-please.md)                 | Akcje GitHuba, release-please i wydania części                     |
| [0019](0019-bez-circuit-breakera-algorytmy-w-konfiguracji.md) | Bez circuit breakera, algorytmy w konfiguracji                     |
| [0020](0020-wycena-aws-i-terraform.md)                        | Wycena AWS z Price List API, Terraform opisany, nie napisany       |
| [0021](0021-zespol-salonu.md)                                 | Pracownicy salonu: właściciel i zaproszeni                         |
| [0022](0022-kalendarz-od-pierwszego-wolnego-dnia.md)          | Kalendarz zaczyna od pierwszego wolnego dnia                       |
| [0023](0023-obrazy-arm64-graviton.md)                         | Obrazy dla arm64 (Graviton) budowane krzyżowo                      |
| [0024](0024-budzety-rozmiaru-i-testy-wydajnosci.md)           | Budżety rozmiaru i testy wydajności w CI                           |
| [0025](0025-testy-komponentow-w-trzech-przegladarkach.md)     | Testy komponentów w Chromium, Firefoksie i WebKicie                |
| [0026](0026-budzet-rysowania-sceny.md)                        | Budżet rysowania sceny 3D                                          |
| [0027](0027-obrazy-next-bez-optymalizacji.md)                 | Obrazy w Next bez optymalizacji                                    |
| [0028](0028-e2e-na-iphonie.md)                                | Testy e2e także na iPhonie (WebKit)                                |
| [0029](0029-e2e-bez-czekania-na-check.md)                     | e2e w CI startuje bez czekania na `check`                          |
| [0030](0030-pokrycie-testami-z-progami.md)                    | Pokrycie testami z progami w CI                                    |
| [0031](0031-logika-panelu-poza-komponentami.md)               | Logika panelu poza komponentami, stany panelu w e2e z udawanym API |
| [0032](0032-elementy-design-systemu-sa-publiczne.md)          | Elementy design systemu zostają, nawet nieużywane u nas            |
| [0033](0033-panel-w-stylu-atelier.md)                         | Panel właściciela w stylu „Atelier”: czerń, biel i boczne menu     |
| [0034](0034-repozytorium-w-sha-256.md)                        | Repozytorium w formacie SHA-256                                    |
