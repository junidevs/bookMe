# 0032. Design system elements stay, even when we do not use them

**Status:** accepted, 2026-12

**Context:** the coverage measurement showed that `<bookme-chip>` and `<bookme-field>` from `packages/ui` are not used in any widget or application.

**Decision:** both elements stay and got tests (`packages/ui/test/ui.test.ts`). The tags registered by `defineElements()` are part of the public contract, just like widget attributes.

**Why:** `ui` loads on other people's sites and registers all the tags. A site that used `<bookme-chip>` would break if it were removed, and CLAUDE.md forbids such changes.

**Rejected:** removing them for a smaller file. The saving is about 1 KiB gzipped.

**Consequences:** a new design system element is a decision for good. Add one only when it is needed.
