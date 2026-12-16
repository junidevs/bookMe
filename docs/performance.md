# Wydajność

Pomiar z 16 grudnia 2026 na Windows 11, Node 24.21 i Playwright 1.66. Scena działała w Chromium z programowym WebGL (SwiftShader), jak w CI. Prawdziwego GPU ani telefonu nie sprawdzałem (patrz „Czego nie sprawdziłem”).

## Co pobiera przeglądarka

Rozmiary po gzip. `pnpm budgets` sprawdza je w CI po każdym buildzie (`scripts/check-budgets.ts`), a `e2e/tests/perf.spec.ts` mierzy je w prawdziwej stronie.

| Część                                                  | Teraz       | Budżet  | Kiedy się pobiera                                       |
| ------------------------------------------------------ | ----------- | ------- | ------------------------------------------------------- |
| `ui` (Lit, design system)                              | 9,0 KiB     | 11 KiB  | raz na stronę, gdy pierwszy widget zbliża się do ekranu |
| `loader`                                               | 10,5 KiB    | 12 KiB  | od razu, na cudzej stronie jedynym skryptem             |
| `calendar` (Solid)                                     | 24,0 KiB    | 28 KiB  | przy zbliżeniu do ekranu                                |
| `booking-form` (Angular)                               | 51,5 KiB    | 60 KiB  | przy zbliżeniu do ekranu                                |
| `reviews` (Svelte)                                     | 31,8 KiB    | 37 KiB  | przy zbliżeniu do ekranu                                |
| three.js razem ze sceną                                | 147,7 KiB   | 154 KiB | po zdarzeniu `load`, w chwili bezczynności              |
| cały JS potrzebny do rezerwacji, bez three.js i Sentry | 252–268 KiB | 300 KiB |                                                         |

Wnioski:

- **Najcięższy widget to Angular.** Formularz z dwoma polami waży dwa razy więcej niż kalendarz. To koszt wymaganego frameworka. Mniejszy byłby tylko po przepisaniu na lżejszy framework, czego plan nie pozwala.
- **three.js nie blokuje rezerwacji.** Pobiera się raz, po `load`. Nie pobiera się wcale przy `prefers-reduced-motion`, w trybie oszczędzania danych ani bez WebGL; sprawdzają to trzy testy w `perf.spec.ts`.
- **Sentry nie pobiera się bez `SENTRY_DSN`.**

## Scena 3D

### Co jest na ekranie

Dane z `renderer.info`. Scena zapisuje je na canvasie (`data-draw-calls`, `data-triangles` i inne), a `scene.spec.ts` pilnuje limitów.

| Widok                        | Wywołania rysowania | Trójkąty     | Geometrie | Tekstury |
| ---------------------------- | ------------------- | ------------ | --------- | -------- |
| salon w spoczynku, komputer  | 27                  | 70 tys.      | 67        | 9        |
| salon po pełnym ruchu kamery | 58                  | 144 tys.     | 67        | 9        |
| salon, Pixel 7               | 32–63               | 71–145 tys.  | 67        | 9        |
| makieta                      | 65                  | 54 tys.      |           |          |
| **limit w teście**           | **80**              | **180 tys.** | **90**    | **12**   |

Wywołań jest mało, bo statyczne siatki są scalone w jedną na materiał, a 190 listew ściany to jedna `InstancedMesh`. Najwięcej trójkątów mają zaokrąglone pudełka (`RoundedBoxGeometry`).

### Czas procesora na klatkę

Mierzony w scenie (`render` plus aktualizacja ruchu, bez GPU). Spowolnienie CPU przez CDP (`Emulation.setCPUThrottlingRate`). Plan wymaga najwyżej 8 ms przy czterokrotnym spowolnieniu.

| Urządzenie                     | Spowolnienie | Średnio | Najwolniejsza klatka      | Jakość                    |
| ------------------------------ | ------------ | ------- | ------------------------- | ------------------------- |
| komputer 1280 × 724            | 1×           | 0,75 ms | 2,1 ms                    | pełna                     |
| komputer 1280 × 724            | 4×           | 4,9 ms  | 8,5 ms                    | pełna                     |
| komputer                       | 6×           | 9,1 ms  |                           | obniżona sama             |
| Pixel 7 (824 × 660 px canvasu) | 1×           | 0,5 ms  |                           | pełna                     |
| Pixel 7                        | 4×           | 4,7 ms  | 8,6 ms                    | pełna                     |
| Pixel 7                        | 6×           | 6,7 ms  |                           | obniżona sama (412 × 330) |
| makieta 636 × 640              | 1×           |         | 12,2 ms (pierwsza klatka) | pełna                     |

Średnia mieści się w budżecie z zapasem. Pojedyncze klatki powyżej 8 ms to głównie pierwsza klatka po zmianie słońca, gdy trzeba narysować mapę cieni. Gdy średnia z ostatnich klatek przekroczy 8 ms, scena sama przechodzi na mapę cieni 1024 i rozdzielczość 1 ([decyzja 0017](../decisions/0017-budzet-klatki-i-obnizanie-jakosci.md)).

### Czas do spoczynku i start

- Scena pojawia się 0,8–1,2 s po wejściu na stronę. Do tego czasu widać obraz zastępczy, a karta rezerwacji już działa.
- Każdy ruch kończy się w 1,8–2,4 s; plan pozwala na 5 s. W spoczynku scena nie rysuje klatek wcale (test „comes to rest within 5 seconds”).

## Co mogłoby pomóc, gdyby prawdziwe urządzenia pokazały problem

Kolejność od największego zysku. Żadna z tych zmian nie jest dziś potrzebna według pomiarów.

1. **Mniej segmentów w `RoundedBoxGeometry`** dla małych elementów (butelki, miseczki, podłokietniki). To one dają większość trójkątów; listwy ściany i liście już są `InstancedMesh`.
2. **`renderer.forceContextLoss()` w `dispose()`.** Dziś scena zwalnia geometrie, materiały, tekstury i renderer. Wymuszenie utraty kontekstu oddałoby GPU od razu także w Safari, który trzyma konteksty dłużej.
3. **Mapa cieni 1024 od razu na telefonach z małym ekranem.** Dziś obniża ją dopiero pomiar czasu klatki.
4. **KTX2 zamiast canvasu dla lastryko.** Dziś tekstura powstaje na starcie (1100 odłamków). KTX2 wymaga jednak nowej paczki i pliku binarnego w repo.

## Jak to powtórzyć

```bash
pnpm build && pnpm budgets
BOOKME_PORT=38080 BOOKME_EMBED_PORT=38081 pnpm test:e2e --project=chromium --project=mobile perf scene
```

Test sceny wypisuje `salon: {"calls":…,"triangles":…}`. Czas klatki ze spowolnieniem pokazuje test „keeps a frame within 8 ms of CPU at 4× slowdown” (`data-frame-average` i `data-frame-max` na canvasie).

## Czego nie sprawdziłem

- **Prawdziwe GPU i telefony.** SwiftShader liczy grafikę na procesorze, więc mierzy tylko czas JS i nie mówi nic o czasie GPU, temperaturze ani baterii.
- **3D w Firefoksie i Safari.** Tam headless WebGL bywa niedostępny, więc testy sceny są pominięte. Strona pokazuje wtedy obraz zastępczy, co sprawdza test „booking works without WebGL” we wszystkich projektach.
- **Core Web Vitals z ruchu prawdziwych użytkowników.** Strona nie ma ruchu ani zbierania metryk; to etap P4 „gdy uzasadni to ruch”.
