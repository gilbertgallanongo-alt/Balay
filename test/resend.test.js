import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptance,resend} from '../src/mail.js';

test('HTTPS acceptance keeps its key on retries and requires provider acknowledgment',async()=>{
 const env={SMTP_FROM:'mail@example.test',RESEND_API_KEY:'test-only'};
 const event={id:3,date:'2026-12-14T00:00:00Z',student:'Student',landlord:'Owner',name:'House',email:'tenant@example.test'};
 const message=acceptance(event,env);
 const keys=new Set();
 for(const status of [429,503,403,200]){
  const transport=resend(env,event,async(url,options)=>{
   assert.equal(url,'https://api.resend.com/emails');
   keys.add(options.headers['Idempotency-Key']);
   assert.deepEqual(JSON.parse(options.body).to,[event.email]);
   return Response.json({id:'test-id'},{status});
  });
  if(status===200)assert.deepEqual((await transport.sendMail(message)).accepted,[event.email]);
  else await assert.rejects(transport.sendMail(message),{permanent:status===403});
 }
 assert.equal(keys.size,1);
 assert.ok([...keys][0]);
 await assert.rejects(resend(env,event,async()=>Response.json({})).sendMail(message),/acknowledgment/);
});
