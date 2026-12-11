import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createPayments,allowedTestRent} from '../src/payments.js';
async function run(outcome,{user={id:1,role:'student'},enabled=true,existing=null,paid=false}={}){
 const calls=[];const r={id:2,amount:'2500.00',paid_at:paid?'2026-01-01':null};
 const c={beginTransaction:async()=>calls.push('begin'),commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>calls.push('release'),execute:async(sql,args)=>{calls.push(sql);if(sql.startsWith('SELECT id'))return [[r]];if(sql.startsWith('SELECT *'))return [[existing].filter(Boolean)];return [{}];}};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.user=user;next();});app.use(createPayments({database:{getConnection:async()=>c},enabled:()=>enabled,allowed:()=>true}));app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.message}));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));try{const res=await fetch(`http://127.0.0.1:${server.address().port}/simulate/2`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({outcome})});return {status:res.status,body:await res.json(),calls};}finally{await new Promise(r=>server.close(r));}
}
test('sandbox success marks rent paid transactionally',async()=>{const r=await run('success');assert.equal(r.status,200);assert.equal(r.body.status,'SIMULATED');assert.ok(r.calls.some(x=>x.startsWith('UPDATE rents')));assert.ok(r.calls.includes('commit'));assert.equal(r.calls.filter(x=>x.startsWith('INSERT INTO payment_attempts')).length,1);});
for(const outcome of ['failed','cancelled'])test(`${outcome} leaves rent unpaid`,async()=>{const r=await run(outcome);assert.equal(r.status,200);assert.ok(!r.calls.some(x=>x.startsWith('UPDATE rents')));assert.equal(r.calls.filter(x=>x.startsWith('INSERT INTO payment_attempts')).length,1);});
test('disabled simulator rejects requests',async()=>assert.equal((await run('success',{enabled:false})).status,503));
test('landlord cannot simulate student payment',async()=>assert.equal((await run('success',{user:{id:1,role:'landlord'}})).status,403));
test('existing external payment preserved',async()=>{const r=await run('success',{existing:{external_id:'old-provider'}});assert.equal(r.status,409);assert.ok(r.calls.includes('rollback'));});
test('invalid outcome rejected',async()=>assert.equal((await run('invalid')).status,400));
test('successful retry is idempotent',async()=>{const r=await run('success',{paid:true,existing:{external_id:'sandbox-existing',status:'SIMULATED'}});assert.equal(r.body.reference,'sandbox-existing');assert.ok(!r.calls.some(x=>x.startsWith('INSERT INTO payment_attempts')));assert.ok(!r.calls.some(x=>x.startsWith('UPDATE rents')));});

test("test payment requires both flags and explicit rent ID",()=>{const env={BALAY_PAYMENT_SANDBOX:"1",BALAY_ISOLATED_TEST_DATABASE:"1",BALAY_TEST_RENT_IDS:"2, 4"};assert.equal(allowedTestRent(2,env),true);assert.equal(allowedTestRent(3,env),false);assert.equal(allowedTestRent(2,{...env,BALAY_ISOLATED_TEST_DATABASE:"0"}),false);});
