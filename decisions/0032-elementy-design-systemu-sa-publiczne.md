# 0032. Elementy design systemu zostają, nawet nieużywane u nas

**Status:** przyjęta, 2026-12

**Kontekst:** pomiar pokrycia pokazał, że `<bookme-chip>` i `<bookme-field>` z `packages/ui` nie są używane w żadnym widgecie ani aplikacji.

**Decyzja:** oba elementy zostają i dostały testy (`packages/ui/test/ui.test.ts`). Tagi rejestrowane przez `defineElements()` są częścią publicznego kontraktu, tak jak atrybuty widgetów.

**Po co:** `ui` wczytuje się na cudzych stronach i rejestruje wszystkie tagi. Strona, która użyła `<bookme-chip>`, zepsułaby się po jego usunięciu, a CLAUDE.md zakazuje takich zmian.

**Odrzucone:** usunięcie dla mniejszego pliku. Oszczędność to ok. 1 KiB gzip.

**Skutki:** nowy element design systemu to decyzja na zawsze. Dodawaj go dopiero, gdy jest potrzebny.
