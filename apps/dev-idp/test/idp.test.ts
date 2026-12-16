import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { assertLocal, createIdp } from '../src/idp.ts';

test('refuses to run outside localhost', () => {
  assert.throws(() => assertLocal('https://idp.example.com', undefined), /only runs on localhost/);
  assert.throws(() => assertLocal('http://localhost:4000/idp', 'production'), /only runs/);
  assert.doesNotThrow(() => assertLocal('http://localhost:8080/idp', undefined));
});

test('serves discovery under its mount path', async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const issuer = `http://localhost:${port}/idp`;
  server.on(
    'request',
    createIdp({
      issuer,
      clientId: 'bookme-panel',
      clientSecret: 'a-local-secret-of-32-characters!!',
      redirectUris: ['http://localhost:8080/api/auth/callback'],
    }),
  );
  try {
    const response = await fetch(`http://127.0.0.1:${port}/idp/.well-known/openid-configuration`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { issuer: string; authorization_endpoint: string };
    assert.equal(body.issuer, issuer);
    assert.equal(body.authorization_endpoint, `${issuer}/auth`);
  } finally {
    server.close();
  }
});
