# 0023. Images for arm64 (Graviton), cross-built

**Status:** accepted, 2026-12

**Context:** stage 1 in `docs/aws.md` assumes cheaper Graviton (arm64) servers, but images were built only for amd64.

**Decision:**

- The build stages in `infra/docker/Dockerfile` run on the build platform (`FROM --platform=$BUILDPLATFORM`). Only the final steps run under QEMU emulation.
- Final images must not contain native modules: the build removes unused rollup, oxc and sharp binaries, and then stops if it finds any `.node` file.
- `PLATFORMS=linux/amd64,linux/arm64` in `docker buildx bake` builds both. The release workflow does this with `docker/setup-qemu-action`.

**Why:** one Dockerfile for both architectures. A binary module from the wrong platform cannot slip through silently.

**Rejected:** building everything under QEMU (more than ten times slower); separate arm64 runners (cost and configuration).

**Consequences:** checked locally: the arm64 images of the API and the site ran under QEMU with Postgres. They have not been run on a real Graviton.
