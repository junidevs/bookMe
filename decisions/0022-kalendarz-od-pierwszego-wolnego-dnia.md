# 0022. Kalendarz zaczyna od pierwszego wolnego dnia

**Status:** przyjęta, 2026-12

**Kontekst:** wieczorem albo w niedzielę dzisiejszy dzień nie ma wolnych terminów, a kalendarz pokazywał „Wybierz inny dzień”.

**Decyzja:**

- Gdy dzień otwarty automatycznie nie ma wolnych terminów, kalendarz pyta `slots/next?limit=1` i przechodzi do tego dnia, także w kolejnym tygodniu.
- Nie robi tego, gdy dzień wybrał klient (kliknięcie dnia, strzałki tygodnia, `bookme:choice-requested` z godziną).
- Błąd tego zapytania zostawia dzisiejszy dzień.

**Po co:** klient od razu widzi godzinę do wyboru. Nie trzeba klikać dni po kolei.

**Odrzucone:** zawsze zaczynać od pierwszego wolnego dnia. Klient, który wybrał dzień, ma go zobaczyć, nawet pełny.

**Skutki:** jedno dodatkowe zapytanie tylko wtedy, gdy dzisiaj jest pełny. Testy są w `modules/calendar/test/calendar.test.ts`.
