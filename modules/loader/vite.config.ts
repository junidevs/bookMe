import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { widgetConfig } from '@bookme/widget-kit/build';

export default defineConfig(
  widgetConfig({ name: 'loader', root: fileURLToPath(new URL('.', import.meta.url)) }),
);
