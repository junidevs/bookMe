# 0018. GitHub Actions, release-please and per-part releases

**Status:** accepted, 2026-12

**Context:** actions must be pinned to a SHA, but the plan does not allow querying GitHub from this machine.

**Decision:**

- Workflows use tags, and `node scripts/pin-actions.ts` replaces them with SHAs before the first push. CI rejects unpinned actions.
- release-please keeps a separate version for each part, without the `node-workspace` plugin.
- Images are built only for released parts.

**Why:** I do not guess SHAs. Each part has its own deployment, so a change in `ui` does not force a release of every module.

**Consequences:** the first push without running `pin-actions.ts` will stop CI at the "Names and pinned actions" job.
