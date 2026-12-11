export function validatePaymentEvent(event, rent, payment) {
  if (!event || event.livemode !== false) {
    throw new Error('Only sandbox events are allowed');
  }

  if (event.type !== 'checkout.session.completed') {
    return { status: 'IGNORED' };
  }

  const session = event.data?.object;

  if (!session || session.payment_status !== 'paid') {
    return { status: 'UNPAID' };
  }

  if (!rent || !payment) {
    throw new Error('Payment record not found');
  }

  if (
    String(session.metadata?.rentId) !== String(rent.id) ||
    session.id !== payment.invoice_id
  ) {
    throw new Error('Payment reference mismatch');
  }

  const expectedAmount = Math.round(Number(rent.amount) * 100);

  if (
    !Number.isSafeInteger(expectedAmount) ||
    expectedAmount <= 0 ||
    session.currency !== 'php' ||
    session.amount_total !== expectedAmount
  ) {
    throw new Error('Payment amount mismatch');
  }

  if (
    typeof session.payment_intent !== 'string' ||
    !session.payment_intent.startsWith('pi_')
  ) {
    throw new Error('Invalid transaction reference');
  }

  if (rent.paid_at) {
    if (payment.external_id !== session.payment_intent) {
      throw new Error('Existing payment reference mismatch');
    }

    return { status: 'ALREADY_PAID' };
  }

  return {
    status: 'VERIFIED_TEST_PAYMENT',
    rentId: rent.id,
    reference: session.payment_intent
  };
}