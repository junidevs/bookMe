# 0027. Images in Next without optimisation

**Status:** accepted, 2026-12

**Context:** the site does not use `<Image>`, and the Next optimiser pulls in `sharp`, a native module that broke the arm64 image.

**Decision:** `images: { unoptimized: true }` in `apps/web/next.config.ts`, and `sharp` is removed from the image.

**Why:** no `/_next/image` endpoint, which means a smaller attack surface. No native module in the image. The scene's fallback images are ready in `public/salon/` anyway.

**Consequences:** if the site ever gets photos from a CMS, this decision has to be revisited.
