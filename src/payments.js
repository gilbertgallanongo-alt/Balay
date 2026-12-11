import express from 'express';
import {randomUUID} from 'node:crypto';
import {q,pool} from './db.js';
import {role} from './auth.js';
import {integer,fail} from './validation.js';
// Academic simulator only. No financial credentials or external payment calls.
export function createPayments({query=q,database=pool,enabled=()=>process.env.BALAY_PAYMENT_SANDBOX==='1'}={}) {
 const router=express.Router();
 const guard=(req,res,next)=>{if(!enabled())fail('Payment simulator disabled',503);next();};
 router.get('/',role(),async(req,res)=>{
  const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
  res.json(await query(`SELECT p.id,p.rent_id,p.external_id,p.invoice_id,p.status,r.amount,r.paid_at,l.name FROM payments p JOIN rents r ON r.id=p.rent_id JOIN listings l ON l.id=r.listing_id WHERE ${column}=$1 ORDER BY p.id DESC`,[req.user.id]));
 });
 router.post('/checkout/:id',role('student'),guard,async(req,res)=>{
  const [r]=await query('SELECT id,amount,paid_at FROM rents WHERE id=$1 AND student_id=$2',[integer(req.params.id),req.user.id]);
  if(!r)fail('Rent not found',404);if(r.paid_at)fail('Already paid',409);
  res.json({rentId:r.id,amount:r.amount,currency:'PHP',simulated:true});
 });
 router.post('/simulate/:id',role('student'),guard,async(req,res)=>{
  const id=integer(req.params.id), outcome=req.body?.outcome;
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
   if(outcome==='success')await c.execute('UPDATE rents SET paid_at=CURRENT_TIMESTAMP WHERE id=$1',[id]);
   await c.commit();res.json({simulated:true,status,reference});
  }catch(e){await c.rollback();throw e;}finally{c.release();}
 });
 return router;
}
export const payments=createPayments();
