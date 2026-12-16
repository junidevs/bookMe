# 0017. Budżet 8 ms na klatkę i automatyczne obniżenie jakości

**Status:** przyjęta, 2026-12

**Kontekst:** plan wymaga najwyżej 8 ms CPU na klatkę przy czterokrotnym spowolnieniu.

**Decyzja:**

- Materiały są kompilowane na starcie (`renderer.compile`).
- Cień rysuje się ponownie tylko, gdy rusza się coś, co go rzuca.
- Statyczne siatki i każdy fotel są scalone w jedną siatkę na materiał.
- Klatki rysują się tylko w ruchu.
- Gdy średnia z ostatnich klatek przekroczy 8 ms, scena przechodzi na mapę cieni 1024 i rozdzielczość 1 (`data-quality="reduced"`).

**Po co:** płynna scena na słabszych telefonach bez osobnej wersji „lite”. W spoczynku zero pracy.

**Odrzucone:** stała niska jakość dla wszystkich (brzydko na mocnych komputerach); wykrywanie urządzenia po user-agencie (zgadywanie).

**Skutki:** test e2e dopuszcza obie jakości, więc pilnuje mechanizmu, a nie samego czasu. Czas mierzy osobny pomiar w `docs/performance.md`.
