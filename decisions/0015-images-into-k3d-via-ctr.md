# 0015. Images loaded into k3d with `ctr import`

**Status:** accepted, 2026-12

**Context:**

- `k3d image import` on Windows breaks paths with a drive letter.
- With the containerd image store in Docker Desktop, it does not load multi-platform indexes.
- k3d reported success despite an error.

**Decision:** `scripts/start.ts` saves the image with `docker save --platform linux/<arch>`, copies it to the node and loads it with `ctr -n k8s.io images import`. It then checks `crictl images`.

**Why:** `pnpm start` works the same on Windows, macOS and Linux. A failed load shows up straight away, not as `ImagePullBackOff`.

**Consequences:** start-up takes a little longer, because the images are copied in full.
