import { randomUUID } from 'node:crypto';
import { fail } from './validation.js';

export function testKey(key = process.env.XENDIT_TEST_KEY) {
  return /^xnd_development_[A-Za-z0-9_-]+$/.test(key || '');
}

async function session(key, id, body, send) {
  if (!testKey(key)) fail('Xendit test key required', 409);
  const response = await send('https://api.xendit.co/sessions' + (id ? '/' + encodeURIComponent(id) : ''), {
    method: id ? 'GET' : 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'),
      'Content-Type': 'application/json'
    },
    body: id ? undefined : JSON.stringify(body)
  });
  if (!response.ok) fail('Xendit test request failed. Check test key and permissions.', 424);
  return response.json();
}

export async function checkoutTest(database, id, student, key = process.env.XENDIT_TEST_KEY, send = fetch) {
  const c = await database.getConnection();
  try {
    await c.beginTransaction();
    const [[rent]] = await c.execute('SELECT amount,paid_at FROM rents WHERE id=$1 AND student_id=$2 FOR UPDATE',[id,student]);
    if (!rent) fail('Rent not found',404);
    const [[p]] = await c.execute('SELECT * FROM payments WHERE rent_id=$1 FOR UPDATE',[id]);
    const ours = p?.external_id.startsWith('xendit-test-');
    if (rent.paid_at) {
      if (!ours || p.status !== 'SIMULATED') fail('Already paid',409);
      await c.commit();
      return {status:'SIMULATED',reference:p.external_id};
    }
    if (p && !ours && !p.external_id.startsWith('sandbox-')) fail('Existing provider payment requires review',409);
    const previous = ours && p.status === 'PENDING' ? p.invoice_id : null;
    const reference = previous ? p.external_id : 'xendit-test-' + randomUUID();
    const amount = Number(rent.amount);
    if (!(amount > 0)) fail('Invalid rent amount',409);
    const s = await session(key, previous, {
      reference_id:reference, session_type:'PAY', mode:'PAYMENT_LINK',
      country:'PH', currency:'PHP', amount, description:'Balay test rent'
    }, send);
    if (!s.payment_session_id || (previous && previous !== s.payment_session_id) ||
        s.reference_id !== reference || s.session_type !== 'PAY' ||
        s.currency !== 'PHP' || Number(s.amount) !== amount) fail('Xendit session mismatch',409);

    let url = null;
    let status;
    if (s.status === 'ACTIVE') {
      url = s.payment_link_url || (previous && p.checkout_url);
      if (!/^https:\/\/(?:xen\.to|[a-z0-9.-]+\.xendit\.co)\//i.test(url)) fail('Invalid checkout link',409);
      status = 'PENDING';
    } else if (previous && s.status === 'COMPLETED') {
      status = 'SIMULATED';
      await c.execute('UPDATE rents SET paid_at=CURRENT_TIMESTAMP WHERE id=$1',[id]);
    } else if (previous && ['EXPIRED','CANCELED','CANCELLED'].includes(s.status)) {
      status = 'CANCELLED';
    } else fail('Payment unconfirmed. Check again later.',409);

    await c.execute(`INSERT INTO payments(rent_id,external_id,invoice_id,checkout_url,status)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT (rent_id) DO UPDATE SET
      external_id=EXCLUDED.external_id,invoice_id=EXCLUDED.invoice_id,
      checkout_url=EXCLUDED.checkout_url,status=EXCLUDED.status`,[id,reference,s.payment_session_id,url,status]);
    if (status !== 'PENDING') await c.execute('INSERT INTO payment_attempts(rent_id,reference,status,amount,created_at) VALUES($1,$2,$3,$4,CURRENT_TIMESTAMP)',[id,reference,status,amount]);
    await c.commit();
    return {status,url,reference};
  } catch (error) {
    await c.rollback();
    throw error;
  } finally { c.release(); }
}

