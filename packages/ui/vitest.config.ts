import { defineConfig, mergeConfig } from 'vitest/config';
import { browserTestConfig } from '../widget-kit/build/index.ts';

export default defineConfig(async () => mergeConfig(await browserTestConfig(), {}));
