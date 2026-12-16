# 0003. One design system in Lit

**Status:** accepted, 2026-12

**Context:** seven frameworks (React, Vue, Solid, Angular, Svelte, Nest, Lit) and a look that must not drift apart.

**Decision:** `packages/ui` is Web Components in Lit with tokens in CSS (`light-dark()`), loaded once per page by the loader. Someone else's page changes the accent and corner rounding through `--bookme-accent` and `--bookme-radius`. Module CSS is built with `cssTarget` chrome123, firefox120 and safari17.5, because for older targets the minifier breaks `light-dark()`.

**Consequences:** one implementation of buttons, fields and pills. Widgets inherit the typeface of the host page; only our own pages load Hanken Grotesk.
