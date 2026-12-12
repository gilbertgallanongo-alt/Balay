import test from 'node:test';
import assert from 'node:assert/strict';
import {stripeClient,stripeCheckout} from '../src/stripe-checkout.js';

function fixture(){
 const rent={id:3,amount:'2500.00',paid_at:null};
 const state={rent,attempts:0,created:0};
 const db={getConnection:async()=>({
  beginTransaction(){},commit(){},rollback(){},release(){},
  async query(sql,args){
   if(sql.includes('FROM rents'))return args.length===2 && args[1]!==9?[]:[rent];
   return [state.payment];
  },
  async execute(sql,args){
   if(sql.startsWith('INSERT INTO payments'))state.payment={external_id:args[1],invoice_id:args[2],status:'PENDING'};
   else if(sql.startsWith('UPDATE payments SET external_id'))Object.assign(state.payment,{external_id:args[0],status:'PAID'});
   else if(sql.startsWith('UPDATE payments SET status'))state.payment.status='CANCELLED';
   else if(sql.startsWith('UPDATE rents'))rent.paid_at=true;
   else if(sql.startsWith('INSERT INTO payment_attempts'))state.attempts++;
   else assert.fail(sql);
   return [{affectedRows:1}];
  }
 })};
 const sessions={
  async create(body){
   state.created++;
   state.body=body;
   state.session={id:'cs_test_'+state.created,livemode:false,mode:body.mode,metadata:body.metadata,
    currency:'php',amount_total:250000,status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/cs_test_demo'};
   return state.session;
  },
  async retrieve(id){assert.equal(id,state.session.id);return state.session;}
 };
 state.run=(start=true,user=9)=>stripeCheckout(db,3,user,start,{checkout:{sessions}});
 return state;
}

test('Stripe SDK rejects live, empty and publishable keys',()=>{
 for(const key of ['sk_live_fake','','pk_test_fake'])assert.throws(()=>stripeClient(key));
 assert.ok(stripeClient('sk_test_fake').checkout.sessions);
});
test('Stripe checkout requires rent ownership and explicit start',async()=>{
 const f=fixture();
 await assert.rejects(f.run(true,8),/not found/);
 assert.equal((await f.run(false)).status,'UNPAID');
 assert.equal(f.created,0);
});
test('Stripe resumes unpaid checkout and settles only once on verified return',async()=>{
 const f=fixture();
 await f.run();
 assert.equal(f.body.line_items[0].price_data.unit_amount,250000);
 assert.deepEqual(f.body.allowed_payment_method_types,['card']);
 assert.equal(f.body.payment_method_types,undefined);
 assert.equal((await f.run(false)).status,'PENDING');
 assert.equal(f.created,1);
 assert.equal(f.rent.paid_at,null);
 Object.assign(f.session,{status:'complete',payment_status:'paid',payment_intent:'pi_demo'});
 for(let i=0;i<2;i++)assert.equal((await f.run(false)).reference,'pi_demo');
 assert.equal(f.attempts,1);
 assert.ok(f.rent.paid_at);
});
for(const mismatch of [{livemode:true},{id:'cs_live_no'},{amount_total:99},{metadata:{rentId:'4'}},{currency:'usd'},{payment_status:'unpaid'}]){
 test('Stripe rejects '+JSON.stringify(mismatch),async()=>{
  const f=fixture();await f.run();
  Object.assign(f.session,{status:'complete',payment_status:'paid',payment_intent:'pi_demo'},mismatch);
  await assert.rejects(f.run(false));
  assert.equal(f.rent.paid_at,null);
  assert.equal(f.attempts,0);
 });
}
test('expired Stripe checkout permits a new payment',async()=>{
 const f=fixture();await f.run();
 f.session.status='expired';
 assert.equal((await f.run(false)).status,'EXPIRED');
 assert.equal(f.rent.paid_at,null);
 await f.run();
 assert.equal(f.created,2);
});

import { hostedDemo, matchesDemoBill } from '../src/payments.js';
test('hosted Stripe requires the designated Render origin and a test secret',()=>{
 const env={RENDER:'true',PUBLIC_URL:'https://balay-20g1.onrender.com',STRIPE_TEST_SECRET_KEY:'sk_test_dummy'};
 assert.ok(hostedDemo(env));
 for(const k of Object.keys(env))assert.equal(hostedDemo({...env,[k]:'wrong'}),false);
});
test('hosted demo requires every seeded bill field to match',()=>{
 const r={id:4,amount:'2500.00',name:'Amber Student House',email:'student1@example.com',due:'2027-01-01'};
 assert.ok(matchesDemoBill(r));
 for(const k of Object.keys(r))assert.equal(matchesDemoBill({...r,[k]:'wrong'}),false);
});
