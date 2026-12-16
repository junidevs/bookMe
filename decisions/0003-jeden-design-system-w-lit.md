# 0003. Jeden design system w Lit

**Status:** przyjęta, 2026-12

**Kontekst:** siedem frameworków (React, Vue, Solid, Angular, Svelte, Nest, Lit) i wygląd, który ma się nie rozjeżdżać.

**Decyzja:** `packages/ui` to Web Components w Lit z tokenami w CSS (`light-dark()`), wczytywane raz na stronę przez loader. Cudza strona zmienia akcent i zaokrąglenie przez `--bookme-accent` i `--bookme-radius`. CSS modułów buduje się z `cssTarget` chrome123, firefox120 i safari17.5, bo dla starszych celów minifikator psuje `light-dark()`.

**Skutki:** jedna implementacja przycisków, pól i pigułek. Widgety dziedziczą krój cudzej strony; Hanken Grotesk wczytują tylko nasze strony.
