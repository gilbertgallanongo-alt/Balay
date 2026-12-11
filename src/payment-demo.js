import { createServer } from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createCheckoutService } from './stripe-payments.js';
import { createWebhookHandler } from './stripe-webhook.js';
import { createSettlementService } from './stripe-settlement.js';
import { createSettlementAdapter, createPaymentLookup } from './stripe-database.js';

// Local fictional demonstration only. No provider SDK, environment or database access.
export function createPaymentDemo() {
  const secret = randomBytes(32);
  let rent = { id: 1, amount: '2500.00', paid_at: null };
  let payment = { invoice_id: 'cs_test_local_demo', external_id: 'pending-demo', status: 'PENDING' };
  const sign = body => createHmac('sha256', secret).update(body).digest('hex');
  let queue = Promise.resolve();
  const database = { async getConnection() {
    let snapshot;
    return {
      async beginTransaction() { snapshot = [{...rent}, {...payment}]; },
      async query(sql) { return [{...(sql.includes('FROM rents') ? rent : payment)}]; },
      async execute(sql, args) {
        if (sql.startsWith('UPDATE payments')) { payment.external_id = args[0]; payment.status = 'PAID'; }
        else if (sql.startsWith('UPDATE rents')) rent.paid_at = new Date().toISOString();
        else throw Error('Unexpected mock query');
        return [{affectedRows: 1}];
      },
      async commit() {}, async rollback() { [rent, payment] = snapshot; }, release() {}
    };
  }};
  const findPayment = createPaymentLookup({query: async (_, [id]) => id === payment.invoice_id ? [{...rent,...payment,rent_id:rent.id}] : []});
  const settlePayment = createSettlementService({database:createSettlementAdapter({database})});
  const handler = createWebhookHandler({findPayment,settlePayment,verifyEvent(body, signature) {
    if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(body),'hex'))) throw Error('Invalid demo signature');
    return JSON.parse(body.toString());
  }});
  const checkout = createCheckoutService({createSession: async input => ({id:payment.invoice_id,...input,simulated:true})});
  const server = createServer(async (req,res) => {
    const json = (status, body) => {res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
    try {
      if (req.method === 'GET' && req.url === '/') {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(await readFile(new URL('../docs/payment-demo.html',import.meta.url)));}
      if (req.method === 'GET' && req.url === '/state') return json(200,{rent,payment,simulated:true});
      if (req.method === 'POST' && req.url === '/checkout') return json(rent.paid_at?409:200,rent.paid_at?{error:'Already paid'}:await checkout(rent));
      if (req.method === 'POST' && ['/demo-outcome','/webhook'].includes(req.url)) {
        let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>32768)return json(413,{error:'Payload too large'});chunks.push(chunk);}
        let body=Buffer.concat(chunks), signature=req.headers['x-demo-signature'];
        if(req.url==='/demo-outcome'){
          let input;try{input=JSON.parse(body.toString());}catch{return json(400,{error:'Invalid JSON'});}
          if(!['success','failed','cancelled'].includes(input?.outcome))return json(400,{error:'Invalid outcome'});
          if(input.outcome!=='success')return json(200,{simulated:true,status:input.outcome.toUpperCase()});
          body=Buffer.from(JSON.stringify({livemode:false,type:'checkout.session.completed',data:{object:{id:payment.invoice_id,payment_status:'paid',currency:'php',amount_total:250000,metadata:{rentId:'1'},payment_intent:'pi_test_local_demo'}}}));signature=sign(body);
        }
        const run=async()=>{let status=200;await handler({body,headers:{'stripe-signature':signature}},{status(code){status=code;return this;},json(value){json(status,{...value,simulated:true});}},()=>json(400,{error:'Demo event rejected'}));};
        const job=queue.then(run);queue=job.catch(()=>{});await job;return;
      }
      json(404,{error:'Not found'});
    }catch{if(!res.headersSent)json(500,{error:'Demo error'});else res.end();}
  });
  return server;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){createPaymentDemo().listen(3100,'127.0.0.1',()=>console.log('Fictional payment demo: http://127.0.0.1:3100'));}
