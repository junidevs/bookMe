import assert from 'node:assert/strict';
import { test } from 'node:test';
import { belowFloor, parseLcov, parseSummary, targets } from './coverage.ts';

test('sums every file of an lcov report', () => {
  const lcov = [
    'SF:a.ts',
    'FNF:4',
    'FNH:2',
    'BRF:10',
    'BRH:5',
    'LF:100',
    'LH:80',
    'end_of_record',
    'SF:b.ts',
    'FNF:0',
    'FNH:0',
    'BRF:0',
    'BRH:0',
    'LF:100',
    'LH:100',
    'end_of_record',
  ].join('\n');
  assert.deepEqual(parseLcov(lcov), { lines: 90, branches: 50, functions: 50 });
  assert.deepEqual(parseLcov(''), { lines: 100, branches: 100, functions: 100 });
});

test("reads Vitest's json-summary", () => {
  const summary = JSON.stringify({
    total: {
      lines: { pct: 88.8 },
      statements: { pct: 87 },
      branches: { pct: 73 },
      functions: { pct: 89.3 },
    },
  });
  assert.deepEqual(parseSummary(summary), { lines: 88.8, branches: 73, functions: 89.3 });
});

test('fails below the floor of lines or branches, not on functions', () => {
  const floor = { lines: 85, branches: 70 };
  assert.deepEqual(belowFloor({ lines: 85, branches: 70, functions: 0 }, floor), []);
  assert.deepEqual(belowFloor({ lines: 84.9, branches: 69, functions: 100 }, floor), [
    'lines 84.9% < 85%',
    'branches 69.0% < 70%',
  ]);
});

test('every package with tests has a floor, and names are unique', () => {
  const names = targets.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const target of targets) {
    assert.ok(target.include.length > 0, target.name);
    assert.ok(target.floor.lines >= 0 && target.floor.lines <= 100, target.name);
  }
  for (const dir of ['apps/api', 'apps/web', 'apps/panel', 'modules/calendar', 'packages/ui']) {
    assert.ok(
      targets.some((t) => t.dir === dir),
      dir,
    );
  }
});
