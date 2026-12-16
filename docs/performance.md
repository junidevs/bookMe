# Performance

Measured on 16 December 2026 on Windows 11, Node 24.21 and Playwright 1.66. The scene ran in Chromium with software WebGL (SwiftShader), as in CI. I did not test a real GPU or a phone (see "What I did not check").

## What the browser downloads

Sizes after gzip. `pnpm budgets` checks them in CI after every build (`scripts/check-budgets.ts`), and `e2e/tests/perf.spec.ts` measures them in the real page.

| Part                                                     | Now         | Budget  | When it is downloaded                                   |
| -------------------------------------------------------- | ----------- | ------- | ------------------------------------------------------- |
| `ui` (Lit, design system)                                | 9.0 KiB     | 11 KiB  | once per page, when the first widget nears the viewport |
| `loader`                                                 | 10.5 KiB    | 12 KiB  | immediately; on someone else's site, the only script    |
| `calendar` (Solid)                                       | 24.0 KiB    | 28 KiB  | when it nears the viewport                              |
| `booking-form` (Angular)                                 | 51.5 KiB    | 60 KiB  | when it nears the viewport                              |
| `reviews` (Svelte)                                       | 31.8 KiB    | 37 KiB  | when it nears the viewport                              |
| three.js together with the scene                         | 147.7 KiB   | 154 KiB | after the `load` event, when the browser is idle        |
| all JS needed for a booking, without three.js and Sentry | 252–268 KiB | 300 KiB |                                                         |

Conclusions:

- **The heaviest widget is the Angular one.** A form with two fields weighs twice as much as the calendar. That is the cost of the required framework. It would only be smaller if rewritten in a lighter framework, which the plan does not allow.
- **three.js does not block booking.** It is downloaded once, after `load`. It is not downloaded at all with `prefers-reduced-motion`, in data saver mode or without WebGL; three tests in `perf.spec.ts` check this.
- **Sentry is not downloaded without `SENTRY_DSN`.**

## 3D scene

### What is on screen

Data from `renderer.info`. The scene writes it on the canvas (`data-draw-calls`, `data-triangles` and others), and `scene.spec.ts` enforces the limits.

| View                             | Draw calls | Triangles | Geometries | Textures |
| -------------------------------- | ---------- | --------- | ---------- | -------- |
| salon at rest, desktop           | 27         | 70k       | 67         | 9        |
| salon after full camera movement | 58         | 144k      | 67         | 9        |
| salon, Pixel 7                   | 32–63      | 71k–145k  | 67         | 9        |
| scale model                      | 65         | 54k       |            |          |
| **limit in the test**            | **80**     | **180k**  | **90**     | **12**   |

There are few draw calls because static meshes are merged into one per material, and the 190 wall slats are a single `InstancedMesh`. The rounded boxes (`RoundedBoxGeometry`) have the most triangles.

### CPU time per frame

Measured in the scene (`render` plus the motion update, without the GPU). CPU slowdown through CDP (`Emulation.setCPUThrottlingRate`). The plan requires at most 8 ms at a fourfold slowdown.

| Device                        | Slowdown | Average | Slowest frame         | Quality                           |
| ----------------------------- | -------- | ------- | --------------------- | --------------------------------- |
| desktop 1280 × 724            | 1×       | 0.75 ms | 2.1 ms                | full                              |
| desktop 1280 × 724            | 4×       | 4.9 ms  | 8.5 ms                | full                              |
| desktop                       | 6×       | 9.1 ms  |                       | lowered automatically             |
| Pixel 7 (824 × 660 px canvas) | 1×       | 0.5 ms  |                       | full                              |
| Pixel 7                       | 4×       | 4.7 ms  | 8.6 ms                | full                              |
| Pixel 7                       | 6×       | 6.7 ms  |                       | lowered automatically (412 × 330) |
| scale model 636 × 640         | 1×       |         | 12.2 ms (first frame) | full                              |

The average fits within the budget with room to spare. Individual frames above 8 ms are mostly the first frame after the sun changes, when the shadow map has to be drawn. When the average of the recent frames exceeds 8 ms, the scene switches on its own to a 1024 shadow map and resolution 1 ([decision 0017](../decisions/0017-frame-budget-and-quality-fallback.md)).

### Time to rest and start-up

- The scene appears 0.8–1.2 s after the page is opened. Until then a placeholder image is shown, and the booking card already works.
- Every movement ends within 1.8–2.4 s; the plan allows 5 s. At rest the scene draws no frames at all (test "comes to rest within 5 seconds").

## What could help if real devices showed a problem

In order of the biggest gain. According to the measurements, none of these changes is needed today.

1. **Fewer segments in `RoundedBoxGeometry`** for small elements (bottles, bowls, armrests). They produce most of the triangles; the wall slats and leaves are already `InstancedMesh`.
2. **`renderer.forceContextLoss()` in `dispose()`.** Today the scene releases the geometries, materials, textures and the renderer. Forcing context loss would also free the GPU immediately in Safari, which holds on to contexts longer.
3. **A 1024 shadow map from the start on phones with small screens.** Today it is only lowered by the frame time measurement.
4. **KTX2 instead of a canvas for the terrazzo.** Today the texture is generated at start-up (1100 chips). KTX2, however, requires a new package and a binary file in the repo.

## How to reproduce it

```bash
pnpm build && pnpm budgets
BOOKME_PORT=38080 BOOKME_EMBED_PORT=38081 pnpm test:e2e --project=chromium --project=mobile perf scene
```

The scene test prints `salon: {"calls":…,"triangles":…}`. The frame time with slowdown is shown by the test "keeps a frame within 8 ms of CPU at 4× slowdown" (`data-frame-average` and `data-frame-max` on the canvas).

## What I did not check

- **Real GPUs and phones.** SwiftShader renders graphics on the CPU, so it measures only JS time and says nothing about GPU time, temperature or battery.
- **3D in Firefox and Safari.** Headless WebGL is often unavailable there, so the scene tests are skipped. The page then shows a placeholder image, which the test "booking works without WebGL" checks in all projects.
- **Core Web Vitals from real user traffic.** The site has no traffic and no metrics collection; that is stage P4, "when traffic justifies it".
