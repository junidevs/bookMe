# 0035. Software WebGL draws without multisampling, and motions follow real time

**Status:** accepted, 2026-12

**Context:** the first CI run on GitHub failed the Chromium and phone e2e tests. The runners have no GPU, so Chromium uses SwiftShader, which draws on the CPU. The salon took over a second per frame there. Damping took at most 64 ms of time per frame, so a motion that needs about 20 frames at 60 fps also needed 20 frames at 1 fps, about 20 s. The scene stayed `moving`, and its frames blocked the page's main thread while the booking tests waited for the calendar. The same happens for a real visitor whose browser has no hardware acceleration.

**Decision:**

- Damping steps by the real time since the last frame (`frameStep` in `apps/web/src/scene/motion.ts`), without a cap. `damp` is exact exponential decay, so a long step only moves things further, and every motion ends within 5 s at any frame rate.
- When WebGL reports a software renderer (SwiftShader, llvmpipe, softpipe), the scene is created without multisampling and with a pixel ratio of 1, and the canvas gets `data-renderer="software"`. Both are cheap to decide at start-up: multisampling cannot be changed once the context exists.
- The shadow map and `data-quality="reduced"` still come from the frame budget of [0017](0017-frame-budget-and-quality-fallback.md), so its e2e test still checks that mechanism in CI.

**Why:** the renderer name says for certain that there is no GPU; that is not guessing from the user agent, which 0017 rejected. Without a GPU, every sample and every pixel costs CPU time that the booking page needs.

**Rejected:**

- Opening the booking, panel and accessibility tests with `?no3d`: CI would no longer test the page that visitors get.
- Starting in the full reduced quality on software WebGL: the e2e test of the frame budget would always pass through `quality === 'reduced'` and stop checking the fallback.
- A larger fixed cap on the step: it moves the problem to a slower machine.

**Consequences:** on software WebGL the edges of the scene are not smoothed. `e2e/tests/scene.spec.ts` checks the pixel ratio, the multisampling and the attribute, and `motion.test.ts` checks that damping comes to rest at one frame per second.
