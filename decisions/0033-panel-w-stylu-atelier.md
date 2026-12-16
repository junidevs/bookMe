# 0033. Panel właściciela w stylu „Atelier”: czerń, biel i boczne menu

**Status:** przyjęta, 2026-12

**Kontekst:** właściciel repo poprosił o panel admina w stylu ElevenLabs, jak w projekcie 3dmini-store. Dotąd panel był jedną stroną z agendą i zespołem w zielonej palecie strony rezerwacji.

**Decyzja:**

- Panel ma własną paletę: tło `#fafaf9`/`#0a0a0a`, powierzchnie `#ffffff`/`#141414`, tekst i akcent w kolorze atramentu, cienkie ramki `#e7e5e4`/`#262626`, karty z zaokrągleniem 24 px. Nagłówki mają grubość 600 i ciasne odstępy liter.
- Wartości ustawia `body`, bo tokeny `@bookme/ui` są w `adoptedStyleSheets` na `:root` i wygrywają z plikiem CSS przy tym samym selektorze. Zmienne dziedziczą się w dół, więc `<bookme-stars>` i reszta design systemu biorą kolory panelu.
- Boczne menu (264 px) z sekcjami Pulpit, Agenda, Zespół, Usługi, Opinie. Sekcja jest w `location.hash`, bez routera Nuxt. Po zmianie sekcji fokus trafia na tytuł strony. Do 900 px menu staje się paskiem na górze z przewijanym rzędem linków.
- Pulpit liczy przeglądarka (`summarizeWeek` w `app/lib/agenda.ts`) z istniejących endpointów: agendy na 7 dni, danych salonu, opinii i zespołu. Każda część może zawieść osobno i wtedy pokazuje kreskę.
- Motyw: system, jasny albo ciemny, w `localStorage` i w `<html data-mode>`. CSS wybiera kolory przez `color-scheme` i `light-dark()`, bez stylów inline, bo CSP panelu ich nie pozwala.

**Po co:** panel to narzędzie do pracy, nie wizytówka salonu. Spokojna czarno-biała paleta oddziela go od strony rezerwacji, a pulpit odpowiada na pytania właściciela bez otwierania agendy.

**Odrzucone:**

- Krój Geist z 3dmini-store: nie ma go w katalogu paczek. Panel zostaje przy Hanken Grotesk.
- Nowy endpoint z liczbami pulpitu: obecne dane wystarczają, a kontrakt API wolno tylko rozszerzać, więc każdy endpoint to zobowiązanie na zawsze.
- Router Nuxt z osobnymi stronami: panel jest statycznym SPA pod `/panel/`, a hash nie wymaga zmian w nginx ani w CSP.
- Edycja usług i godzin w panelu: wymaga nowych endpointów zapisu i testów autoryzacji. Widok „Usługi” jest tylko podglądem i mówi to wprost.

**Skutki:** paleta panelu i strony rezerwacji się różnią. Testy e2e wchodzą do agendy i zespołu przez menu albo `#agenda` i `#team`, a axe sprawdza każdą sekcję w obu trybach.
