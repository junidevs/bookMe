import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forwardedHeaders, requestIdOf } from './forwarded.ts';

test("passes the visitor's address and a valid request ID to the API", () => {
  const incoming = new Headers({
    'x-forwarded-for': '198.51.100.7',
    'x-request-id': 'abc12345-req',
    cookie: 'secret=1',
  });
  assert.deepEqual(forwardedHeaders(incoming), {
    'x-forwarded-for': '198.51.100.7',
    'x-request-id': 'abc12345-req',
  });
});

test('drops a malformed request ID and sends nothing it was not given', () => {
  assert.deepEqual(forwardedHeaders(new Headers({ 'x-request-id': 'bad id\n' })), {});
});

test('keeps a valid incoming request ID and replaces a missing or malformed one', () => {
  assert.equal(requestIdOf(new Headers({ 'x-request-id': 'abc12345-req' })), 'abc12345-req');
  const fresh = requestIdOf(new Headers({ 'x-request-id': 'bad id' }));
  assert.match(fresh, /^[0-9a-f-]{36}$/);
  assert.notEqual(requestIdOf(new Headers()), fresh);
});
