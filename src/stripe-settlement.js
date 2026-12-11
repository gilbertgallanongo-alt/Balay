export function createSettlementService({ database }) {
  return async function settlePayment(result) {
    if (result.status !== 'VERIFIED_TEST_PAYMENT') {
      throw new Error('Unverified payment');
    }

    if (
      typeof result.sessionId !== 'string' ||
      !result.sessionId.startsWith('cs_test_') ||
      typeof result.reference !== 'string' ||
      !result.reference.startsWith('pi_') ||
      result.currency !== 'php' ||
      !Number.isSafeInteger(result.amountTotal) ||
      result.amountTotal <= 0
    ) {
      throw new Error('Invalid sandbox payment details');
    }

    const connection = await database.getConnection();

    try {
      await connection.beginTransaction();

      const record = await connection.lockPayment(
        result.rentId
      );

      if (!record) {
        throw new Error('Payment record not found');
      }

      if (record.invoice_id !== result.sessionId) {
        throw new Error('Checkout session mismatch');
      }

      const expectedAmount =
        Math.round(Number(record.amount) * 100);

      if (expectedAmount !== result.amountTotal) {
        throw new Error('Payment amount mismatch');
      }

      if (record.paid_at) {
        if (record.reference !== result.reference) {
          throw new Error('Payment reference conflict');
        }

        await connection.commit();

        return { status: 'ALREADY_PAID' };
      }

      if (record.status !== 'PENDING') {
        throw new Error('Payment is not pending');
      }

      await connection.markPaymentVerified(
        result.rentId,
        result.reference
      );

      await connection.markRentPaid(result.rentId);

      await connection.commit();

      return { status: 'SETTLED' };

    } catch (error) {
      await connection.rollback();
      throw error;

    } finally {
      connection.release();
    }
  };
}