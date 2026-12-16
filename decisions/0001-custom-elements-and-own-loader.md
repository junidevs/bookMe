# 0001. Custom elements and our own loader instead of Module Federation

**Status:** accepted, 2026-12

**Context:** widgets have to work on salon websites that have neither a bundler nor our framework.

**Decision:** every module is a custom element with shadow DOM, built into a single file with the version in the path (`/mfe/<module>/v1/<version>/index.js`). `modules/loader` reads `manifest.json`, fetches the file when the element approaches the screen, and runs it only if the SRI hash matches.

**Consequences:** one `<script>` on someone else's page is enough. Each module has its own framework and deployment. Old versions have to stay on the server (S3) so that pages already open keep working. Modules do not share dependencies, so each one carries its own framework.
