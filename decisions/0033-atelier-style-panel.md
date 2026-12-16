# 0033. "Atelier" style owner panel: black, white and a side menu

**Status:** accepted, 2026-12

**Context:** the repository owner asked for an admin panel in the style of ElevenLabs, as in the 3dmini-store project. Until then the panel was a single page with the agenda and the team in the green palette of the booking page.

**Decision:**

- The panel has its own palette: background `#fafaf9`/`#0a0a0a`, surfaces `#ffffff`/`#141414`, text and accent in ink colour, thin borders `#e7e5e4`/`#262626`, cards with a 24 px radius. Headings have a weight of 600 and tight letter spacing.
- `body` sets the values, because the `@bookme/ui` tokens are in `adoptedStyleSheets` on `:root` and win over the CSS file with the same selector. Variables inherit downwards, so `<bookme-stars>` and the rest of the design system take the panel's colours.
- A side menu (264 px) with the sections "Pulpit" (Dashboard), "Agenda", "Zespół" (Team), "Usługi" (Services) and "Opinie" (Reviews). The section is in `location.hash`, without the Nuxt router. After a section change, focus moves to the page title. Up to 900 px the menu becomes a bar at the top with a scrollable row of links.
- The browser computes the dashboard (`summarizeWeek` in `app/lib/agenda.ts`) from existing endpoints: the agenda for 7 days, the salon data, reviews and the team. Each part can fail on its own and then shows a dash.
- Theme: system, light or dark, in `localStorage` and in `<html data-mode>`. CSS chooses colours through `color-scheme` and `light-dark()`, without inline styles, because the panel's CSP does not allow them.

**Why:** the panel is a work tool, not the salon's shop window. A calm black-and-white palette separates it from the booking page, and the dashboard answers the owner's questions without opening the agenda.

**Rejected:**

- The Geist typeface from 3dmini-store: it is not in the package catalogue. The panel stays with Hanken Grotesk.
- A new endpoint with dashboard numbers: the current data is enough, and the API contract may only be extended, so every endpoint is a commitment for good.
- The Nuxt router with separate pages: the panel is a static SPA under `/panel/`, and the hash needs no changes in nginx or the CSP.
- Editing services and hours in the panel: it needs new write endpoints and authorisation tests. The "Usługi" (Services) view is only a preview and says so plainly.

**Consequences:** the palettes of the panel and the booking page differ. e2e tests reach the agenda and the team through the menu or `#agenda` and `#team`, and axe checks every section in both modes.
