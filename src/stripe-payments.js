export function createCheckoutService(provider) {
  return async function checkout(rent) {
    if (!rent || rent.paid_at) {
      throw new Error('Rent unavailable or already paid');
    }

    const amount = Math.round(Number(rent.amount) * 100);

    if (!Number.isSafeInteger(amount) || amount < 50) {
      throw new Error('Invalid rent amount');
    }

    return provider.createSession({
      currency: 'php',
      amount,
      rentId: String(rent.id)
    });
  };
}