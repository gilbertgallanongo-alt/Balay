const get=id=>document.getElementById(id);
const rent=new URLSearchParams(location.search).get('rent');
const checkout=get('checkout'), choices=get('choices'), confirmButton=get('confirm');
let busy=false, paid=false;
async function request(path,body){
 const token=sessionStorage.getItem('token');if(!token)throw Error('Sign in as a student first.');
 const response=await fetch('/api/payments/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Payment unavailable');return data;
}
async function load(){try{if(!/^\d+$/.test(rent||''))throw Error('Select an eligible rent from Rent Tracker.');const data=await request('checkout/'+rent,{});get('amount').textContent=new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(data.amount);get('property').textContent=data.property;checkout.disabled=false;}catch(e){get('message').textContent=e.message;}}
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
load();
