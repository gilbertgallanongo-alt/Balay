import express from 'express';
import {rateLimit} from 'express-rate-limit';
import {q,pool} from './db.js';
import {role} from './auth.js';
import {text,integer,fail} from './validation.js';

export const inquiries=express.Router();
inquiries.use(['/inquiries','/threads','/faqs'],role(),(req,res,next)=>{
 res.set('Cache-Control','no-store');
 next();
},rateLimit({windowMs:60000,limit:45,keyGenerator:req=>String(req.user.id),
 skip:req=>req.method==='GET',message:{error:'Please wait a minute before trying again.'}}));

async function transaction(work){
 const db=await pool.getConnection();
 try{
  await db.beginTransaction();
  const result=await work(db.query);
  await db.commit();
  return result;
 }catch(e){await db.rollback();throw e;}
 finally{db.release();}
}

const join=` FROM conversations c JOIN listings l ON l.id=c.listing_id
 JOIN users s ON s.id=c.student_id JOIN users h ON h.id=l.landlord_id `;
async function thread(query,id,user,lock=false){
 const [row]=await query(`SELECT c.*,l.name,l.landlord_id,l.price,l.available,l.address,l.amenities,
 l.archived,l.auto_reply,s.name AS student,s.email,h.name AS landlord${join}
 WHERE c.id=$1 AND $2 IN(c.student_id,l.landlord_id) ${lock?'FOR UPDATE OF c,l':''}`,[integer(id),user.id]);
 if(!row)fail('Conversation not found',404);
 return row;
}
async function start(query,req){
 const [row]=await query(`INSERT INTO conversations(listing_id,student_id)
 SELECT id,$1 FROM listings WHERE id=$2 AND NOT archived
 ON CONFLICT(listing_id,student_id) DO UPDATE SET student_id=excluded.student_id RETURNING id`,
 [req.user.id,integer(req.body?.listing_id)]);
 if(!row)fail('Listing unavailable',404);
 return row.id;
}
inquiries.post('/threads',role('student'),async(req,res)=>res.json({id:await start(q,req)}));
inquiries.get('/threads-unread',role(),async(req,res)=>{
 res.set('Cache-Control','no-store');
 const [row]=await q('SELECT count(*)::int AS total FROM messages WHERE recipient_id=$1 AND read_at IS NULL',[req.user.id]);
 res.json(row);
});
inquiries.get('/threads',async(req,res)=>{
 res.json(await q(`SELECT c.*,l.name,l.archived,l.auto_reply,
 CASE WHEN c.student_id=$1 AND c.id=$2 AND l.auto_reply AND NOT l.archived THEN
 ARRAY(SELECT question FROM listing_faqs WHERE listing_id=c.listing_id AND active ORDER BY id)
 END AS questions,
 CASE WHEN c.student_id=$1 THEN h.name ELSE s.name END AS participant,
 CASE WHEN l.landlord_id=$1 THEN a.status END AS mail,
 last.id AS latest,left(last.body,90) AS preview,last.sent_at,last.kind,
 (SELECT count(*)::int FROM messages WHERE conversation_id=c.id AND recipient_id=$1 AND read_at IS NULL) AS unread
 ${join} LEFT JOIN acceptance_mail a ON a.conversation_id=c.id
 LEFT JOIN LATERAL (SELECT * FROM messages WHERE conversation_id=c.id ORDER BY id DESC LIMIT 1) last ON true
 WHERE c.student_id=$1 OR (l.landlord_id=$1 AND last.id IS NOT NULL)
 ORDER BY last.id DESC NULLS LAST,c.id DESC`,[req.user.id,req.query.open?integer(req.query.open):null]));
});
inquiries.get('/threads/:id',async(req,res)=>{
 const c=await thread(q,req.params.id,req.user);
 const after=req.query.after?integer(req.query.after):0;
 const before=req.query.before?integer(req.query.before):2147483647;
 const rows=await q(`SELECT id,sender_id,body,sent_at,kind,recipient_id FROM messages
 WHERE conversation_id=$1 AND id>$2 AND id<$3 ORDER BY id ${after?'ASC':'DESC'} LIMIT 50`,[c.id,after,before]);
 res.json(after?rows:rows.reverse());
});
inquiries.post('/threads/:id/read',async(req,res)=>{
 const c=await thread(q,req.params.id,req.user);
 await q('UPDATE messages SET read_at=now() WHERE conversation_id=$1 AND recipient_id=$2 AND id<=$3 AND read_at IS NULL',
 [c.id,req.user.id,integer(req.body?.through)]);
 res.sendStatus(204);
});

const normalize=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function answer(c,body,faqs){
 const question=normalize(body);
 const custom=faqs.find(f=>normalize(f.question)===question);
 if(custom)return custom.active?custom.answer:null;
 if(/\b(deposit|advance|charges?|included|electricity|water|utilities|pets?|curfew|rules|capacity|visiting|requirements|move in|contact)\b/.test(question))return null;
 if(/\b(rent|price|monthly rate|how much per month|magkano ang upa|magkano ang renta)\b/.test(question)){
  const amount=Number(c.price).toLocaleString('en-PH',{maximumFractionDigits:2});
  return `The monthly rent at ${c.name} is ₱${amount}. For deposits or extra fees, ask the landlord.`;
 }
 if(/\b(address|location|located|where is the boarding house|saan banda|saan po ito)\b/.test(question))return `${c.name} is located at ${c.address}.`;
 if(/\b(amenities|internet|wi fi|wifi)\b/.test(question))return c.amenities.trim()?`The landlord lists these amenities at ${c.name}: ${c.amenities.trim()}. Ask the landlord which ones are included in the rent.`:null;
 if(/\b(available|availability|vacancies|vacancy|bakante)\b/.test(question)){
  const count=Number(c.available);
  if(!count)return `No rooms are listed as available at ${c.name} right now. You can ask the landlord when a room might open up.`;
  return `The listing shows ${count} ${count===1?'room':'rooms'} available at ${c.name}. Please confirm your move-in date with the landlord.`;
 }
 return null;
}
async function send(query,req,id){
 const c=await thread(query,id,req.user,true);
 const body=text(req.body?.message??req.body?.reply,2000);
 const key=req.body.request_key==null?null:text(req.body.request_key,80);
 const student=req.user.id===c.student_id;
 const [saved]=await query(`INSERT INTO messages(conversation_id,sender_id,recipient_id,body,kind,request_key)
 VALUES($1,$2,$3,$4,'manual',$5) ON CONFLICT DO NOTHING RETURNING id`,
 [c.id,req.user.id,student?c.landlord_id:c.student_id,body,key]);
 if(!saved){
  const [prior]=await query('SELECT body FROM messages WHERE conversation_id=$1 AND sender_id=$2 AND request_key=$3',[id,req.user.id,key]);
  if(prior.body!==body)fail('Message key already used',409);
  return {id:c.inquiry_id};
 }
 if(student){
  if(!c.inquiry_id){
   const [i]=await query('INSERT INTO inquiries(listing_id,student_id,message,imported) VALUES($1,$2,$3,true) RETURNING id',[c.listing_id,c.student_id,body]);
   c.inquiry_id=i.id;
   await query('UPDATE conversations SET inquiry_id=$1 WHERE id=$2',[i.id,id]);
  }
  if(c.auto_reply&&!c.archived&&req.body.direct!==true){
   const faqs=await query('SELECT * FROM listing_faqs WHERE listing_id=$1 ORDER BY id',[c.listing_id]);
   const matched=answer(c,body,faqs);
   const reply=matched||'Thank you for asking. I don’t have that information. Your question is in the landlord’s inbox, so you don’t need to send it again.';
   await query(`INSERT INTO messages(conversation_id,recipient_id,body,kind)
    SELECT $1,$2,$3::text,'automated' WHERE $4::boolean OR NOT EXISTS
    (SELECT 1 FROM messages WHERE conversation_id=$1 AND kind='automated' AND body=$3
    AND sent_at>now()-interval '24 hours')`,[id,c.student_id,reply,!!matched&&req.body.quick===true]);
  }
 }else if(c.inquiry_id){
  await query('UPDATE inquiries SET reply=$1 WHERE id=$2',[body,req.params.legacy??c.inquiry_id]);
 }
 return {id:c.inquiry_id};
}
inquiries.post('/threads/:id',async(req,res)=>{
 text(req.body?.request_key,80);
 res.status(201).json(await transaction(query=>send(query,req,req.params.id)));
});

// Preserve dashboard and existing API clients.
inquiries.get('/inquiries',async(req,res)=>{
 const col=req.user.role==='student'?'i.student_id':'l.landlord_id';
 res.json(await q(`SELECT i.*,l.name,u.name AS student FROM inquiries i JOIN listings l ON l.id=i.listing_id JOIN users u ON u.id=i.student_id WHERE ${col}=$1 ORDER BY i.id DESC`,[req.user.id]));
});
inquiries.post('/inquiries',role('student'),async(req,res)=>{
 res.status(201).json(await transaction(async query=>send(query,req,await start(query,req))));
});
inquiries.put('/inquiries/:legacy',role('landlord'),async(req,res)=>{
 const [c]=await q('SELECT c.id FROM inquiries i JOIN conversations c USING(listing_id,student_id) WHERE i.id=$1',[integer(req.params.legacy)]);
 if(!c)fail('Inquiry not found',404);
 await transaction(query=>send(query,req,c.id));
 res.json({message:'Reply saved'});
});

inquiries.post('/threads/:id/application',async(req,res)=>{
 await transaction(async query=>{
  const c=await thread(query,req.params.id,req.user,true);
  const applying=req.user.role==='student';
  if(c.accepted_at||(applying&&c.applied_at))return;
  if(!c.inquiry_id||c.archived)fail('An active listing and an inquiry are required',409);
  if(applying){
   await query('UPDATE conversations SET applied_at=now() WHERE id=$1',[c.id]);
  }else{
   if(!c.applied_at)fail('No pending application',409);
   if(!c.available)fail('No rooms available',409);
   await query('UPDATE listings SET available=available-1 WHERE id=$1',[c.listing_id]);
   const [row]=await query('UPDATE conversations SET accepted_at=now() WHERE id=$1 RETURNING accepted_at',[c.id]);
   const {student,email,landlord,name,id}=c;
   await query('INSERT INTO acceptance_mail(conversation_id,payload) VALUES($1,$2)',[id,{student,email,landlord,name,id,date:row.accepted_at}]);
  }
  await query(`INSERT INTO messages(conversation_id,sender_id,recipient_id,kind,body)
   VALUES($1,$2,$3,'application',$4)`,[c.id,req.user.id,applying?c.landlord_id:c.student_id,
   applying?'Application submitted':'Application accepted. Confirm rental terms and move-in details with your landlord.']);
 });
 res.sendStatus(204);
});
inquiries.post('/threads/:id/retry',role('landlord'),async(req,res)=>{
 const c=await thread(q,req.params.id,req.user);
 const result=await q("UPDATE acceptance_mail SET status='queued',attempts=0,next_try=now() WHERE conversation_id=$1 AND status='failed'",[c.id]);
 if(!result.affectedRows)fail('Email is not eligible for retry',409);
 res.sendStatus(204);
});

inquiries.use('/faqs/:listing',role('landlord'),async(req,res,next)=>{
 const [listing]=await q('SELECT id,name,auto_reply FROM listings WHERE id=$1 AND landlord_id=$2',[integer(req.params.listing),req.user.id]);
 if(!listing)fail('Listing not found',404);
 req.listing=listing;
 next();
});
inquiries.get('/faqs/:listing',async(req,res)=>{
 res.json({...req.listing,rows:await q('SELECT * FROM listing_faqs WHERE listing_id=$1 ORDER BY id',[req.listing.id])});
});
inquiries.put('/faqs/:listing',async(req,res)=>{
 const {enabled,question,answer,active,id}=req.body??{};
 const listing=req.listing.id;
 if(typeof enabled==='boolean'){
  await q('UPDATE listings SET auto_reply=$1 WHERE id=$2',[enabled,listing]);
 }else{
  const values=[listing,text(question,250),text(answer,2000),active];
  if(typeof active!=='boolean'||!normalize(question))fail('Check question and active setting');
  if(id){
   const result=await q('UPDATE listing_faqs SET question=$2,answer=$3,active=$4 WHERE listing_id=$1 AND id=$5',[...values,integer(id)]);
   if(!result.affectedRows)fail('Question not found',404);
  }else await q('INSERT INTO listing_faqs(listing_id,question,answer,active) VALUES($1,$2,$3,$4)',values);
 }
 res.sendStatus(204);
});
inquiries.delete('/faqs/:listing/:id',async(req,res)=>{
 const result=await q('DELETE FROM listing_faqs WHERE listing_id=$1 AND id=$2',[req.listing.id,integer(req.params.id)]);
 if(!result.affectedRows)fail('Question not found',404);
 res.sendStatus(204);
});
