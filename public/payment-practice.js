const get=id=>document.getElementById(id);
const rent=new URLSearchParams(location.search).get('rent');
const checkout=get('checkout'), choices=get('choices'), confirmButton=get('confirm');
let busy=false, paid=false;
async function request(path,body){
 const token=sessionStorage.getItem('token');if(!token)throw Error('Sign in as a student first.');
 const response=await fetch('/api/payments/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Payment unavailable');return data;
}
async function load(){try{if(!/^\d+$/.test(rent||''))throw Error('Select an eligible rent from Rent Tracker.');const data=await request('checkout/'+rent,{});get('amount').textContent=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(data.amount);get('property').textContent=data.property;
get('due').textContent=new Date(String(data.due).slice(0,10)+'T00:00:00Z').toLocaleDateString('en-PH',{dateStyle:'long',timeZone:'UTC'});
if(data.receipt){
 get('summary').textContent='Rent #'+rent+' · Verified by Stripe Sandbox';

 get('heading').textContent='Stripe test receipt';
 get('state').textContent='Paid (test)';
 get('reference').textContent=data.receipt.reference+' · '+new Date(data.receipt.date).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' PHT';
 get('confirmation-note').hidden=false;
 get('return').hidden=false;
 checkout.textContent='Print or save receipt';
 checkout.onclick=()=>window.print();
}else if(data.stripe){
 checkout.textContent='Pay with Stripe (test)';
 checkout.onclick=()=>stripeAction(true);
 get('summary').textContent='Stripe Sandbox · You will return here after checkout.';
 get('message').textContent='Test Visa 4242 4242 4242 4242 · Any future expiry and three-digit CVC.';
 await stripeAction(false);
}else if(data.xendit){
 checkout.textContent='Continue with Xendit (test)';
 checkout.onclick=checkXendit;
 get('message').textContent='Use only fictional test details. Return here to verify payment.';
}
checkout.disabled=false;}catch(e){get('message').textContent=e.message;}}
checkout.onclick=()=>{if(busy||paid)return;checkout.hidden=true;choices.hidden=false;get('outcome').focus();};
confirmButton.onclick=async()=>{
 if(busy||paid)return;
 busy=true;
 confirmButton.disabled=true;
 try{
  const data=await request('simulate/'+rent,{outcome:get('outcome').value});
  paid=data.status==='SIMULATED';
  const failed=data.status==='FAILED';
  choices.hidden=true;
  checkout.hidden=paid;
  checkout.textContent=failed?'Retry Payment':'Pay Rent';
  get('state').textContent=paid?'Paid (test)':failed?'Failed':'Cancelled';
  get('heading').textContent=paid?'Payment successful':'Payment checkout';
  get('message').textContent=paid?'Test payment recorded.':failed?'Payment declined. Your rent is still unpaid.':'Payment cancelled. Your rent is still unpaid.';
  get('reference').textContent='Test transaction reference: '+data.reference;
  get('confirmation-note').hidden=!paid;
  get('return').hidden=!paid;
 }catch(e){get('message').textContent=e.message;}
 finally{busy=false;confirmButton.disabled=false;}
};
async function stripeAction(start){
 checkout.disabled=true;
 try{
  const result=await request('stripe/'+rent,{start});
  if(result.status==='PAID'){location.replace('/payment-practice.html?rent='+rent);return;}
  if(result.status==='PENDING'){
   if(start){location.assign(result.url);return;}
   checkout.textContent='Resume Stripe test checkout';
   get('message').textContent='Payment pending. Test Visa 4242 4242 4242 4242 · Use a future expiry and three-digit CVC.';
   get('reference').textContent=result.reference;
  }
  if(result.status==='EXPIRED'){
   checkout.textContent='Start new Stripe test checkout';
   get('message').textContent='Session expired. Rent remains unpaid.';
  }
 }catch(e){get('message').textContent=e.message;}
 finally{checkout.disabled=false;}
}
async function checkXendit(){
 checkout.disabled=true;
 try{
  const data=await request('xendit/'+rent,{});
  get('reference').textContent=data.reference;
  get('state').textContent=data.status==='SIMULATED'?'Paid (test)':data.status;
  get('xlink')?.remove();
  if(data.url){
   const link=document.createElement('a');
   Object.assign(link,{id:'xlink',href:data.url,target:'_blank',rel:'noopener noreferrer',className:'button payment-primary',textContent:'Open Xendit test checkout'});
   checkout.before(link);
   checkout.textContent='Check payment status';
   get('message').textContent='Pending. Complete the test in the new tab, then check status here.';
  }else if(data.status==='SIMULATED'){
   checkout.hidden=true;
   get('return').hidden=false;
   get('message').textContent='Xendit test payment verified. No money transferred.';
  }else{
   checkout.textContent='Start new test payment';
   get('message').textContent='Session ended. Rent remains unpaid.';
  }
 }catch(e){get('message').textContent=e.message;}
 finally{checkout.disabled=false;}
}
load();
