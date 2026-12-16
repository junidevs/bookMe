import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { widgetConfig } from '@bookme/widget-kit/build';

export default defineConfig(
  widgetConfig({
    name: 'reviews',
    root: fileURLToPath(new URL('.', import.meta.url)),
    plugins: [svelte({ compilerOptions: { customElement: false } })],
  }),
);
