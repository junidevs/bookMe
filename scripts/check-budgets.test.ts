import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { check, gzipKiB, type Budget } from './check-budgets.ts';

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'budgets-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const budget = (maxKiB: number): Budget => ({
  name: 'calendar',
  dir: 'mfe',
  match: (p) => p.endsWith('index.js'),
  maxKiB,
});

test('passes within the budget and fails above it', () => {
  // Random-looking text compresses badly, so its gzip size is close to its length.
  const big = Array.from({ length: 4000 }, (_, i) => ((i * 2654435761) >>> 0).toString(36)).join(
    '',
  );
  const root = tree({ 'mfe/v1/1.0.0/index.js': big });
  const kib = gzipKiB(big);
  assert.equal(check(root, [budget(kib + 1)])[0]?.ok, true);
  assert.equal(check(root, [budget(kib - 1)])[0]?.ok, false);
});

test('skips an output that was not built, but fails when the file is missing from a build', () => {
  const root = tree({ 'mfe/other.txt': 'x' });
  assert.deepEqual(check(root, [{ ...budget(10), dir: 'not-built' }])[0], {
    name: 'calendar',
    kib: null,
    maxKiB: 10,
    ok: true,
  });
  assert.equal(check(root, [budget(10)])[0]?.ok, false);
});
