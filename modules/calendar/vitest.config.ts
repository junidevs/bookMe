import { msw } from 'msw/vite';
import { defineConfig, mergeConfig } from 'vitest/config';
import solid from 'vite-plugin-solid';
import { browserTestConfig } from '@bookme/widget-kit/build';

export default defineConfig(async () =>
  mergeConfig(await browserTestConfig(), {
    plugins: [solid(), msw({ mode: 'worker-only' })],
    define: { __BOOKME_VERSION__: JSON.stringify('0.0.0-test') },
    // Tests run in a real browser; this only stops vite-plugin-solid from asking for jsdom.
    test: { environment: 'node' },
  }),
);
