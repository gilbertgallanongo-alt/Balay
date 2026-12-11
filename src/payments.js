import express from 'express';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {q,pool} from './db.js';
import {role} from './auth.js';
import {integer,fail} from './validation.js';
export const payments=express.Router();
payments.get('/',role(),async(req,res)=>{
 const column=req.user.role==='student'?'r.student_id':'l.landlord_id';
 res.json(await q(`SELECT p.id,p.rent_id,p.external_id,p.invoice_id,p.status,r.amount,r.paid_at,l.name FROM payments p JOIN rents r ON r.id=p.rent_id JOIN listings l ON l.id=r.listing_id WHERE ${column}=$1 ORDER BY p.id DESC`,[req.user.id]));
});
payments.post('/checkout/:id',role('student'),async(req,res)=>{
 const key=process.env.XENDIT_TEST_KEY;if(!key||!key.startsWith('xnd_development_'))fail('Configure Xendit test key',503);
 const [r]=await q('SELECT * FROM rents WHERE id=$1 AND student_id=$2',[integer(req.params.id),req.user.id]);if(!r)fail('Rent not found',404);if(r.paid_at)fail('Already paid',409);
 const external=randomUUID();await q('INSERT INTO payments(rent_id,external_id) VALUES($1,$2) ON CONFLICT (rent_id) DO NOTHING',[r.id,external]);
 const [p]=await q('SELECT * FROM payments WHERE rent_id=$1',[r.id]);
 if(p.invoice_id){const check=await fetch('https://api.xendit.co/v2/invoices/'+encodeURIComponent(p.invoice_id),{headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64')},signal:AbortSignal.timeout(10000)});if(!check.ok)fail('Unable to verify existing invoice',503);const d=await check.json();if(d.id!==p.invoice_id||d.external_id!==p.external_id||Number(d.amount)!==Number(r.amount)||d.currency!=='PHP')fail('Payment mismatch',409); if(['PAID','SETTLED'].includes(d.status)){if(Number(d.paid_amount)!==Number(r.amount))fail('Payment amount mismatch',409);await q("UPDATE payments SET status='PAID' WHERE id=$1 AND invoice_id=$2",[p.id,p.invoice_id]);await q("UPDATE rents SET paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP) WHERE id=$1",[r.id]);return res.json({paid:true});}if(d.status==='EXPIRED'){const changed=await q("UPDATE payments SET external_id=$1,invoice_id=NULL,checkout_url=NULL,status='PENDING' WHERE id=$2 AND invoice_id=$3 AND status<>'PAID'",[external,p.id,p.invoice_id]);if(!changed.affectedRows)fail('Checkout changed; retry',409);p.external_id=external;}else if(d.status==='PENDING'&&p.checkout_url)return res.json({url:p.checkout_url});else fail('Invoice status requires review',409);}
 if(p.external_id!==external)fail('Checkout pending; ask administrator to reconcile',409);
 const response=await fetch('https://api.xendit.co/v2/invoices',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(key+':').toString('base64'),'Content-Type':'application/json'},body:JSON.stringify({external_id:external,amount:Number(r.amount),currency:'PHP',description:'Test rent '+r.id,success_redirect_url:process.env.PUBLIC_URL}),signal:AbortSignal.timeout(10000)});
 if(!response.ok){if([400,401,403,422].includes(response.status))await q('DELETE FROM payments WHERE id=$1 AND external_id=$2 AND invoice_id IS NULL',[p.id,external]);fail('Payment provider unavailable; retry or review pending checkout',503);}
 const d=await response.json();if(!d.id||!d.invoice_url?.startsWith('https://'))fail('Invalid provider response',502);
 await q('UPDATE payments SET invoice_id=$1,checkout_url=$2 WHERE id=$3',[d.id,d.invoice_url,p.id]);res.json({url:d.invoice_url});
});
payments.post('/webhook',async(req,res)=>{
 const expected=Buffer.from(process.env.XENDIT_CALLBACK_TOKEN||'');const actual=Buffer.from(req.get('x-callback-token')||'');
 if(!expected.length||expected.length!==actual.length||!timingSafeEqual(expected,actual))fail('Invalid callback',401);
 const d=req.body;if(d.status!=='PAID')return res.json({received:true});
 const c=await pool.getConnection();try{await c.beginTransaction();const [[p]]=await c.execute('SELECT p.*,r.amount FROM payments p JOIN rents r ON r.id=p.rent_id WHERE p.external_id=$1 FOR UPDATE',[d.external_id||'']);
 if(!p||p.invoice_id!==d.id||Number(d.paid_amount)!==Number(p.amount)||d.currency!=='PHP')fail('Payment mismatch',400);
 await c.execute("UPDATE payments SET status='PAID' WHERE id=$1",[p.id]);await c.execute('UPDATE rents SET paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP) WHERE id=$1',[p.rent_id]);await c.commit();res.json({received:true});}catch(e){await c.rollback();throw e;}finally{c.release();}
});
