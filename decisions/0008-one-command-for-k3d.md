# 0008. One command sets up local Kubernetes

**Status:** accepted, 2026-12

**Context:** the system has to start on a fresh clone with nothing but Node, pnpm and Docker, on three operating systems.

**Decision:** `scripts/start.ts` uses only built-in Node modules. It downloads k3d and kubectl in pinned versions into `.tools/` and checks their SHA-256. It builds the images from a single `Dockerfile` with `docker buildx bake` and deploys the Kustomize `infra/k8s/local`. Pods run without root, with a read-only disk, in the `restricted` profile, with a default-deny NetworkPolicy.

**Consequences:** the same manifests go to production (the `production` and `aws` overlays). Local secrets are in plain text and work only on localhost.
