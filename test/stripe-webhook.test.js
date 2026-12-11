import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaymentEvent } from '../src/stripe-webhook.js';

const rent = {
  id: 1,
  amount: '2500.00',
  paid_at: null
};

const payment = {
  invoice_id: 'cs_test_demo',
  external_id: 'pi_test_demo'
};

function event(overrides = {}) {
  return {
    livemode: false,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_demo',
        payment_status: 'paid',
        currency: 'php',
        amount_total: 250000,
        metadata: { rentId: '1' },
        payment_intent: 'pi_test_demo',
        ...overrides
      }
    }
  };
}

test('valid sandbox payment is accepted', () => {
  const result = validatePaymentEvent(event(), rent, payment);
  assert.equal(result.status, 'VERIFIED_TEST_PAYMENT');
});

test('incorrect payment amount is rejected', () => {
  assert.throws(
    () => validatePaymentEvent(
      event({ amount_total: 100 }), rent, payment
    ),
    /amount mismatch/
  );
});

test('incorrect currency is rejected', () => {
  assert.throws(
    () => validatePaymentEvent(
      event({ currency: 'usd' }), rent, payment
    ),
    /amount mismatch/
  );
});

test('unpaid checkout is ignored', () => {
  const result = validatePaymentEvent(
    event({ payment_status: 'unpaid' }), rent, payment
  );

  assert.equal(result.status, 'UNPAID');
});

test('duplicate payment is detected', () => {
  const result = validatePaymentEvent(
    event(),
    { ...rent, paid_at: '2026-12-11' },
    payment
  );

  assert.equal(result.status, 'ALREADY_PAID');
});

test('live payment events are rejected', () => {
  assert.throws(
    () => validatePaymentEvent(
      { ...event(), livemode: true }, rent, payment
    ),
    /sandbox events/
  );
});

test('incorrect checkout reference is rejected', () => {
  assert.throws(
    () => validatePaymentEvent(
      event({ id: 'cs_test_wrong' }), rent, payment
    ),
    /reference mismatch/
  );
});

import Stripe from 'stripe';

const stripe = new Stripe('sk_test_mock_only');
const secret = 'whsec_local_mock_only';

test('valid webhook signature is accepted', () => {
  const payload = JSON.stringify(event());

  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret
  });

  const verified = stripe.webhooks.constructEvent(
    payload,
    signature,
    secret
  );

  assert.equal(verified.livemode, false);
  assert.equal(verified.type, 'checkout.session.completed');
});

test('invalid webhook signature is rejected', () => {
  assert.throws(() => {
    stripe.webhooks.constructEvent(
      JSON.stringify(event()),
      'invalid_signature',
      secret
    );
  });
});

test('modified webhook payload is rejected', () => {
  const payload = JSON.stringify(event());

  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret
  });

  assert.throws(() => {
    stripe.webhooks.constructEvent(
      JSON.stringify(event({ amount_total: 100 })),
      signature,
      secret
    );
  });
});
import { createWebhookHandler } from '../src/stripe-webhook.js';

async function runWebhook({
  incoming = event(),
  invalidSignature = false,
  currentRent = rent
} = {}) {
  const output = {
    status: 200,
    settlements: 0,
    lookups: 0
  };

  const handler = createWebhookHandler({
    verifyEvent: () => {
      if (invalidSignature) {
        throw new Error('Invalid signature');
      }
      return incoming;
    },

    findPayment: async () => {
      output.lookups++;
      return {
        rent: currentRent,
        payment
      };
    },

    settlePayment: async () => {
      output.settlements++;
    }
  });

  const req = {
    body: Buffer.from(JSON.stringify(incoming)),
    headers: {
      'stripe-signature': 'mock_signature'
    }
  };

  const res = {
    status(code) {
      output.status = code;
      return this;
    },

    json(body) {
      output.body = body;
      return this;
    }
  };

  await handler(req, res, error => {
    output.error = error;
  });

  return output;
}

test('webhook settles verified sandbox payment', async () => {
  const result = await runWebhook();

  assert.equal(result.status, 200);
  assert.equal(result.settlements, 1);
  assert.equal(result.body.status, 'VERIFIED_TEST_PAYMENT');
});

test('webhook rejects invalid signature', async () => {
  const result = await runWebhook({
    invalidSignature: true
  });

  assert.equal(result.status, 400);
  assert.equal(result.settlements, 0);
  assert.equal(result.lookups, 0);
});

test('webhook rejects live payment', async () => {
  const result = await runWebhook({
    incoming: {
      ...event(),
      livemode: true
    }
  });

  assert.equal(result.status, 400);
  assert.equal(result.settlements, 0);
});

test('webhook ignores unpaid checkout', async () => {
  const result = await runWebhook({
    incoming: event({
      payment_status: 'unpaid'
    })
  });

  assert.equal(result.status, 200);
  assert.equal(result.settlements, 0);
});

test('webhook prevents repeated settlement of paid rent', async () => {
  const result = await runWebhook({
    currentRent: {
      ...rent,
      paid_at: '2026-12-11'
    }
  });

  assert.equal(result.settlements, 0);
  assert.equal(result.body.status, 'ALREADY_PAID');
});

test('webhook rejects incorrect amount', async () => {
  const result = await runWebhook({
    incoming: event({
      amount_total: 100
    })
  });

  assert.equal(result.settlements, 0);
  assert.match(result.error.message, /amount mismatch/);
});