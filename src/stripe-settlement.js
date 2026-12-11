export function createSettlementService({ database }) {
  return async function settlePayment(result) {
    if (result.status !== 'VERIFIED_TEST_PAYMENT') {
      throw new Error('Unverified payment');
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

      if (record.paid_at) {
        if (record.reference !== result.reference) {
          throw new Error('Payment reference conflict');
        }

        await connection.commit();

        return { status: 'ALREADY_PAID' };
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