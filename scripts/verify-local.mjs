import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { chromium } from 'playwright';

const url = new URL(process.env.DATABASE_URL);
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
assert.equal(url.pathname, '/balay_test');
const schema = 'verify_' + randomUUID().replaceAll('-', '');
const control = new pg.Client({ connectionString: url.href });
let server, browser, pool;
await control.connect();
try {
  assert.equal((await control.query('SELECT current_database() AS name')).rows[0].name, 'balay_test');
  await control.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options', '-c search_path=' + schema);
  process.env.DATABASE_URL = url.href;
  process.env.BALAY_ISOLATED_TEST_DATABASE = '1';
  process.env.BALAY_PAYMENT_SANDBOX = '1';
  await import('./migrate-db.js');
  const { spawnSync } = await import('node:child_process');
  function run(file) {
    const result = spawnSync(process.execPath, [file], { stdio: 'inherit' });
    assert.equal(result.status, 0);
  }
  run('scripts/migrate-db.js');
  run('src/seed.js');
  run('scripts/migrate-db.js');
  run('scripts/demo-counts.js');

  ({ pool } = await import('../src/db.js'));
  const { app } = await import('../src/server.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  async function api(path, status, { method = 'GET', token, body, image } = {}) {
    const response = await fetch(base + '/api' + path, {
      method,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(image ? { 'Content-Type': 'image/png' } : body && { 'Content-Type': 'application/json' })
      },
      body: image ?? (body && JSON.stringify(body))
    });
    assert.equal(response.status, status, method + ' ' + path);
    if (status !== 204) return image ? response.json() :
      response.headers.get('content-type')?.includes('json') ? response.json() : response.arrayBuffer();
  }
  const password = 'fictional-test-password';
  async function account(role, alias) {
    const email = alias + '@example.invalid';
    await api('/auth/register', 201, { method: 'POST', body: { name: alias, email, password, role } });
    return (await api('/auth/login', 200, { method: 'POST', body: { email, password } })).token;
  }
  await api('/health', 200);
  assert.ok((await api('/listings?search=Amber', 200)).every(row => row.name.includes('Amber')));
  await api('/rents', 401);
  const owner = await account('landlord', 'verification-owner');
  const other = await account('landlord', 'verification-other-owner');
  let student = await account('student', 'verification-student');
  const stranger = await account('student', 'verification-other-student');
  const image = await readFile(new URL('../postman/demo-photo.png', import.meta.url));
  const body = { name: 'Verification house', address: 'Fictional address', price: 2500,
    amenities: 'Wi-Fi', description: 'Verification listing', available: 2,
    cover_photo: { mime: 'image/png', data: image.toString('base64') } };
  const listing = (await api('/listings', 201, { method: 'POST', token: owner, body })).id;
  await api('/listings/' + listing, 200);
  await api('/listings/' + listing, 403, { method: 'PUT', token: other, body });
  await api('/listings/' + listing, 200, { method: 'PUT', token: owner, body });
  const photo = (await api('/listings/' + listing + '/photos', 201, { method: 'POST', token: owner, image })).id;
  await api('/listings/' + listing + '/photos/' + photo, 200);
  await api('/listings/' + listing + '/photos/' + photo + '/cover', 200, { method: 'PUT', token: owner });
  const inquiry = (await api('/inquiries', 201, { method: 'POST', token: student,
    body: { listing_id: listing, message: 'Is this room available?' } })).id;
  await api('/inquiries/' + inquiry, 404, { method: 'PUT', token: other, body: { reply: 'Yes' } });
  await api('/inquiries/' + inquiry, 200, { method: 'PUT', token: owner, body: { reply: 'Yes' } });
  const rentBody = { inquiry_id: inquiry, due: '2027-01-15', amount: 2500 };
  const rent = (await api('/rents', 201, { method: 'POST', token: owner, body: rentBody })).id;
  await api('/rents', 409, { method: 'POST', token: owner, body: rentBody });
  const plan = (await api('/rent-plans', 201, { method: 'POST', token: owner,
    body: { ...rentBody, due: '2027-02-15', end_due: '2027-04-15' } })).id;
  await api('/rent-plans/' + plan, 204, { method: 'DELETE', token: owner });
  const checkout = '/payments/checkout/' + rent;
  const simulate = '/payments/simulate/' + rent;
  const settle = (outcome, status, token = student) =>
    api(simulate, status, { method: 'POST', token, body: { outcome } });
  await api(checkout, 403, { method: 'POST', token: student });
  process.env.BALAY_TEST_RENT_IDS = String(rent);
  assert.deepEqual((await api('/payments/availability', 200, { token: student })).rentIds, [String(rent)]);
  assert.deepEqual((await api('/payments/availability', 200, { token: stranger })).rentIds, []);
  await api(checkout, 401, { method: 'POST' });
  await api(checkout, 404, { method: 'POST', token: stranger });
  const details = await api(checkout, 200, { method: 'POST', token: student });
  assert.equal(details.amount, '2500.00');
  await settle('success', 403, owner);
  await settle('invalid', 400);
  const declined = await settle('failed', 200);
  const cancelled = await settle('cancelled', 200);
  assert.equal(declined.status, 'FAILED');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal((await api('/rents', 200, { token: student })).find(row => row.id === rent).paid_at, null);

  browser = await chromium.launch();
  const errors = [];
  const page = await browser.newPage();
  const screenshots = process.argv.includes('--screenshots');
  if (screenshots) await mkdir('docs/screenshots', { recursive: true });
  page.on('pageerror', error => errors.push(error.message));
  const response = await page.goto(base);
  assert.match(response.headers()['content-security-policy'], /https:\/\/tile\.openstreetmap\.org/);
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/architecture', '/compare']) {
      await page.goto(base + path);
      await page.locator('h1').first().waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' at ' + width);
      if (screenshots && path !== '/' && [375, 1440].includes(width)) {
        const name = path === '/compare' ? 'comparison' : 'architecture';
        await page.screenshot({ path: 'docs/screenshots/' + name + '-' + (width === 375 ? 'mobile' : 'desktop') + '.png', fullPage: true });
      }
    }
  }
  await page.evaluate(token => sessionStorage.setItem('token', token), student);
  await page.goto(base + '/#rents');
  await page.getByRole('link', { name: 'Pay Rent', exact: true }).click();
  await page.locator('#checkout:enabled').waitFor();
  if (screenshots) await page.screenshot({ path: 'docs/screenshots/payment-checkout-desktop.png', fullPage: true });
  await page.locator('#checkout').click();
  await page.locator('#outcome').selectOption('success');
  await page.locator('#confirm').click();
  await page.getByText('Test payment recorded.').waitFor();
  assert.deepEqual(errors, []);
  const [first, second] = await Promise.all([settle('success', 200), settle('success', 200)]);
  assert.equal(first.reference, second.reference);
  assert.equal(new Set([declined.reference, cancelled.reference, first.reference]).size, 3);
  await api('/auth/logout', 200, { method: 'POST', token: student });
  await api('/rents', 401, { token: student });
  student = (await api('/auth/login', 200, { method: 'POST',
    body: { email: 'verification-student@example.invalid', password } })).token;
  for (const token of [student, owner]) {
    assert.equal((await api('/rents', 200, { token })).find(row => row.id === rent).status, 'Paid');
    const attempts = (await api('/payments/attempts', 200, { token })).filter(row => row.rent_id === rent);
    assert.deepEqual(attempts.map(row => row.status), ['SIMULATED', 'CANCELLED', 'FAILED']);
    assert.ok(attempts.every(row => row.amount === '2500.00' && row.created_at));
  }
  assert.deepEqual(await api('/payments/attempts', 200, { token: other }), []);
  await api(checkout, 409, { method: 'POST', token: student });
  run('scripts/migrate-db.js');
  assert.equal((await api('/payments/attempts', 200, { token: student })).length, 3);
  await api('/listings/' + listing, 204, { method: 'DELETE', token: owner });
  await api('/listings/' + listing, 404);
  if (process.argv.includes('--postman')) {
    const folders = ['01 Setup and authentication', '02 Listings CRUD and permissions', '03 Photos',
      '04 Inquiries', '05 Rent and schedules', '06 Payment reads and permissions',
      'Optional B - Enable isolated local fixture before running', '07 Cleanup and logout'];
    const newman = (await import(process.env.BALAY_NEWMAN_MODULE || 'newman')).default;
    const collection = JSON.parse(await readFile(new URL('../postman/Balay.postman_collection.json', import.meta.url), 'utf8'));
    await new Promise((resolve, reject) => {
      newman.run({ collection, folder: folders, workingDir: 'postman',
        envVar: [{ key: 'base_url', value: base }], reporters: 'cli' }, (error, summary) => {
        if (error || summary.run.failures.length) reject(error ?? Error('Postman collection failures'));
        else resolve();
      }).on('request', (error, { item, response }) => {
        if (!error && item.name === 'Create rent' && response.code === 201) {
          process.env.BALAY_TEST_RENT_IDS = String(response.json().id);
        }
      });
    });
  }
  console.log('PostgreSQL, API and Chromium verification passed.');
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await pool?.end();
  try {
    await control.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
  } finally {
    await control.end();
  }
}
