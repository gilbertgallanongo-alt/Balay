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
// Inject an isolated test database only. Never wired to the deployed pool.
export function createSettlementAdapter({ database, recordAttempt=false }) {
  return {
    async getConnection() {
      const c = await database.getConnection();

      return {
        beginTransaction: () => c.beginTransaction(),
        commit: () => c.commit(),
        rollback: () => c.rollback(),
        release: () => c.release(),

        async markPaymentVerified(rentId, reference) {
          const [result] = await c.execute(
            "UPDATE payments SET external_id = $1, status = 'PAID' WHERE rent_id = $2 AND status = 'PENDING' AND invoice_id LIKE 'cs_test_%'",
            [reference, rentId]
          );
          if (result.affectedRows !== 1) throw new Error("Payment update conflict");
        },

        async markRentPaid(rentId) {
          const [result] = await c.execute(
            "UPDATE rents SET paid_at = CURRENT_TIMESTAMP WHERE id = $1 AND paid_at IS NULL",
            [rentId]
          );
          if (result.affectedRows !== 1) throw new Error("Rent update conflict");
          if (recordAttempt) await c.execute(
            "INSERT INTO payment_attempts(rent_id,reference,status,amount,created_at) SELECT r.id,p.external_id,'SIMULATED',r.amount,CURRENT_TIMESTAMP FROM rents r JOIN payments p ON p.rent_id=r.id WHERE r.id=$1",
            [rentId]
          );
        },

        async lockPayment(rentId) {
          const [rent] = await c.query(
            `SELECT id, amount, paid_at
             FROM rents
             WHERE id = $1
             FOR UPDATE`,
            [rentId]
          );

          if (!rent) return null;

          const [payment] = await c.query(
            `SELECT external_id, invoice_id, status
             FROM payments
             WHERE rent_id = $1
             FOR UPDATE`,
            [rentId]
          );

          if (!payment) return null;

          return {
            ...rent,
            ...payment,
            reference: payment.external_id
          };
        }
      };
    }
  };
}