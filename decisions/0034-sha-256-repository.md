# 0034. Repository in SHA-256 format

**Status:** accepted, 2026-12

**Context:** the GitHub repository (`junidevs/bookMe`) was created with the SHA-256 object format. Git does not mix formats: a local SHA-1 repo cannot be pushed, and `actions/checkout` before v6.0.3 assumed a SHA-1 repo in CI, so every job failed while fetching the code (`mismatched algorithms: client sha1; server sha256`).

**Decision:**

- The local repo is in SHA-256 too (`git init --object-format=sha256`).
- All workflows use `actions/checkout` v7, which detects the object format itself (a fix from v6.0.3).
- `actions/dependency-review-action` has no moving `v4` tag, so it is pinned to `v4.9.0`.
- Third-party actions stay pinned to 40-character SHAs (`scripts/pin-actions.ts`), because their repositories are in SHA-1.

**Why:** CI fetches the code without workarounds, and the history has one format on GitHub and locally.

**Rejected:**

- Creating the repository again in SHA-1: the owner wants to stay with SHA-256.
- `GIT_DEFAULT_HASH=sha256` in every workflow: it works with the older checkout, but it is a workaround that the new checkout does by itself.

**Consequences:** tools that assume 40-character commit SHAs may get things wrong. Gitleaks v8.28.0 scans SHA-256 history correctly. Any new tool that reads the git history has to be checked against this repository.
