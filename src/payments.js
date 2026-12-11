import express from 'express';
import {randomUUID} from 'node:crypto';
import {q,pool} from './db.js';
import {role} from './auth.js';
import {integer,fail} from './validation.js';
// Academic simulator only. No financial credentials or external payment calls.
export function allowedTestRent(id, env=process.env) {
 return env.BALAY_PAYMENT_SANDBOX==='1' && env.BALAY_ISOLATED_TEST_DATABASE==='1' && (env.BALAY_TEST_RENT_IDS||'').split(',').map(x=>x.trim()).includes(String(id));
}
export function createPayments({query=q,database=pool,enabled=()=>process.env.BALAY_PAYMENT_SANDBOX==='1' && process.env.BALAY_ISOLATED_TEST_DATABASE==='1',allowed=allowedTestRent}={}) {
 const router=express.Router();
 const guard=(req,res,next)=>{if(!enabled())fail('Payment simulator disabled',503);next();};
 router.get('/availability',role('student'),async(req,res)=>{
  const active=enabled();
  const rents=active?await query('SELECT id FROM rents WHERE student_id=$1 AND paid_at IS NULL',[req.user.id]):[];
  res.json({enabled:active,rentIds:rents.filter(rent=>allowed(rent.id)).map(rent=>String(rent.id))});
 });
 router.get('/',role(),async(req,res)=>{
  const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
  res.json(await query(`SELECT p.id,p.rent_id,p.external_id,p.invoice_id,p.status,r.amount,r.paid_at,l.name FROM payments p JOIN rents r ON r.id=p.rent_id JOIN listings l ON l.id=r.listing_id WHERE ${column}=$1 ORDER BY p.id DESC`,[req.user.id]));
 });
 router.get('/attempts',role(),async(req,res)=>{
  const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
  res.json(await query(`SELECT a.id,a.rent_id,a.reference,a.status,a.amount,a.created_at,l.name,u.name AS student FROM payment_attempts a JOIN rents r ON r.id=a.rent_id JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=r.student_id WHERE ${column}=$1 ORDER BY a.id DESC`,[req.user.id]));
 });
 router.post('/checkout/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id);if(!allowed(id))fail('This rent is not enabled for test payments',403);
  const [r]=await query('SELECT r.id,r.amount,r.paid_at,r.due,l.name,p.external_id FROM rents r JOIN listings l ON l.id=r.listing_id LEFT JOIN payments p ON p.rent_id=r.id WHERE r.id=$1 AND r.student_id=$2',[id,req.user.id]);
  if(!r)fail('Rent not found',404);if(r.paid_at)fail('Already paid',409);
  if(r.external_id&&!r.external_id.startsWith('sandbox-'))fail('Existing provider payment requires review',409);
  res.json({rentId:r.id,amount:r.amount,currency:'PHP',property:r.name,due:r.due,simulated:true});
 });
 router.post('/simulate/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id), outcome=req.body?.outcome;
  if(!allowed(id))fail('This rent is not enabled for test payments',403);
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
