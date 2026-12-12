import {stripeCheckout,stripeWebhook} from './stripe-checkout.js';
const useStripe=()=>Boolean(process.env.STRIPE_TEST_SECRET_KEY);
import express from 'express';
import {randomUUID} from 'node:crypto';
import {q,pool} from './db.js';
import {role} from './auth.js';
import {integer,fail} from './validation.js';
import {checkoutTest,testKey} from './xendit.js';
// Only these seeded bills can use hosted checkout outside an isolated database.
const hostedBills = new Map([
 [4,['student1@example.com','Amber Student House',2500,'2027-01-01']],
 [15,['student@example.com','Quiet Corner Rooms',2800,'2026-12-01']],
 [16,['student@example.com','Quiet Corner Rooms',2800,'2027-01-01']]
]);
export function hostedDemo(env=process.env){
 return env.RENDER==='true' && env.PUBLIC_URL==='https://balay-20g1.onrender.com' &&
  /^sk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY||'');
}
export function matchesDemoBill(r){
 const bill=hostedBills.get(Number(r.id));
 return Boolean(bill && r.email===bill[0] && r.name===bill[1] && Number(r.amount)===bill[2] && r.due===bill[3]);
}
async function eligible(id,query){
 if(!hostedDemo())return allowedTestRent(id);
 const [r]=await query('SELECT r.id,r.amount,r.due,u.email,l.name FROM rents r JOIN users u ON u.id=r.student_id JOIN listings l ON l.id=r.listing_id WHERE r.id=$1',[id]);
 return Boolean(r && matchesDemoBill(r));
}
export function allowedTestRent(id, env=process.env) {
 return env.BALAY_PAYMENT_SANDBOX==='1' && env.BALAY_ISOLATED_TEST_DATABASE==='1' && (env.BALAY_TEST_RENT_IDS||'').split(',').map(x=>x.trim()).includes(String(id));
}
export function createPayments({query=q,database=pool,enabled=()=>hostedDemo()||process.env.BALAY_PAYMENT_SANDBOX==='1' && process.env.BALAY_ISOLATED_TEST_DATABASE==='1',allowed=id=>eligible(id,query)}={}) {
 const router=express.Router();
 const guard=(req,res,next)=>{if(!enabled())fail('Payment simulator disabled',503);next();};
 router.get('/availability',role('student'),async(req,res)=>{
  const active=enabled();
  const rents=active?await query('SELECT id FROM rents WHERE student_id=$1 AND paid_at IS NULL',[req.user.id]):[];
  const candidates=hostedDemo()?rents.filter(r=>hostedBills.has(Number(r.id))):rents;
  const checks=await Promise.all(candidates.map(r=>allowed(r.id)));
  res.json({enabled:active,stripe:active&&useStripe(),rentIds:candidates.filter((r,i)=>checks[i]).map(r=>String(r.id))});
 });
 router.get('/',role(),async(req,res)=>{
  const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
  res.json(await query(`SELECT p.id,p.rent_id,p.external_id,p.invoice_id,p.status,r.amount,r.paid_at,r.paid_at::date AS recorded_day,l.name FROM payments p JOIN rents r ON r.id=p.rent_id JOIN listings l ON l.id=r.listing_id WHERE ${column}=$1 ORDER BY p.id DESC`,[req.user.id]));
 });
 router.get('/attempts',role(),async(req,res)=>{
  const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
  res.json(await query(`SELECT a.id,a.rent_id,a.reference,a.status,a.amount,a.created_at,l.name,u.name AS student FROM payment_attempts a JOIN rents r ON r.id=a.rent_id JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=r.student_id WHERE ${column}=$1 ORDER BY a.id DESC`,[req.user.id]));
 });
 router.post('/checkout/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id);if(!await allowed(id))fail('This rent is not enabled for test payments',403);
  const [r]=await query('SELECT r.id,r.amount,r.paid_at,r.due,l.name,p.external_id,p.invoice_id,p.status FROM rents r JOIN listings l ON l.id=r.listing_id LEFT JOIN payments p ON p.rent_id=r.id WHERE r.id=$1 AND r.student_id=$2',[id,req.user.id]);
  if(!r)fail('Rent not found',404);const stripe=useStripe();
  const stripeRecord=r.invoice_id?.startsWith('cs_test_');
  if(r.paid_at && !(stripeRecord && r.status==='PAID'))fail('Already paid',409);
  const xendit=!stripe && testKey();
  if(r.external_id&&!stripeRecord&&!(xendit&&r.external_id.startsWith('xendit-test-'))&&!r.external_id.startsWith('sandbox-'))fail('Existing provider payment requires review',409);
  res.json({rentId:r.id,amount:r.amount,currency:'PHP',property:r.name,due:r.due,simulated:true,xendit,stripe,receipt:r.paid_at?{reference:r.external_id,date:r.paid_at}:null});
 });
 router.post('/stripe/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id);
  if(!await allowed(id))fail('This rent is not enabled for test payments',403);
  res.json(await stripeCheckout(database,id,req.user.id,req.body?.start===true));
 });
 router.post('/xendit/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id);
  if(!await allowed(id))fail('This rent is not enabled for test payments',403);
  if(useStripe())fail("Use Stripe sandbox",409);
  res.json(await checkoutTest(database,id,req.user.id));
 });
 router.post('/simulate/:id',role('student'),guard,async(req,res)=>{
  if(useStripe()||testKey())fail('Use hosted test checkout',409);
  const id=integer(req.params.id), outcome=req.body?.outcome;
  if(!await allowed(id))fail('This rent is not enabled for test payments',403);
  if(!['success','failed','cancelled'].includes(outcome))fail('Invalid test outcome',400);
  const c=await database.getConnection();
  try {
   await c.beginTransaction();
   const [[r]]=await c.execute('SELECT id,amount,paid_at FROM rents WHERE id=$1 AND student_id=$2 FOR UPDATE',[id,req.user.id]);
   if(!r)fail('Rent not found',404);
   const [[p]]=await c.execute('SELECT * FROM payments WHERE rent_id=$1 FOR UPDATE',[id]);
   if(r.paid_at){if(p?.external_id?.startsWith('sandbox-')&&p.status==='SIMULATED'&&outcome==='success'){await c.commit();return res.json({simulated:true,status:'SIMULATED',reference:p.external_id});}fail('Already paid',409);}
   if(p&&!p.external_id.startsWith('sandbox-'))fail('Existing provider payment requires review',409);
   const reference='sandbox-'+randomUUID();
   const status=outcome==='success'?'SIMULATED':outcome.toUpperCase();
   await c.execute('INSERT INTO payments(rent_id,external_id,status) VALUES($1,$2,$3) ON CONFLICT (rent_id) DO UPDATE SET external_id=EXCLUDED.external_id,status=EXCLUDED.status',[id,reference,status]);
   await c.execute('INSERT INTO payment_attempts(rent_id,reference,status,amount,created_at) VALUES($1,$2,$3,$4,CURRENT_TIMESTAMP)',[id,reference,status,r.amount]);
   if(outcome==='success')await c.execute('UPDATE rents SET paid_at=CURRENT_TIMESTAMP WHERE id=$1',[id]);
   await c.commit();res.json({simulated:true,status,reference});
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 });
 return router;
}
export const payments=createPayments();

export const handleStripeWebhook=stripeWebhook(q,pool,id=>eligible(id,q));
