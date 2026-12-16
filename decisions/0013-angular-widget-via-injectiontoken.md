# 0013. The Angular widget gets its configuration through `InjectionToken`

**Status:** accepted, 2026-12

**Context:** widget-kit mounts the component with `createComponent`, without a host template. Signal `input()`s then only work with AOT compilation of the host (error NG0950).

**Decision:**

- The configuration (salon, language, API client) goes through an `InjectionToken`.
- `ViewEncapsulation.None`, because widget-kit adds the styles to the shadow root.
- Built with `@angular/build:application`, then the manifest.

**Why:** one `mount` function for all frameworks, with no exceptions for Angular.

**Consequences:** changing the `business` or `lang` attribute mounts the component again instead of updating the input.
