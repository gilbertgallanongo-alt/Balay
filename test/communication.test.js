import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import nodemailer from 'nodemailer';
import {chromium} from 'playwright';

const target=process.env.BALAY_LOCAL_TEST;
test('private chat, FAQ, applications, rent and captured acceptance email',{skip:!target},async t=>{
 const url=new URL(target);
 assert.equal(url.hostname,'127.0.0.1');
 const schema='chat_'+randomBytes(8).toString('hex');
 url.searchParams.set('options','-c search_path='+schema);
 process.env.DATABASE_URL=url.href;
 process.env.PGSSLMODE='disable';
 const {pool,q}=await import('../src/db.js');
 const {app}=await import('../src/server.js');
 const {processMail}=await import('../src/mail.js');
 await pool.query('CREATE SCHEMA '+schema);
 t.after(async()=>{await pool.query('DROP SCHEMA '+schema+' CASCADE');await pool.end();});
 const sql=await readFile(new URL('../schema.sql',import.meta.url),'utf8');
 await pool.query(sql);
 const tokens=[];
 for(const [i,role] of ['student','landlord','student','landlord'].entries()){
  const token=randomBytes(32).toString('hex');
  tokens.push(token);
  await q('INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)',['Test '+i,i+'@example.test','unused',role]);
  await q("INSERT INTO sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest('hex'),i+1]);
 }
 await q("INSERT INTO listings(landlord_id,name,address,price,amenities,description,available) VALUES(2,'Garden House','Main Road',3500,'Water','Test',2)");
 await q("INSERT INTO inquiries(listing_id,student_id,message,reply) VALUES(1,3,'Earlier','Reply')");
 await pool.query(sql);await pool.query(sql);
 assert.equal((await q('SELECT * FROM messages')).length,2);
 const server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 async function api(who,path,method='GET',data,status=200){
  const response=await fetch(base+'/api/'+path,{method,headers:{Authorization:'Bearer '+tokens[who],'Content-Type':'application/json'},body:JSON.stringify(data)});
  const body=await response.text();
  assert.equal(response.status,status,path+' '+body);
  return body&&JSON.parse(body);
 }
 const [a,b]=await Promise.all([1,2].map(()=>api(0,'threads','POST',{listing_id:1})));
 assert.equal(a.id,b.id);
 const path='threads/'+a.id;
 await api(4,path,'GET',undefined,401);
 await api(2,path,'GET',undefined,404);
 await api(3,path,'POST',{message:'hi',request_key:'x'},404);
 await api(3,'faqs/1','PUT',{enabled:false},404);
 await api(0,path,'POST',{message:' ',request_key:'x'},400);
 const faq={question:'Are pets allowed?',answer:'No pets',active:true};
 await api(1,'faqs/1','PUT',faq,204);
 const send=(who,message,request_key)=>api(who,path,'POST',{message,request_key},201);
 await Promise.all([1,2].map(()=>send(0,'Are pets allowed?','1')));
 assert.deepEqual((await api(0,path)).map(m=>m.body),[faq.question,faq.answer]);
 assert.equal((await api(1,'threads'))[0].unread,1);
 await api(1,'faqs/1','PUT',{...faq,id:1,active:false},204);
 await send(0,'Are pets allowed?','2');
 await send(0,'Unknown?','3');
 assert.equal((await api(0,path)).filter(m=>m.body.startsWith('Thank you')).length,1);
 await api(1,'faqs/1/1','DELETE',undefined,204);
 await api(1,'faqs/1','PUT',{enabled:false},204);
 await send(0,'monthly rent','4');
 assert.equal((await api(0,path)).length,6);
 await api(1,'faqs/1','PUT',{enabled:true},204);
 await api(1,path+'/application','POST',{},409);
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const pages=[];
 for(const i of [0,1]){
  const page=await browser.newPage({viewport:i?{width:1200,height:850}:{width:360,height:720}});
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>console.error(e.message));
  await page.addInitScript(token=>sessionStorage.setItem('token',token),tokens[i]);
  if(i)await page.goto(base+'/#inquiries/'+a.id);
  else{
   await page.goto(base+'/#listing/1');
   await page.getByText('Message landlord').click();
  }
  await page.locator('.bubble').first().waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  pages.push(page);
 }
 const [tenant,owner]=pages;
 await tenant.locator('textarea').fill('How much is the monthly rent?');
 await tenant.getByText('Send',{exact:true}).click();
 await owner.locator('.history').getByText(/3500/).waitFor();
 await tenant.context().setOffline(true);
 await owner.locator('textarea').fill('<b>Manual reply</b>'+'x'.repeat(500));
 await owner.getByText('Send',{exact:true}).click();
 await owner.locator('.history').getByText(/Manual reply/).waitFor();
 await tenant.context().setOffline(false);
 await tenant.locator('.history').getByText(/Manual reply/).waitFor();
 assert.equal(await tenant.locator('.history b').count(),0);
 assert.equal(await tenant.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await tenant.reload();
 await tenant.locator('.history').getByText(/Manual reply/).waitFor();
 tenant.on('dialog',d=>d.accept());
 await tenant.getByText('Apply for a room').click();
 await owner.getByText('Accept tenant').waitFor();
 assert.equal((await q('SELECT * FROM acceptance_mail')).length,0);
 await api(3,path+'/application','POST',{},404);
 await Promise.all([1,2].map(()=>api(1,path+'/application','POST',{},204)));
 await tenant.locator('.actions').getByText(/Accepted/).waitFor();
 assert.equal((await q('SELECT available FROM listings'))[0].available,1);
 const [{inquiry_id}]=await api(0,'threads');
 await api(1,'rents','POST',{inquiry_id,due:'2027-01-01',amount:3500},201);
 assert.equal((await api(0,'rents')).length,1);
 const env={SMTP_FROM:'balay@example.test',PUBLIC_URL:base};
 await processMail(env,{sendMail:async()=>{throw Error('offline');}});
 assert.equal((await q('SELECT status FROM acceptance_mail'))[0].status,'queued');
 await q('UPDATE acceptance_mail SET next_try=now()');
 await processMail(env);
 assert.equal((await api(1,'threads'))[0].mail,'failed');
 await api(1,path+'/retry','POST',{},204);
 let mail='',count=0;
 const capture=createServer(socket=>{
  socket.write('220 localhost\r\n');
  let buffer='',data=false;
  socket.on('data',chunk=>{
   buffer+=chunk;
   while(buffer.includes('\r\n')){
    const n=buffer.indexOf('\r\n'),line=buffer.slice(0,n);
    buffer=buffer.slice(n+2);
    if(data&&line!=='.'){mail+=line+'\n';continue;}
    if(line==='DATA'){data=true;socket.write('354 proceed\r\n');continue;}
    if(line==='.'){data=false;count++;}
    if(line.startsWith('RCPT'))mail+=line;
    if(line==='QUIT')socket.end('221 goodbye\r\n');
    else socket.write('250 OK\r\n');
   }
  });
 }).listen(0,'127.0.0.1');
 await once(capture,'listening');
 t.after(()=>capture.close());
 const transport=nodemailer.createTransport({host:'127.0.0.1',port:capture.address().port});
 await Promise.all([processMail(env,transport),processMail(env,transport)]);
 assert.equal(count,1);
 assert.match(mail,/RCPT TO:<0@example.test>/);
 assert.match(mail,/Test 1 accepted your application for Garden House/);
 assert.match(mail,/Hello Test 0/);
 assert.equal((await api(1,'threads'))[0].mail,'sent');
 assert.equal((await api(1,'threads-unread')).total,0);
 await q("INSERT INTO messages(conversation_id,sender_id,recipient_id,kind,body) SELECT $1,2,1,'manual','Page '||n FROM generate_series(1,55) n",[a.id]);
 await tenant.reload();
 await tenant.getByText('Earlier messages').click();
 await tenant.locator('.history').getByText('Are pets allowed?',{exact:false}).first().waitFor();
 assert.equal(await tenant.locator('.bubble').count(),66);
 await tenant.locator('.context > a').click();
 await tenant.getByPlaceholder('Search conversations').fill('Garden');
 await tenant.locator('.results a').first().waitFor();
 await owner.goto(base+'/#mine');
 await owner.getByText('FAQs',{exact:true}).click();
 await owner.getByLabel('Question',{exact:true}).fill('When is curfew?');
 await owner.getByLabel('Automated answer',{exact:true}).fill('Ask the caretaker.');
 await owner.getByText('Add question').click();
 await owner.getByText('Save changes').waitFor();
 const other='threads/'+(await api(2,'threads'))[0].id;
 await api(2,other+'/application','POST',{},204);
 await q('UPDATE listings SET available=0');
 await api(1,other+'/application','POST',{},409);
 assert.equal((await api(2,'threads'))[0].accepted_at,null);
 assert.equal((await q('SELECT * FROM acceptance_mail')).length,1);
 await q('UPDATE listings SET available=1');
 await q("UPDATE users SET email='bad' WHERE id=3");
 await api(1,other+'/application','POST',{},204);
 await processMail(env,transport);
 assert.equal(count,1);
 const [invalid]=await q('SELECT status FROM acceptance_mail WHERE conversation_id=$1',[Number(other.split('/')[1])]);
 assert.equal(invalid.status,'failed');
 assert.ok((await api(2,'threads'))[0].accepted_at);
});
