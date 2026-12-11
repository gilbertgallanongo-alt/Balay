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
    reference: session.payment_intent,
    sessionId: session.id,
    amountTotal: session.amount_total,
    currency: session.currency
  };
}
export function createWebhookHandler({
  verifyEvent,
  findPayment,
  settlePayment
}) {
  return async function webhook(req, res, next) {
    let event;

    try {
      event = verifyEvent(
        req.body,
        req.headers['stripe-signature']
      );
    } catch {
      return res.status(400).json({
        error: 'Invalid webhook signature'
      });
    }

    if (event.livemode !== false) {
      return res.status(400).json({
        error: 'Live payments are not allowed'
      });
    }

    if (event.type !== 'checkout.session.completed') {
      return res.json({ received: true });
    }

    try {
      const session = event.data.object;

      if (session.payment_status !== 'paid') {
        return res.json({ received: true });
      }

      const { rent, payment } =
        await findPayment(session.id);

      const result = validatePaymentEvent(
        event,
        rent,
        payment
      );

      if (result.status === 'VERIFIED_TEST_PAYMENT') {
        await settlePayment(result);
      }

      return res.json({
        received: true,
        status: result.status
      });
    } catch (error) {
      next(error);
    }
  };
}