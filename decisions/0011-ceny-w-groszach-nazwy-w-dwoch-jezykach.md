# 0011. Ceny w groszach, nazwy usług w dwóch językach

**Status:** przyjęta, 2026-12

**Kontekst:** liczby zmiennoprzecinkowe gubią grosze, a strona działa po polsku i angielsku.

**Decyzja:** ceny to `priceMinor` (liczba całkowita w groszach) plus waluta. Nazwy usług mają postać `name.pl` i `name.en`.

**Po co:** dokładne kwoty i formatowanie przez `Intl.NumberFormat` po stronie klienta. Tłumaczenie nazwy nie wymaga drugiego zapytania.

**Skutki:** nowy język oznacza nowe pole w kontrakcie. Dodawanie pól jest dozwolone.
