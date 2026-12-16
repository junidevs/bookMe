/**
 * Copies the built loader to the one stable address foreign pages use:
 * dist/mfe/loader/v1/loader.js. Versioned copies stay next to it.
 */
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  version: string;
};
const dir = join(root, 'dist', 'mfe', 'loader', `v${version.split('.')[0]}`);
copyFileSync(join(dir, version, 'index.js'), join(dir, 'loader.js'));
console.log(`loader ${version} -> ${join('dist', 'mfe', 'loader', 'v1', 'loader.js')}`);
