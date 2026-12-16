# 0026. Draw budget for the 3D scene

**Status:** accepted, 2026-12

**Context:** frame time in CI depends on the machine and on software WebGL, so it is a poor threshold for tests.

**Decision:**

- After every frame, the scene writes `data-draw-calls`, `data-triangles`, `data-geometries` and `data-textures` from `renderer.info` on the canvas.
- An e2e test enforces the limits: at most 80 draw calls, 180,000 triangles, 90 geometries, 12 textures.

**Why:** these numbers do not depend on the hardware, and they grow when someone adds meshes without merging them or forgets to dispose of a geometry.

**Consequences:** today the scene has about 58 draw calls and 144,000 triangles after a full camera move. The limits leave headroom for new elements.
