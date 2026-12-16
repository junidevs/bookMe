# 0017. 8 ms budget per frame and automatic quality reduction

**Status:** accepted, 2026-12

**Context:** the plan requires at most 8 ms of CPU per frame with a fourfold slowdown.

**Decision:**

- Materials are compiled at start-up (`renderer.compile`).
- The shadow is redrawn only when something that casts it moves.
- Static meshes and every chair are merged into one mesh per material.
- Frames are drawn only during motion.
- When the average of the last frames goes over 8 ms, the scene switches to a 1024 shadow map and a resolution of 1 (`data-quality="reduced"`).

**Why:** a smooth scene on weaker phones without a separate "lite" version. Zero work at rest.

**Rejected:** a fixed low quality for everyone (ugly on powerful computers); detecting the device by user agent (guesswork).

**Consequences:** the e2e test accepts both qualities, so it guards the mechanism, not the time itself. The time is measured separately, in `docs/performance.md`.
