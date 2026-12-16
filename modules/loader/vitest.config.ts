import { msw } from 'msw/vite';
import { defineConfig, mergeConfig } from 'vitest/config';
import { browserTestConfig } from '@bookme/widget-kit/build';

export default defineConfig(async () =>
  mergeConfig(await browserTestConfig(), { plugins: [msw({ mode: 'worker-only' })] }),
);
