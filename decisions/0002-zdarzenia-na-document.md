# 0002. Moduły rozmawiają zdarzeniami na `document`

**Status:** przyjęta, 2026-12

**Kontekst:** kalendarz, formularz, scena 3D i strona muszą się zgrać, a moduły nie mogą importować siebie nawzajem.

**Decyzja:** zdarzenia `bookme:*` z typami w `packages/contracts` (`BookingEventMap`). Ostatnie zdarzenie każdego typu jest pamiętane, a moduł wczytany później dostaje to, które go ominęło. Kalendarz wysyła `bookme:choice-changed`, a strona odpowiada `bookme:choice-requested`. Zatwierdzenie terminu to `bookme:slot-selected`.

**Skutki:** zdarzenia są publicznym API: wolno dodawać pola i typy, nie wolno ich zmieniać ani usuwać.
