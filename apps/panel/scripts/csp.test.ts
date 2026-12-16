import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { inlineScriptHashes, panelCsp } from './csp.ts';

const sha = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

test('hashes inline scripts and skips external and JSON ones', () => {
  const html =
    '<script type="importmap">{"imports":{}}</script><script type="module" src="/a.js"></script>' +
    '<script>window.__NUXT__={}</script><script type="application/json" id="d">[1]</script>';
  assert.deepEqual(inlineScriptHashes(html), [sha('{"imports":{}}'), sha('window.__NUXT__={}')]);
});

test('allows no inline script without a hash', () => {
  const csp = panelCsp([]);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
});
