import test from 'node:test';
import assert from 'node:assert/strict';
import { createPaymentLookup } from '../src/stripe-database.js';

test('sandbox payment lookup returns matching record', async () => {
  const findPayment = createPaymentLookup({
    query: async (sql, params) => {
      assert.match(sql, /JOIN rents/);
      assert.deepEqual(params, ['cs_test_demo']);

      return [{
        rent_id: 1,
        amount: '2500.00',
        paid_at: null,
        external_id: 'pi_test_demo',
        invoice_id: 'cs_test_demo',
        status: 'PENDING'
      }];
    }
  });

  const result = await findPayment('cs_test_demo');

  assert.equal(result.rent.id, 1);
  assert.equal(result.rent.amount, '2500.00');
  assert.equal(result.payment.status, 'PENDING');
});

test('missing payment record is rejected', async () => {
  const findPayment = createPaymentLookup({
    query: async () => []
  });

  await assert.rejects(
    findPayment('cs_test_missing'),
    /Payment record not found/
  );
});

test('live checkout reference is rejected before query', async () => {
  let queried = false;

  const findPayment = createPaymentLookup({
    query: async () => {
      queried = true;
      return [];
    }
  });

  await assert.rejects(
    findPayment('cs_live_demo'),
    /Invalid sandbox checkout reference/
  );

  assert.equal(queried, false);
});

import { createSettlementAdapter } from '../src/stripe-database.js';

test('adapter locks rent before payment', async () => {
  const calls = [];

  const adapter = createSettlementAdapter({
    database: {
      async getConnection() {
        return {
          async query(sql, params) {
            calls.push(sql);

            assert.deepEqual(params, [1]);
            assert.match(sql, /FOR UPDATE/);

            if (sql.includes('FROM rents')) {
              return [{
                id: 1,
                amount: '2500.00',
                paid_at: null
              }];
            }

            return [{
              external_id: 'pi_test_demo',
              invoice_id: 'cs_test_demo',
              status: 'PENDING'
            }];
          }
        };
      }
    }
  });

  const connection = await adapter.getConnection();
  const record = await connection.lockPayment(1);

  assert.equal(record.id, 1);
  assert.equal(record.reference, 'pi_test_demo');
  assert.match(calls[0], /FROM rents/);
  assert.match(calls[1], /FROM payments/);
});

test('adapter rejects missing rent record', async () => {
  const adapter = createSettlementAdapter({
    database: {
      async getConnection() {
        return {
          async query() {
            return [];
          }
        };
      }
    }
  });

  const connection = await adapter.getConnection();

  assert.equal(await connection.lockPayment(999), null);
});