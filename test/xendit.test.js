import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutTest,testKey} from '../src/xendit.js';

test('reject production and missing credentials',()=>{
 for(const key of ['','xnd_production_fake','xnd_development_','live']) assert.equal(testKey(key),false);
});

function fixture(){
 const rent={amount:'2400.00',paid_at:null};
 let payment;
 const state={rent,attempts:0,requests:[],response:{}};
 const db={getConnection:async()=>({
  beginTransaction(){},commit(){},rollback(){state.rolledBack=true;},release(){},
  async execute(sql,args){
   if(sql.startsWith('SELECT amount'))return [[rent]];
   if(sql.startsWith('SELECT *'))return [[payment]];
   if(sql.startsWith('UPDATE rents'))rent.paid_at=true;
   else if(sql.startsWith('INSERT INTO payment_attempts'))state.attempts++;
   else if(sql.startsWith('INSERT INTO payments')){
    const [,external_id,invoice_id,checkout_url,status]=args;
    payment={external_id,invoice_id,checkout_url,status};
   }else assert.fail(sql);
  }
 })};
 state.run=()=>checkoutTest(db,3,1,'xnd_development_dummy',async(url,options)=>{
   state.requests.push(options.method);
   if(options.body){
    assert.equal(url,'https://api.xendit.co/sessions');
    state.body=JSON.parse(options.body);
    assert.equal(state.body.amount,2400);
   }else assert.equal(url,'https://api.xendit.co/sessions/ps-test');
   return Response.json({...state.body,status:'ACTIVE',payment_session_id:'ps-test',payment_link_url:'https://xen.to/test',...state.response});
 });
 return state;
}
test('create, resume, verify and record only once',async()=>{
 const f=fixture();
 assert.equal((await f.run()).url,'https://xen.to/test');
 assert.equal((await f.run()).status,'PENDING');
 assert.equal(f.rent.paid_at,null);
 f.response={status:'COMPLETED'};
 for(let i=0;i<2;i++)assert.equal((await f.run()).status,'SIMULATED');
 assert.ok(f.rent.paid_at);
 assert.equal(f.attempts,1);
 assert.deepEqual(f.requests,['POST','GET','GET']);
});
for(const field of ['amount','currency','reference_id','payment_session_id','session_type']){
 test('reject mismatched '+field,async()=>{
  const f=fixture();await f.run();
  f.response={status:'COMPLETED',[field]:'wrong'};
  await assert.rejects(f.run(),/mismatch/);
  assert.ok(f.rolledBack);
  assert.equal(f.rent.paid_at,null);
 });
}
test('expired session stays unpaid and allows retry',async()=>{
 const f=fixture();await f.run();
 f.response={status:'EXPIRED'};
 assert.equal((await f.run()).status,'CANCELLED');
 assert.equal(f.rent.paid_at,null);
 f.response={};
 await f.run();
 assert.deepEqual(f.requests,['POST','GET','POST']);
});
