import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { test } from 'node:test';
import { safeJoin } from './static-server.ts';

const root = resolve('/srv/site');
const inside = (path: string | null) => path === null || path.startsWith(root + sep);

test('never leaves the root', () => {
  for (const attempt of [
    '../etc/passwd',
    '%2e%2e/%2e%2e/etc/passwd',
    '..%2f..%2fetc',
    '/../../x',
  ]) {
    assert.ok(inside(safeJoin(root, attempt)), attempt);
  }
  assert.equal(safeJoin(root, 'a\0b'), null);
  assert.equal(
    safeJoin(root, 'mfe/calendar/v1/manifest.json'),
    resolve(root, 'mfe/calendar/v1/manifest.json'),
  );
});

test('a malformed escape is refused instead of throwing', () => {
  for (const attempt of ['%E0%A4%A', '%', 'mfe/%zz/index.js']) {
    assert.equal(safeJoin(root, attempt), null, attempt);
  }
});
