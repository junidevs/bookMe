import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
// A relative import: widget-kit depends on the tokens of this package, so a package dependency
// back to widget-kit would be a cycle.
import { widgetConfig } from '../widget-kit/build/index.ts';

export default defineConfig(
  widgetConfig({ name: 'ui', root: fileURLToPath(new URL('.', import.meta.url)) }),
);
