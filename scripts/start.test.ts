import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentPlatform, images, overlay, portFree, sha256, toolset } from './start.ts';

test('maps Node platforms to release names', () => {
  assert.equal(currentPlatform('win32', 'x64'), 'windows-amd64');
  assert.equal(currentPlatform('darwin', 'arm64'), 'darwin-arm64');
  assert.equal(currentPlatform('linux', 'x64'), 'linux-amd64');
  assert.equal(currentPlatform('win32', 'arm64'), null);
});

test('pins a SHA-256 for every tool and platform', () => {
  for (const tool of Object.values(toolset)) {
    for (const sum of Object.values(tool.sha256)) assert.match(sum, /^[0-9a-f]{64}$/);
  }
  assert.equal(
    sha256(new TextEncoder().encode('')),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
  assert.match(toolset.kubectl.url('windows-amd64'), /\/windows\/amd64\/kubectl\.exe$/);
  assert.match(toolset.k3d.url('linux-arm64'), /\/k3d-linux-arm64$/);
});

test('writes the ports and every image tag into the overlay', () => {
  const tags = Object.fromEntries(images.map((name) => [name, `t-${name}`]));
  const yaml = overlay(9080, tags);
  assert.match(yaml, /PUBLIC_URL=http:\/\/localhost:9080\n/);
  assert.match(yaml, /IDP_REDIRECT_URIS=http:\/\/localhost:9080\/api\/auth\/callback/);
  for (const name of images)
    assert.ok(yaml.includes(`- name: bookme/${name}\n    newTag: t-${name}`));
});

test('sees a busy port', async () => {
  const { createServer } = await import('node:net');
  const server = createServer().listen(0, '0.0.0.0');
  await new Promise((r) => server.once('listening', r));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  assert.equal(await portFree(address.port), false);
  server.close();
});
