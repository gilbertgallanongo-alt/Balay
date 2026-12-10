import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDatabaseSecurity } from '../src/db-security.js';

test('public-key retrieval stays disabled by default', () => {
  assert.deepEqual(localDatabaseSecurity({ DB_HOST: '127.0.0.1' }), {});
});

test('local development can explicitly enable RSA key retrieval', () => {
  assert.deepEqual(localDatabaseSecurity({ DB_HOST: '127.0.0.1', DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' }),
    { allowPublicKeyRetrieval: true });
});

test('remote hosts and production cannot enable local key retrieval', () => {
  for (const env of [
    { DB_HOST: 'example.com' }, { DB_HOST: '127.0.0.1', NODE_ENV: 'production' },
  ]) {
    assert.throws(() => localDatabaseSecurity({ ...env, DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true' }), /loopback/);
  }
});
