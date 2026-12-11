import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createListings } from '../src/listings.js';
import { pool } from '../src/db.js';

const listing = { id: 7, landlord_id: 10, name: 'Balay House', address: 'Sample street',
  price: '2500.00', amenities: 'Water', description: 'A room', available: 2, lat: null, lon: null };
const input = { ...listing };

async function harness(t, user, query = async () => [listing]) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = user; next(); });
  app.use('/api/listings', createListings({ query,
    geocodeAddress: async () => ({ lat: 10, lon: 123 }),
    campusDistance: async () => ({ km: 2, profile: 'driving' }),
    createWithCover: async (fields,owner,photo)=>{assert.equal(owner,10);assert.equal(fields[2],'2500.00');assert.equal(photo.type,'image/png');return {id:8,cover_photo_id:9};},
  }));
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (path = '', method = 'GET', body) => fetch(
    `http://127.0.0.1:${server.address().port}/api/listings${path}`,
    { method, headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

test('guests can browse, filter and read details and distance', async t => {
  const calls = [];
  const api = await harness(t, null, async (sql, params) => { calls.push({ sql, params }); return [listing]; });
  const response = await api('?search=Sample&amenity=Water&max=3000');
  assert.equal(response.status, 200);
  assert.deepEqual(calls[0].params, ['%Sample%', '%Sample%', '%Water%', '3000.00']);
  assert.match(calls[0].sql, /archived=false/);
  assert.equal((await api('/7')).status, 200);
  assert.equal((await api('/7/distance')).status, 200);
});

test('all landlord operations reject guests before querying the database', async t => {
  const api = await harness(t, null, async () => { assert.fail('Must not query'); });
  for (const [path, method] of [['/mine','GET'], ['/geocode?address=Sample','GET'], ['', 'POST'], ['/7','PUT'], ['/7','DELETE']]) {
    assert.equal((await api(path, method, ['POST','PUT'].includes(method) ? input : undefined)).status, 401);
  }
});

test('students cannot create listings', async t => {
  const api = await harness(t, { id: 20, role: 'student' }, async () => assert.fail('Must not query'));
  assert.equal((await api('', 'POST', input)).status, 403);
});

test('landlord can only list their own records', async t => {
  const api = await harness(t, { id: 10, role: 'landlord' }, async (sql, params) => {
    assert.match(sql, /landlord_id=\$1/);
    assert.deepEqual(params, [10]);
    return [listing];
  });
  assert.equal((await api('/mine')).status, 200);
});

test('creating a listing binds the session owner instead of body owner', async t => {
  const api = await harness(t, { id: 10, role: 'landlord' }, async () => assert.fail('Unexpected query'));
  assert.equal((await api('', 'POST', input)).status,400);
  const response = await api('', 'POST', { ...input, landlord_id: 999, cover_photo:{mime:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII='} });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id: 8, cover_photo_id:9 });
});

test('cross-owner edits and archive are denied', async t => {
  let calls = 0;
  const api = await harness(t, { id: 99, role: 'landlord' }, async () => { calls++; return [listing]; });
  assert.equal((await api('/7', 'PUT', input)).status, 403);
  assert.equal((await api('/7', 'DELETE')).status, 403);
  assert.equal(calls, 2);
});

test('owner edits and archives use ownership constraints and retain records', async t => {
  const writes = [];
  const api = await harness(t, { id: 10, role: 'landlord' }, async (sql, params) => {
    if (sql.startsWith('SELECT')) return [listing];
    writes.push({ sql, params });
    return { affectedRows: 1 };
  });
  assert.equal((await api('/7', 'PUT', input)).status, 200);
  assert.equal((await api('/7', 'DELETE')).status, 204);
  assert.match(writes[0].sql, /WHERE id=\$11 AND landlord_id=\$12/);
  assert.deepEqual(writes[0].params.slice(-2), [7, 10]);
  assert.match(writes[1].sql, /SET archived=true/);
  assert.deepEqual(writes[1].params, [7, 10]);
});

test('missing listings and invalid IDs return useful client errors', async t => {
  const api = await harness(t, null, async () => []);
  assert.equal((await api('/7')).status, 404);
  assert.equal((await api('/bad-id')).status, 400);
});

test('invalid price, capacity and incomplete coordinates cannot be saved', async t => {
  const api = await harness(t, { id: 10, role: 'landlord' }, async () => assert.fail('Must not write'));
  for (const patch of [{ price: -1 }, { available: 1.5 }, { lat: 10, lon: '' }, { lat: 91, lon: 123 }]) {
    assert.equal((await api('', 'POST', { ...input, ...patch })).status, 400);
  }
});

test('search treats wildcard characters as literal text', async t => {
  const api = await harness(t, null, async (sql, params) => {
    assert.match(sql, /ESCAPE '!'/);
    assert.deepEqual(params, ['%50!%!_!!%', '%50!%!_!!%', '%!_%', 99999999]);
    return [];
  });
  const response = await api('?search=50%25_%21&amenity=_');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test('negative price filter is rejected before querying', async t => {
  const api = await harness(t, null, async () => assert.fail('Must not query'));
  assert.equal((await api('?max=-1')).status, 400);
});

test.after(async () => pool.end());
