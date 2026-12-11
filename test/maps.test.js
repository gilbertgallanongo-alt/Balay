import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request, distance } from '../src/maps.js';

test('location provider responses are cached', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return { ok: true, json: async () => ({ location: 1 }) }; };
  assert.deepEqual(await request('mock:cache', {}, fetcher), { location: 1 });
  await request('mock:cache', {}, fetcher);
  assert.equal(calls, 1);
});

test('offline, non-success and malformed providers return a service error', async () => {
  for (const [key, fetcher] of [
    ['offline', async () => { throw Error('offline'); }],
    ['status', async () => ({ ok: false })],
    ['json', async () => ({ ok: true, json: async () => { throw Error('bad JSON'); } })],
  ]) {
    await assert.rejects(request('mock:' + key, {}, fetcher), { status: 503 });
  }
});

test('distance rejects missing listing coordinates before calling a provider', async () => {
  await assert.rejects(distance(null, null), { status: 400 });
});

test('distance rejects unsupported travel profiles', async () => {
  await assert.rejects(distance(16, 120, 'boat'), { status: 400 });
});
