import { svelte } from '@sveltejs/vite-plugin-svelte';
import { msw } from 'msw/vite';
import { defineConfig, mergeConfig } from 'vitest/config';
import { browserTestConfig } from '@bookme/widget-kit/build';

export default defineConfig(async () =>
  mergeConfig(await browserTestConfig(), {
    plugins: [svelte(), msw({ mode: 'worker-only' })],
    define: { __BOOKME_VERSION__: JSON.stringify('0.0.0-test') },
  }),
);
