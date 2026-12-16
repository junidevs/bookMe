import assert from 'node:assert/strict';
import { test } from 'node:test';
import { envFiles, parseEnv, ports } from './dev.ts';

test('reads .env lines', () => {
  assert.deepEqual(parseEnv('# c\nA=1\n B = two words \r\nbad line\n'), { A: '1', B: 'two words' });
});

test('gives the API and dev-idp the same client secret and matching URLs', () => {
  const files = envFiles('s'.repeat(32));
  const api = files['apps/api/.env'] ?? {};
  const idp = files['apps/dev-idp/.env'] ?? {};
  assert.equal(api['OIDC_CLIENT_SECRET'], idp['IDP_CLIENT_SECRET']);
  assert.equal(api['OIDC_ISSUER'], idp['IDP_ISSUER']);
  assert.equal(idp['IDP_REDIRECT_URIS'], `${api['PUBLIC_URL']}/api/auth/callback`);
  assert.equal(api['OIDC_INTERNAL_URL'], `http://127.0.0.1:${ports.idp}/idp`);
});
