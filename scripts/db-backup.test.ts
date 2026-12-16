import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { decrypt, encrypt } from './db-backup.ts';

const key = randomBytes(32);
const dump = Buffer.from('PGDMP… customer ola@example.com');

test('a backup decrypts to the same bytes and does not contain them in clear', () => {
  const file = encrypt(dump, key);
  assert.equal(file.includes(Buffer.from('ola@example.com')), false);
  assert.deepEqual(decrypt(file, key), dump);
});

test('two backups of the same data differ (fresh IV)', () => {
  assert.notDeepEqual(encrypt(dump, key), encrypt(dump, key));
});

test('a changed byte or a wrong key is refused', () => {
  const file = encrypt(dump, key);
  const tampered = Buffer.from(file);
  tampered[10] = (tampered[10] ?? 0) ^ 1;
  assert.throws(() => decrypt(tampered, key));
  assert.throws(() => decrypt(file, randomBytes(32)));
  assert.throws(() => decrypt(Buffer.from('not a backup'), key));
});
