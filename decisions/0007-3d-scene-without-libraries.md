# 0007. 3D scene in plain three.js

**Status:** accepted, 2026-12

**Context:** the scene decorates the booking page and must not delay the booking itself.

**Decision:** three.js 0.187 without React Three Fiber, GSAP or Anime.js. The motion is written in the scene (`motion.ts`). The salon is built from code, without external models or textures. three.js is fetched after the page has loaded, and until then a placeholder image is shown. With `prefers-reduced-motion`, data saving or no WebGL, three.js is not fetched at all. Frames are drawn only while something is moving.

**Consequences:** about 151 KB gzip for three.js together with the scene. The placeholder images have to be refreshed with `pnpm scene:images` after the scene changes.
