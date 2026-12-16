import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pin, unpinned } from './pin-actions.ts';

const sha = 'a'.repeat(40);

test('finds actions used by tag, skips SHAs and local actions', () => {
  const text = [
    'steps:',
    '  - uses: actions/checkout@v5',
    `  - uses: actions/setup-node@${sha} # v5`,
    '  - uses: ./.github/actions/setup',
    '  - uses: github/codeql-action/init@v4',
  ].join('\n');
  assert.deepEqual(
    unpinned(text).map((u) => `${u.line}:${u.action}@${u.ref}`),
    ['2:actions/checkout@v5', '5:github/codeql-action/init@v4'],
  );
});

test('pins a tag to its SHA and keeps the tag in a comment', () => {
  const asked: string[] = [];
  const text =
    '      - uses: github/codeql-action/analyze@v4\n      - uses: actions/checkout@v5 # old';
  const result = pin(text, (repo, ref) => {
    asked.push(`${repo}@${ref}`);
    return sha;
  });
  assert.equal(
    result,
    `      - uses: github/codeql-action/analyze@${sha} # v4\n      - uses: actions/checkout@${sha} # v5`,
  );
  assert.deepEqual(asked, ['github/codeql-action@v4', 'actions/checkout@v5']);
  assert.deepEqual(unpinned(result), []);
});
