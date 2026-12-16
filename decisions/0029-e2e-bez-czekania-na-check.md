# 0029. e2e w CI startuje bez czekania na `check`

**Status:** przyjęta, 2026-12

**Kontekst:** job e2e miał `needs: [check]`, czyli czekał na lint, typy i testy na Linuksie, Windows i macOS. macOS kończy najpóźniej, a e2e i tak samo buduje aplikację.

**Decyzja:** e2e nie ma `needs`. Job klastra nadal czeka na e2e, bo jest najdroższy.

**Po co:** najcenniejsze testy (rezerwacja w pięciu przeglądarkach) dają wynik kilka minut wcześniej.

**Odrzucone:** zostawienie kolejności, żeby oszczędzać minuty przy PR z błędem lintu. W publicznym repo minuty na Linuksie są darmowe, a czas programisty nie.

**Skutki:** PR z błędem typów i tak uruchomi e2e. Przy prywatnym repo z płatnymi minutami warto do tej decyzji wrócić.
