# 0007. Scena 3D w czystym three.js

**Status:** przyjęta, 2026-12

**Kontekst:** scena jest ozdobą strony rezerwacji i nie może opóźniać samej rezerwacji.

**Decyzja:** three.js 0.187 bez React Three Fiber, GSAP i Anime.js. Ruch jest napisany w scenie (`motion.ts`). Salon powstaje z kodu, bez modeli i tekstur z zewnątrz. three.js pobiera się po wczytaniu strony, a do tego czasu widać obraz zastępczy. Przy `prefers-reduced-motion`, oszczędzaniu danych i braku WebGL three.js w ogóle się nie pobiera. Klatki rysują się tylko podczas ruchu.

**Skutki:** około 151 KB gzip dla three.js razem ze sceną. Obrazy zastępcze trzeba odświeżać przez `pnpm scene:images` po zmianie sceny.
