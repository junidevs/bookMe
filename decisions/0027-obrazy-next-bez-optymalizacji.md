# 0027. Obrazy w Next bez optymalizacji

**Status:** przyjęta, 2026-12

**Kontekst:** strona nie używa `<Image>`, a optymalizator Next ciągnie `sharp`, moduł natywny, który psuł obraz arm64.

**Decyzja:** `images: { unoptimized: true }` w `apps/web/next.config.ts`, a `sharp` jest usuwany z obrazu.

**Po co:** brak endpointu `/_next/image`, czyli mniejsza powierzchnia ataku. Brak modułu natywnego w obrazie. Obrazy zastępcze sceny i tak są gotowe w `public/salon/`.

**Skutki:** gdyby strona kiedyś dostała zdjęcia z CMS, trzeba wrócić do tej decyzji.
