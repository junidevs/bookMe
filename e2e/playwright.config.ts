import { defineConfig, devices } from 'playwright/test';

/**
 * The whole system in a browser. Against a running bookMe (`pnpm start` or `pnpm dev`):
 *
 *   E2E_BASE_URL=http://localhost:8080 pnpm test:e2e
 *
 * Without E2E_BASE_URL it starts the built apps itself (`pnpm build` first; Docker for Postgres).
 */
const port = Number(process.env['BOOKME_PORT'] ?? 8080);
const baseURL = process.env['E2E_BASE_URL'] ?? `http://localhost:${port}`;
const ci = Boolean(process.env['CI']);
/** Software WebGL, so the 3D scene runs on machines without a GPU, as in CI. */
const webgl = {
  launchOptions: {
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  },
};

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 2 : 4,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 }, ...webgl },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 900 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 900 } },
    },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...webgl } },
    /** Phones in Poland are largely iPhones, where every browser is WebKit. */
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: process.env['E2E_BASE_URL']
    ? undefined
    : {
        command: 'node ../scripts/dev.ts --built',
        url: `${baseURL}/api/v1/businesses/fala`,
        timeout: 180_000,
        reuseExistingServer: !ci,
        stdout: 'pipe',
      },
});
