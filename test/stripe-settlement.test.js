import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettlementService } from '../src/stripe-settlement.js';

const payment = {
  status: 'VERIFIED_TEST_PAYMENT',
  rentId: 1,
  reference: 'pi_test_demo',
  sessionId: 'cs_test_demo',
  amountTotal: 250000,
  currency: 'php'
};

function setup({
  paid = false,
  missing = false,
  fail = false
} = {}) {
  const calls = [];

  const connection = {
    async beginTransaction() {
      calls.push('begin');
    },

    async lockPayment() {
      calls.push('lock');

      if (missing) return null;

      return {
  paid_at: paid ? '2026-12-11' : null,
  reference: 'pi_test_demo',
  invoice_id: 'cs_test_demo',
  amount: '2500.00',
  status: paid ? 'PAID' : 'PENDING'
};
    },

    async markPaymentVerified() {
      calls.push('payment');
    },

    async markRentPaid() {
      calls.push('rent');

      if (fail) {
        throw new Error('Database failure');
      }
    },

    async commit() {
      calls.push('commit');
    },

    async rollback() {
      calls.push('rollback');
    },

    release() {
      calls.push('release');
    }
  };

  const settle = createSettlementService({
    database: {
      async getConnection() {
        return connection;
      }
    }
  });

  return { settle, calls };
}

test('verified payment commits transaction', async () => {
  const { settle, calls } = setup();

  const result = await settle(payment);

  assert.equal(result.status, 'SETTLED');

  assert.deepEqual(calls, [
    'begin', 'lock', 'payment',
    'rent', 'commit', 'release'
  ]);
});

test('duplicate payment is not settled again', async () => {
  const { settle, calls } = setup({ paid: true });

  const result = await settle(payment);

  assert.equal(result.status, 'ALREADY_PAID');
  assert.equal(calls.includes('rent'), false);
});

test('database failure triggers rollback', async () => {
  const { settle, calls } = setup({ fail: true });

  await assert.rejects(
    settle(payment),
    /Database failure/
  );

  assert.equal(calls.includes('rollback'), true);
  assert.equal(calls.includes('commit'), false);
  assert.equal(calls.includes('release'), true);
});

test('missing payment record is rejected', async () => {
  const { settle, calls } = setup({ missing: true });

  await assert.rejects(
    settle(payment),
    /Payment record not found/
  );

  assert.equal(calls.includes('rollback'), true);
});

test('unverified payment cannot be settled', async () => {
  const { settle, calls } = setup();

  await assert.rejects(
    settle({ ...payment, status: 'UNPAID' }),
    /Unverified payment/
  );

  assert.equal(calls.length, 0);
});

test('changed checkout session triggers rollback', async () => {
  const { settle, calls } = setup();

  await assert.rejects(
    settle({
      ...payment,
      sessionId: 'cs_test_wrong'
    }),
    /Checkout session mismatch/
  );

  assert.equal(calls.includes('rollback'), true);
  assert.equal(calls.includes('rent'), false);
});

test('changed payment amount triggers rollback', async () => {
  const { settle, calls } = setup();

  await assert.rejects(
    settle({
      ...payment,
      amountTotal: 100
    }),
    /Payment amount mismatch/
  );

  assert.equal(calls.includes('rollback'), true);
  assert.equal(calls.includes('rent'), false);
});

test('live checkout cannot enter settlement', async () => {
  const { settle, calls } = setup();

  await assert.rejects(
    settle({
      ...payment,
      sessionId: 'cs_live_demo'
    }),
    /Invalid sandbox payment details/
  );

  assert.equal(calls.length, 0);
});