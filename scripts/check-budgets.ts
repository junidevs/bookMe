/**
 * Size budgets of what users download, gzip level 9, after `pnpm build`.
 *
 *   node scripts/check-budgets.ts
 *
 * Widgets land on other people's sites and three.js is the largest download of the booking page,
 * so a budget turns an accidental dependency into a failing check instead of a slower page.
 * Outputs that were not built (e.g. a pull request that did not touch them) are skipped.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export interface Budget {
  name: string;
  /** Folder to search, relative to the repository. */
  dir: string;
  /** Which `.js` file in the folder is meant. */
  match: (path: string, source: string) => boolean;
  /** Largest allowed size in KiB after gzip. */
  maxKiB: number;
}

export interface Result {
  name: string;
  kib: number | null;
  maxKiB: number;
  file?: string;
  ok: boolean;
}

const versioned = (path: string) => /[\\/]v1[\\/]\d+\.\d+\.\d+[\\/]index\.js$/.test(path);

/** Measured on 16.12.2026 and given about 15% of room. Raise a budget only on purpose. */
export const budgets: readonly Budget[] = [
  { name: 'design system (ui)', dir: 'packages/ui/dist/mfe', match: versioned, maxKiB: 11 },
  {
    name: 'loader',
    dir: 'modules/loader/dist/mfe',
    match: (p) => p.endsWith('loader.js'),
    maxKiB: 12,
  },
  { name: 'calendar (Solid)', dir: 'modules/calendar/dist/mfe', match: versioned, maxKiB: 28 },
  {
    name: 'booking form (Angular)',
    dir: 'modules/booking-form/dist/mfe',
    match: versioned,
    maxKiB: 60,
  },
  { name: 'reviews (Svelte)', dir: 'modules/reviews/dist/mfe', match: versioned, maxKiB: 37 },
  {
    // The plan allows 154 KB for three.js with the scene.
    name: 'three.js + scene',
    dir: 'apps/web/.next/static/chunks',
    match: (_p, source) => source.includes('WebGLRenderer'),
    maxKiB: 154,
  },
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.js') ? [path] : [];
  });
}

export const gzipKiB = (data: Buffer | string): number =>
  gzipSync(data, { level: 9 }).length / 1024;

export function check(root: string, list: readonly Budget[] = budgets): Result[] {
  return list.map((budget) => {
    const dir = join(root, budget.dir);
    if (!existsSync(dir)) return { name: budget.name, kib: null, maxKiB: budget.maxKiB, ok: true };
    const found = files(dir).find((path) => budget.match(path, readFileSync(path, 'utf8')));
    if (!found) return { name: budget.name, kib: null, maxKiB: budget.maxKiB, ok: false };
    const kib = gzipKiB(readFileSync(found));
    return {
      name: budget.name,
      kib,
      maxKiB: budget.maxKiB,
      file: relative(root, found),
      ok: kib <= budget.maxKiB,
    };
  });
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const results = check(root);
  for (const r of results) {
    const size = r.kib === null ? (r.ok ? 'not built' : 'MISSING') : `${r.kib.toFixed(1)} KiB`;
    console.log(
      `${r.ok ? 'ok  ' : 'FAIL'}  ${r.name.padEnd(24)} ${size.padStart(10)} / ${r.maxKiB} KiB`,
    );
  }
  if (results.some((r) => !r.ok)) {
    console.error(
      'A size budget is exceeded (or its file is missing). See scripts/check-budgets.ts.',
    );
    process.exit(1);
  }
}
