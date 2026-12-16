/**
 * Builds the Angular widget with the Angular CLI (AOT, no `eval`), then lays it out like every
 * other module: dist/mfe/booking-form/v1/<version>/index.js and manifest.json with its SHA-384.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { majorOf, writeManifest } from '@bookme/widget-kit/build';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  version: string;
};
const ng = join(root, 'node_modules', '@angular', 'cli', 'bin', 'ng.js');

rmSync(join(root, 'dist'), { recursive: true, force: true });
execFileSync(process.execPath, [ng, 'build', `--define=__BOOKME_VERSION__='${version}'`], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
});

const built = join(root, 'dist', 'ng');
const scripts = readdirSync(built).filter((f) => f.endsWith('.js'));
if (scripts.length !== 1 || scripts[0] !== 'main.js') {
  throw new Error(`expected one main.js, got: ${scripts.join(', ')}`);
}
const target = join(root, 'dist', 'mfe', 'booking-form', majorOf(version), version);
mkdirSync(target, { recursive: true });
copyFileSync(join(built, 'main.js'), join(target, 'index.js'));
const manifest = writeManifest(root, 'booking-form', version);
console.log(`booking-form ${manifest.version} ${manifest.integrity}`);
