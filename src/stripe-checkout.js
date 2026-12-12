import Stripe from 'stripe';
import { randomUUID } from 'node:crypto';
import { createCheckoutService } from './stripe-payments.js';
import { createPaymentLookup, createSettlementAdapter } from './stripe-database.js';
import { createSettlementService } from './stripe-settlement.js';
import { createWebhookHandler, validatePaymentEvent } from './stripe-webhook.js';
import { fail } from './validation.js';

export function stripeClient(key = process.env.STRIPE_TEST_SECRET_KEY) {
  if (!/^sk_test_[a-zA-Z0-9]+$/.test(key || '')) fail('Stripe sandbox key required',409);
  return new Stripe(key, { timeout: 8000, maxNetworkRetries: 0 });
}

function settlement(database) {
  return createSettlementService({database:createSettlementAdapter({database,recordAttempt:true})});
}

export function stripeWebhook(query,database,allowed) {
  return createWebhookHandler({
    verifyEvent(body,signature) {
      const secret=process.env.STRIPE_TEST_WEBHOOK_SECRET;
      if (!secret?.startsWith('whsec_')) fail('Webhook disabled');
      return stripeClient().webhooks.constructEvent(body,signature,secret);
    },
    findPayment: createPaymentLookup({query}),
    async settlePayment(result) {
      if (!await allowed(result.rentId)) fail('Not a test rent',403);
      return settlement(database)(result);
    }
  });
}

export async function stripeCheckout(database,id,student,start,client=stripeClient()) {
  const c=await database.getConnection();
  let verified;
  try {
    await c.beginTransaction();
    const [rent]=await c.query('SELECT id,amount,paid_at FROM rents WHERE id=$1 AND student_id=$2 FOR UPDATE',[id,student]);
    if (!rent) fail('Rent not found',404);
    const [p]=await c.query('SELECT * FROM payments WHERE rent_id=$1 FOR UPDATE',[id]);
    const ours=p?.invoice_id?.startsWith('cs_test_');
    if (rent.paid_at) {
      if (!ours || p.status!=='PAID') fail('Already paid',409);
      await c.commit();
      return {status:'PAID',reference:p.external_id};
    }
    if (p && !ours && !p.external_id.startsWith('sandbox-')) fail('Existing payment requires review',409);
    const resume=ours && p.status==='PENDING';
    if (!resume && !start) {
      await c.commit();
      return {status:'UNPAID'};
    }
    const reference=resume?p.external_id:'stripe-test-'+randomUUID();
    const checkout=createCheckoutService({
      createSession({amount,currency,rentId}) {
        const base=new URL(process.env.PUBLIC_URL || 'http://localhost:3000');
        if (base.protocol!=='https:' && !['localhost','127.0.0.1'].includes(base.hostname)) fail('HTTPS required');
        const page=base.origin+'/payment-practice.html?rent='+rentId;
        return client.checkout.sessions.create({
          mode:'payment',allowed_payment_method_types:['card'],metadata:{rentId},
          line_items:[{quantity:1,price_data:{currency,unit_amount:amount,product_data:{name:'Balay test rent #'+rentId}}}],
          success_url:page+'&stripe=return',cancel_url:page+'&stripe=cancel'
        },{idempotencyKey:reference});
      }
    });
    let s;
    try {
      s=resume?await client.checkout.sessions.retrieve(p.invoice_id):await checkout(rent);
    } catch {
      fail('Stripe sandbox unavailable. Check the test key and connection.',424);
    }
    if (s.livemode!==false || !s.id?.startsWith('cs_test_') || (resume && s.id!==p.invoice_id) ||
        s.mode!=='payment' || s.metadata?.rentId!==String(id) || s.currency!=='php' ||
        s.amount_total!==Math.round(Number(rent.amount)*100)) fail('Stripe session mismatch',409);
    if (s.status==='open' && s.payment_status==='unpaid') {
      if (!s.url?.startsWith('https://checkout.stripe.com/')) fail('Invalid checkout URL',409);
      if (!resume) await c.execute(`INSERT INTO payments(rent_id,external_id,invoice_id,status)
        VALUES($1,$2,$3,'PENDING') ON CONFLICT (rent_id) DO UPDATE SET external_id=EXCLUDED.external_id,
        invoice_id=EXCLUDED.invoice_id,checkout_url=NULL,status='PENDING'`,[id,reference,s.id]);
      await c.commit();
      return {status:'PENDING',url:s.url,reference};
    }
    if (resume && s.status==='expired' && s.payment_status==='unpaid') {
      await c.execute("UPDATE payments SET status='CANCELLED' WHERE rent_id=$1",[id]);
      await c.execute("INSERT INTO payment_attempts(rent_id,reference,status,amount,created_at) VALUES($1,$2,'CANCELLED',$3,CURRENT_TIMESTAMP)",[id,reference,rent.amount]);
      await c.commit();
      return {status:'EXPIRED'};
    }
    if (!resume || s.status!=='complete' || s.payment_status!=='paid') fail('Payment not confirmed',409);
    verified=validatePaymentEvent({type:'checkout.session.completed',livemode:s.livemode,data:{object:s}},rent,p);
    await c.commit();
  } catch(error) {
    await c.rollback();
    throw error;
  } finally { c.release(); }
  await settlement(database)(verified);
  return {status:'PAID',reference:verified.reference};
}
