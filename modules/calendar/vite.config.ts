import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import { widgetConfig } from '@bookme/widget-kit/build';

export default defineConfig(
  widgetConfig({
    name: 'calendar',
    root: fileURLToPath(new URL('.', import.meta.url)),
    entry: 'src/entry.tsx',
    plugins: [solid()],
  }),
);
