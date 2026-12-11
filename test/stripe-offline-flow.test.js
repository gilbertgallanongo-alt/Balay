import test from 'node:test';
import assert from 'node:assert/strict';
import { createCheckoutService } from '../src/stripe-payments.js';
import { createPaymentLookup, createSettlementAdapter } from '../src/stripe-database.js';
import { createSettlementService } from '../src/stripe-settlement.js';
import { createWebhookHandler } from '../src/stripe-webhook.js';

// Entirely fictional in-memory records; no database or provider connection.
function fixture(failRent = false) {
  let rent = { id: 1, amount: '2500.00', paid_at: null };
  let payment = { external_id: 'pending-demo', invoice_id: 'cs_test_demo', status: 'PENDING' };
  let snapshot;
  const database = { async getConnection() { return {
    async beginTransaction() { snapshot = [ { ...rent }, { ...payment } ]; },
    async query(sql) { return [ { ...(sql.includes('FROM rents') ? rent : payment) } ]; },
    async execute(sql, args) {
      if (sql.startsWith('UPDATE payments')) {
        payment.external_id = args[0]; payment.status = 'PAID';
      } else {
        if (failRent) throw Error('Mock write failure');
        rent.paid_at = 'fictional timestamp';
      }
      return [{ affectedRows: 1 }];
    },
    async commit() {}, async rollback() { [rent, payment] = snapshot; }, release() {}
  }; } };
  const lookup = createPaymentLookup({ query: async () => [{ ...rent, ...payment, rent_id: rent.id }] });
  const settle = createSettlementService({ database: createSettlementAdapter({ database }) });
  const handler = createWebhookHandler({ verifyEvent: body => JSON.parse(body.toString()), findPayment: lookup, settlePayment: settle });
  async function send(amount = 250000) {
    const event = { livemode: false, type: 'checkout.session.completed', data: { object: { id: 'cs_test_demo', payment_status: 'paid', currency: 'php', amount_total: amount, metadata: { rentId: '1' }, payment_intent: 'pi_test_demo' } } };
    let output, error;
    await handler({ body: Buffer.from(JSON.stringify(event)), headers: {} }, { json(value) { output = value; } }, e => { error = e; });
    return { output, error };
  }
  return { send, state: () => ({ rent, payment }) };
}
test('offline checkout and settlement flow, sequential retry', async () => {
  const checkout = createCheckoutService({ createSession: async input => ({ id: 'cs_test_demo', ...input }) });
  const session = await checkout({ id: 1, amount: '2500.00' });
  const f = fixture();
  assert.equal((await f.send(session.amount)).output.status, 'VERIFIED_TEST_PAYMENT');
  assert.equal(f.state().payment.status, 'PAID');
  assert.ok(f.state().rent.paid_at);
  assert.equal((await f.send()).output.status, 'ALREADY_PAID');
});
test('offline settlement rolls back both records on rent write failure', async () => {
  const f = fixture(true);
  assert.match((await f.send()).error.message, /Mock write failure/);
  assert.equal(f.state().payment.status, 'PENDING');
  assert.equal(f.state().rent.paid_at, null);
});
test('offline amount mismatch leaves records unchanged', async () => {
  const f = fixture();
  assert.match((await f.send(100)).error.message, /amount mismatch/);
  assert.equal(f.state().payment.status, 'PENDING');
});
