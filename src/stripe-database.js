export function createPaymentLookup({ query }) {
  return async function findPayment(sessionId) {
    if (
      typeof sessionId !== 'string' ||
      !sessionId.startsWith('cs_test_')
    ) {
      throw new Error('Invalid sandbox checkout reference');
    }

    const [record] = await query(
      `SELECT
        r.id AS rent_id,
        r.amount,
        r.paid_at,
        p.external_id,
        p.invoice_id,
        p.status
      FROM payments p
      JOIN rents r ON r.id = p.rent_id
      WHERE p.invoice_id = $1`,
      [sessionId]
    );

    if (!record) {
      throw new Error('Payment record not found');
    }

    return {
      rent: {
        id: record.rent_id,
        amount: record.amount,
        paid_at: record.paid_at
      },
      payment: {
        external_id: record.external_id,
        invoice_id: record.invoice_id,
        status: record.status
      }
    };
  };
}