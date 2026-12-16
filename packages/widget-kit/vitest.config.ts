import { defineConfig, mergeConfig } from 'vitest/config';
import { browserTestConfig } from './build/index.ts';

export default defineConfig(async () =>
  mergeConfig(await browserTestConfig(), { define: { __BOOKME_VERSION__: '"0.0.0-test"' } }),
);
