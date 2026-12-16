/**
 * Shared Vite configuration of a module: one ES file per version and a manifest with its
 * SHA-384, e.g. dist/mfe/calendar/v1/1.2.3/index.js and dist/mfe/calendar/v1/manifest.json.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PluginOption, UserConfig } from 'vite';

/**
 * Older targets make the minifier rewrite `light-dark()`, and widgets lose their colours on
 * foreign pages.
 */
export const browserTargets = ['chrome123', 'firefox120', 'safari17.5'];

export interface ModuleManifest {
  name: string;
  version: string;
  /** Relative to the manifest. */
  file: string;
  integrity: string;
}

export function majorOf(version: string): string {
  return `v${version.split('.')[0] ?? '0'}`;
}

/** SRI algorithms browsers accept. BOOKME_SRI_ALGORITHM picks one; SHA-384 by default. */
export const sriAlgorithms = ['sha256', 'sha384', 'sha512'] as const;

export function integrityOf(
  code: Buffer | string,
  algorithm: string = process.env['BOOKME_SRI_ALGORITHM'] ?? 'sha384',
): string {
  if (!(sriAlgorithms as readonly string[]).includes(algorithm)) {
    throw new Error(`BOOKME_SRI_ALGORITHM must be one of ${sriAlgorithms.join(', ')}`);
  }
  return `${algorithm}-${createHash(algorithm).update(code).digest('base64')}`;
}

/** Writes manifest.json next to the version folders. */
export function writeManifest(root: string, name: string, version: string): ModuleManifest {
  const moduleDir = join(root, 'dist', 'mfe', name, majorOf(version));
  const file = `${version}/index.js`;
  const manifest: ModuleManifest = {
    name,
    version,
    file,
    integrity: integrityOf(readFileSync(join(moduleDir, file))),
  };
  mkdirSync(moduleDir, { recursive: true });
  writeFileSync(join(moduleDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export interface WidgetBuildOptions {
  name: string;
  /** Folder of the module (holds package.json). */
  root: string;
  entry?: string;
  plugins?: PluginOption[];
}

export function widgetConfig(options: WidgetBuildOptions): UserConfig {
  const pkg = JSON.parse(readFileSync(join(options.root, 'package.json'), 'utf8')) as {
    version: string;
  };
  const { version } = pkg;
  return {
    root: options.root,
    plugins: [
      ...(options.plugins ?? []),
      {
        name: 'bookme-module-manifest',
        apply: 'build',
        closeBundle() {
          const manifest = writeManifest(options.root, options.name, version);
          console.log(`${manifest.name} ${manifest.version} ${manifest.integrity}`);
        },
      },
    ],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      __BOOKME_VERSION__: JSON.stringify(version),
    },
    build: {
      target: browserTargets,
      cssTarget: browserTargets,
      outDir: join('dist', 'mfe', options.name, majorOf(version), version),
      emptyOutDir: true,
      copyPublicDir: false,
      cssCodeSplit: false,
      sourcemap: false,
      lib: {
        entry: options.entry ?? 'src/entry.ts',
        formats: ['es'],
        fileName: () => 'index.js',
      },
      rolldownOptions: {
        output: { codeSplitting: false },
      },
    },
  };
}

const testBrowsers = ['chromium', 'firefox', 'webkit'] as const;
type TestBrowser = (typeof testBrowsers)[number];

/**
 * Browsers for component tests, from BOOKME_TEST_BROWSERS (e.g. `chromium,firefox,webkit`).
 * Chromium alone by default, so a local run stays fast; CI runs all three, because widgets land
 * on other sites in every engine.
 */
export function testBrowsersFrom(value: string | undefined): TestBrowser[] {
  const names = (value ?? 'chromium')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const unknown = names.filter((name) => !(testBrowsers as readonly string[]).includes(name));
  if (unknown.length > 0) {
    throw new Error(
      `BOOKME_TEST_BROWSERS: unknown ${unknown.join(', ')}; use ${testBrowsers.join(', ')}`,
    );
  }
  return names as TestBrowser[];
}

/** Vitest in real browsers through Playwright. */
export async function browserTestConfig(): Promise<UserConfig> {
  const { playwright } = await import('@vitest/browser-playwright');
  const browsers = testBrowsersFrom(process.env['BOOKME_TEST_BROWSERS']);
  return {
    test: {
      browser: {
        enabled: true,
        headless: true,
        provider: playwright(),
        instances: browsers.map((browser) => ({ browser })),
        screenshotFailures: false,
      },
    },
  } as UserConfig;
}
