
import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptance, brevo} from '../src/mail.js';

const env = {
 SMTP_FROM: 'mail@example.test',
 BREVO_API_KEY: 'test-only',
 PUBLIC_URL: 'http://localhost:3000'
};

const event = {
 id: 3,
 date: '2026-12-14T00:00:00Z',
 student: 'Student',
 landlord: 'Owner',
 name: 'House',
 email: 'tenant@example.test'
};

const message = acceptance(event, env);

// Successful email submission
test('Brevo sends acceptance email with correct request', async () => {
 const transport = brevo(env, event, async (url, options) => {
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['api-key'], 'test-only');

  const body = JSON.parse(options.body);

  assert.equal(body.sender.name, 'BALAY');
  assert.equal(body.sender.email, env.SMTP_FROM);
  assert.deepEqual(body.to, [{email: event.email}]);
  assert.equal(body.subject, message.subject);
  assert.equal(body.textContent, message.text);
  assert.equal(body.htmlContent, message.html);

  return Response.json({
   messageId: 'test-message-id'
  }, {status: 201});
 });

 const result = await transport.sendMail(message);

 assert.deepEqual(result.accepted, [event.email]);
});

// Rate limit handling
test('Brevo rate limit permits retry', async () => {
 const transport = brevo(env, event, async () =>
  Response.json({}, {status: 429})
 );

 await assert.rejects(transport.sendMail(message), {
  permanent: false,
  deliveryUncertain: false
 });
});

// Invalid API key
test('Brevo rejects invalid credentials permanently', async () => {
 const transport = brevo(env, event, async () =>
  Response.json({}, {status: 401})
 );

 await assert.rejects(transport.sendMail(message), {
  permanent: true,
  deliveryUncertain: false
 });
});

// Server error
test('Brevo server error marks delivery as uncertain', async () => {
 const transport = brevo(env, event, async () =>
  Response.json({}, {status: 503})
 );

 await assert.rejects(transport.sendMail(message), {
  deliveryUncertain: true
 });
});

// Missing acknowledgment
test('Brevo requires provider acknowledgment', async () => {
 const transport = brevo(env, event, async () =>
  Response.json({}, {status: 201})
 );

 await assert.rejects(transport.sendMail(message), {
  deliveryUncertain: true
 });
});

// Network failure
test('Brevo network failure marks delivery as uncertain', async () => {
 const transport = brevo(env, event, async () => {
  throw new Error('Network unavailable');
 });

 await assert.rejects(transport.sendMail(message), {
  deliveryUncertain: true
 });
});

// Invalid response
test('Brevo malformed response marks delivery as uncertain', async () => {
 const transport = brevo(env, event, async () =>
  new Response('Invalid response', {status: 201})
 );

 await assert.rejects(transport.sendMail(message), {
  deliveryUncertain: true
 });
});
