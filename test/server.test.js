import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/server.js';
import { pool } from '../src/db.js';

test('server serves the public shell and protects account actions', async t => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const home = await fetch(origin);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /aria-label="Main navigation"/);
  assert.match(home.headers.get('content-security-policy'), /https:\/\/unpkg.com/);
  assert.equal((await fetch(origin + '/style.css')).status, 200);
  assert.equal((await fetch(origin + '/app.js')).status, 200);
  assert.match(await (await fetch(origin + '/payment-practice.html')).text(), /Academic simulation only/);
  assert.equal((await fetch(origin + '/payment-practice.js')).status, 200);
  assert.equal(await (await fetch(origin + '/api/auth/me')).text(), 'null');
  assert.equal((await fetch(origin + '/api/auth/logout', { method: 'POST' })).status, 401);
  assert.equal((await fetch(origin + '/api/listings', { method: 'POST' })).status, 401);
  assert.equal((await fetch(origin + '/api/unknown')).status, 404);
  assert.equal((await fetch(origin + '/api/payments')).status, 401);
  assert.equal((await fetch(origin + '/api/payments/webhook', {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,404);
  for (const body of [
    {},
    { email: 'invalid', password: 'example' },
    { email: 'student1@example.com', password: 123 },
    { email: 'student1@example.com', password: 'é'.repeat(37) }
  ]) {
    const response = await fetch(origin + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Invalid credentials' });
  }
  assert.match(await (await fetch(origin+'/architecture')).text(), /System architecture/i);
  assert.match(await (await fetch(origin+'/compare')).text(), /AI Slop/);
});
