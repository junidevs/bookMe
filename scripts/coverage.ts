/**
 * Test coverage of every package, with a floor that a change may not go below.
 *
 *   node scripts/coverage.ts            # after `pnpm build`; the API also needs TEST_DATABASE_URL
 *
 * Vitest packages run with `@vitest/coverage-v8`, browser tests in Chromium only (V8 coverage
 * comes from Chromium's profiler). `node --test` packages use Node's built-in coverage. Each
 * package writes `coverage/`; this script prints one table and fails below a floor.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Totals {
  lines: number;
  branches: number;
  functions: number;
}

export interface Target {
  name: string;
  dir: string;
  runner: 'vitest' | 'node';
  /** Test files (node) or extra Vitest arguments. */
  args: readonly string[];
  /** Source measured, relative to the package. */
  include: readonly string[];
  /** Lowest allowed line and branch coverage, in percent. */
  floor: { lines: number; branches: number };
  env?: Record<string, string>;
}

/**
 * Floors are the coverage measured on 16.12.2026, rounded down to 5. A change may add code without
 * tests only within that room; raising a floor is welcome, lowering one is a decision.
 */
export const targets: readonly Target[] = [
  {
    name: 'api',
    dir: 'apps/api',
    runner: 'vitest',
    args: process.env['TEST_DATABASE_URL']
      ? ['--project', 'unit', '--project', 'integration']
      : ['--project', 'unit'],
    include: ['src/**'],
    floor: process.env['TEST_DATABASE_URL']
      ? { lines: 85, branches: 70 }
      : { lines: 0, branches: 0 },
  },
  {
    name: 'contracts',
    dir: 'packages/contracts',
    runner: 'vitest',
    args: [],
    // Without `src/mocks/`: the mock API is a test tool.
    include: ['src/*.ts'],
    floor: { lines: 90, branches: 85 },
  },
  {
    name: 'i18n',
    dir: 'packages/i18n',
    runner: 'vitest',
    args: [],
    include: ['src/**'],
    floor: { lines: 85, branches: 60 },
  },
  ...(
    [
      ['ui', 'packages/ui', 90, 60],
      ['widget-kit', 'packages/widget-kit', 90, 60],
      ['loader', 'modules/loader', 85, 70],
      ['calendar', 'modules/calendar', 90, 75],
      ['booking-form', 'modules/booking-form', 95, 65],
      ['reviews', 'modules/reviews', 95, 95],
    ] as const
  ).map(([name, dir, lines, branches]): Target => ({
    name,
    dir,
    runner: 'vitest',
    args: [],
    include: ['src/**'],
    floor: { lines, branches },
    env: { BOOKME_TEST_BROWSERS: 'chromium' },
  })),
  {
    name: 'web (logic)',
    dir: 'apps/web',
    runner: 'node',
    args: ['src/**/*.test.ts'],
    include: ['src/**'],
    floor: { lines: 75, branches: 85 },
  },
  {
    name: 'panel (logic)',
    dir: 'apps/panel',
    runner: 'node',
    args: ['scripts/*.test.ts', 'app/**/*.test.ts'],
    include: ['scripts/**', 'app/**'],
    floor: { lines: 85, branches: 95 },
  },
  {
    name: 'dev-idp',
    dir: 'apps/dev-idp',
    runner: 'node',
    args: ['test/**/*.test.ts'],
    include: ['src/**'],
    floor: { lines: 40, branches: 60 },
  },
  {
    name: 'scripts',
    dir: '.',
    runner: 'node',
    args: ['scripts/**/*.test.ts'],
    include: ['scripts/**'],
    floor: { lines: 45, branches: 80 },
  },
];

const pct = (hit: number, found: number) => (found === 0 ? 100 : (hit / found) * 100);

/** Sums an lcov file: line, branch and function hits over everything it lists. */
export function parseLcov(lcov: string): Totals {
  const sum = { LF: 0, LH: 0, BRF: 0, BRH: 0, FNF: 0, FNH: 0 };
  for (const line of lcov.split('\n')) {
    const [key, value] = line.trim().split(':');
    if (key && key in sum) sum[key as keyof typeof sum] += Number(value);
  }
  return {
    lines: pct(sum.LH, sum.LF),
    branches: pct(sum.BRH, sum.BRF),
    functions: pct(sum.FNH, sum.FNF),
  };
}

/** Reads Vitest's `json-summary`. */
export function parseSummary(json: string): Totals {
  const total = (
    JSON.parse(json) as { total: Record<'lines' | 'branches' | 'functions', { pct: number }> }
  ).total;
  return {
    lines: total.lines.pct,
    branches: total.branches.pct,
    functions: total.functions.pct,
  };
}

export function belowFloor(totals: Totals, floor: Target['floor']): string[] {
  const problems: string[] = [];
  if (totals.lines < floor.lines)
    problems.push(`lines ${totals.lines.toFixed(1)}% < ${floor.lines}%`);
  if (totals.branches < floor.branches)
    problems.push(`branches ${totals.branches.toFixed(1)}% < ${floor.branches}%`);
  return problems;
}

function vitestBin(dir: string): string {
  const require = createRequire(join(dir, 'package.json'));
  return join(require.resolve('vitest/package.json'), '..', 'vitest.mjs');
}

function run(target: Target, repo: string): Totals | string {
  const dir = join(repo, target.dir);
  const out = join(dir, 'coverage');
  rmSync(out, { recursive: true, force: true });
  const args =
    target.runner === 'vitest'
      ? [
          vitestBin(dir),
          'run',
          ...target.args,
          '--coverage.enabled',
          '--coverage.provider=v8',
          '--coverage.reporter=json-summary',
          '--coverage.reporter=text-summary',
          `--coverage.reportsDirectory=${out}`,
          ...target.include.map((glob) => `--coverage.include=${glob}`),
        ]
      : [
          '--test',
          '--experimental-test-coverage',
          ...target.include.map((glob) => `--test-coverage-include=${glob}`),
          '--test-coverage-exclude=**/*.test.ts',
          '--test-coverage-exclude=**/node_modules/**',
          '--test-reporter=dot',
          '--test-reporter-destination=stdout',
          '--test-reporter=lcov',
          `--test-reporter-destination=${join(out, 'lcov.info')}`,
          ...target.args,
        ];
  mkdirSync(out, { recursive: true });
  const result = spawnSync(process.execPath, args, {
    cwd: dir,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, ...target.env },
  });
  if (result.status !== 0) return `tests failed (exit ${result.status})`;
  const summary = join(out, 'coverage-summary.json');
  const lcov = join(out, 'lcov.info');
  if (existsSync(summary)) return parseSummary(readFileSync(summary, 'utf8'));
  if (existsSync(lcov)) return parseLcov(readFileSync(lcov, 'utf8'));
  return 'no coverage report';
}

function main(): void {
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const only = process.argv.slice(2);
  const rows: string[] = [];
  let failed = false;
  for (const target of targets) {
    if (only.length > 0 && !only.includes(target.name)) continue;
    console.log(`\n▸ ${target.name}`);
    const totals = run(target, repo);
    if (typeof totals === 'string') {
      failed = true;
      rows.push(`| ${target.name} | | | | ${totals} |`);
      continue;
    }
    const problems = belowFloor(totals, target.floor);
    if (problems.length > 0) failed = true;
    rows.push(
      `| ${target.name} | ${totals.lines.toFixed(1)} | ${totals.branches.toFixed(1)} | ${totals.functions.toFixed(1)} | ${problems.length > 0 ? `below the floor: ${problems.join(', ')}` : `ok (floor ${target.floor.lines}/${target.floor.branches})`} |`,
    );
  }
  console.log('\n| package | lines % | branches % | functions % | |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const row of rows) console.log(row);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
