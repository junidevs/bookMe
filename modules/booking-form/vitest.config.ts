import { msw } from 'msw/vite';
import { defineConfig, mergeConfig } from 'vitest/config';
import { browserTestConfig } from '@bookme/widget-kit/build';

// Tests compile the component just in time (`@angular/compiler`); the build uses AOT.
export default defineConfig(async () =>
  mergeConfig(await browserTestConfig(), {
    oxc: { decorator: { legacy: true } },
    plugins: [msw({ mode: 'worker-only' })],
    define: { __BOOKME_VERSION__: JSON.stringify('0.0.0-test') },
  }),
);
