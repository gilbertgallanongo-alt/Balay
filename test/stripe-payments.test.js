import test from 'node:test';
import assert from 'node:assert/strict';
import { createCheckoutService } from '../src/stripe-payments.js';

test('checkout converts pesos to centavos', async () => {
  const checkout = createCheckoutService({
    createSession: async data => data
  });

  const result = await checkout({
    id: 1,
    amount: '2500.00',
    paid_at: null
  });

  assert.equal(result.amount, 250000);
  assert.equal(result.currency, 'php');
  assert.equal(result.rentId, '1');
});

test('checkout rejects already paid rent', async () => {
  const checkout = createCheckoutService({});

  await assert.rejects(
    checkout({
      id: 1,
      amount: '2500.00',
      paid_at: '2026-12-11'
    }),
    /already paid/
  );
});

test('checkout rejects invalid amounts', async () => {
  const checkout = createCheckoutService({});

  await assert.rejects(
    checkout({ id: 1, amount: -100 }),
    /Invalid rent amount/
  );
});