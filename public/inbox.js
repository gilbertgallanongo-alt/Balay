const stamp = value => {
 if (!value) return '';
 const date = new Date(value);
 if (Number.isNaN(date.getTime())) return '';
 return date.toLocaleString('en-PH', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
 });
};
const feedback=e=>e instanceof TypeError||e.name==='TimeoutError'?'Connection interrupted. Please try again.':e.message;

export function renderInquiries({main,id,user,api,esc,go}){
 const owner=user.role==='landlord';
 main.innerHTML=`<div class="chat ${id?'selected':''}">
 <section class="threads"><h1>Messages</h1>
 <input type="search" placeholder="Search conversations" aria-label="Search conversations">
 <div class="results">Loading…</div></section>
 <section class="conversation">${id?`
 <div class="context"><a href="#inquiries">← Messages</a><div class="details"></div></div>
 <div class="scroll"><button class="secondary older" hidden>Earlier messages</button>
 <div class="history" role="log">Loading…</div></div>
 <div class="compose"><div class="chat-help" hidden>
 <div class="chat-modes" role="group" aria-label="Message options">
 <button type="button" data-mode="faq">Quick questions</button>
 <button type="button" data-mode="direct">Chat with landlord</button></div>
 <div class="quick-list" aria-label="Frequently asked questions"></div>
 <small class="direct-note" hidden>Only the landlord can reply. You’ll see their answer here.</small>
 </div><div role="alert"></div><form>
 <textarea rows="1" aria-label="Message" placeholder="Write a message" maxlength="2000" required></textarea><button disabled>Send</button></form></div>`:'<p class="placeholder">Choose a conversation to read and reply.</p>'}</section>
 <div class="connection" role="status"></div><dialog class="inbox-dialog"></dialog></div>`;
 const root=main.firstElementChild;
 const find=s=>root.querySelector(s);
 const search=find('input'),list=find('.results'),history=find('.history'),scroll=find('.scroll');
 const input=find('textarea'),form=find('form'),older=find('.older'),error=find('[role=alert]');
 let rows=[],current,first,last,loading=false,again=false,request,timer,previous='';
 function show(){
  const matches=rows.filter(r=>(r.participant+' '+r.name).toLowerCase().includes(search.value.trim().toLowerCase()));
  list.innerHTML=matches.map(r=>`<a href="#inquiries/${r.id}" ${Number(r.id)===Number(id)?'aria-current="page"':''}>
   <span class="avatar">${esc(Array.from(r.participant)[0])}</span>
   <span><strong>${esc(r.participant)}</strong><small>${esc(r.name)}</small>
   <small>${r.kind==='automated'?'Auto · ':''}${esc(r.preview||'Start a conversation')}</small>
   <small>${stamp(r.sent_at)}</small></span>${r.unread?`<b>${r.unread}</b>`:''}</a>`).join('')||
   (rows.length?'No matching conversations.':owner?'New inquiries will appear here.':'<a href="#browse">Find a boarding house to message</a>');
 }
 search.oninput=show;
 function details(c){
  find('.details').innerHTML=`<div><strong>${esc(c.participant)}</strong> · ${owner||c.archived?esc(c.name):`<a href="#listing/${c.listing_id}">${esc(c.name)}</a>`}</div>
  <div class="actions">${c.accepted_at?`Accepted · ${stamp(c.accepted_at)} ${owner?' · Email: '+esc(({queued:'Queued',sending:'Sending',sent:'Accepted by email provider',failed:'Failed',uncertain:'Delivery unconfirmed'})[c.mail]||'Not recorded'):''}`:c.applied_at?'Application pending':''}
  ${c.mail==='failed'?'<button data-action="retry">Retry email</button>':''}
  ${!c.archived&&c.inquiry_id&&!c.accepted_at&&(owner?c.applied_at:!c.applied_at)?`<button data-action="application">${owner?'Accept application':'Apply for a room'}</button>`:''}
  ${owner&&c.inquiry_id&&c.accepted_at&&!c.archived?'<button class="secondary" data-rent>Assign rent</button>':''}</div>`;
  const action=find('[data-action]');
  if(action)action.onclick=async()=>{
   if(action.dataset.action==='application'&&!confirm(owner?'Accept this tenant, reserve one room and queue an email?':'Submit a rental application to this landlord?'))return;
   action.disabled=true;
   try{await api('/threads/'+id+'/'+action.dataset.action,'POST',{});error.textContent='';refresh();}
   catch(e){error.textContent=feedback(e);action.disabled=false;}
  };
  if(find('[data-rent]'))find('[data-rent]').onclick=()=>rentDialog(find('dialog'),c,api,go,esc);
 }
 function bubble(m){
  return `<div class="bubble ${m.sender_id!=null&&Number(m.sender_id)===Number(user.id)?'mine':''}"><small>${m.kind==='automated'?'Automated reply':m.kind==='application'?'Application':m.sender_id!=null&&Number(m.sender_id)===Number(user.id)?'You':esc(current.participant)} · ${stamp(m.sent_at)||'Original time not recorded'}</small>${esc(m.body)}</div>`;
 }
 const modeKey='balay-direct-'+user.id+'-'+id;
 let direct=!owner&&sessionStorage.getItem(modeKey)==='yes',lastOptions='';
 function updateHelp(){
  const help=find('.chat-help');
  help.hidden=owner||!current?.auto_reply||current.archived;
  if(help.hidden)return;
  const options=find('.quick-list');
  options.hidden=direct;
  find('.direct-note').hidden=!direct;
  input.placeholder=direct?'Write to the landlord':'Ask a question';
  for(const button of help.querySelectorAll('[data-mode]')){
   button.setAttribute('aria-pressed',String((button.dataset.mode==='direct')===direct));
   button.onclick=()=>{
    direct=button.dataset.mode==='direct';
    sessionStorage.setItem(modeKey,direct?'yes':'no');
    updateHelp();
    if(direct)input.focus();
   };
  }
  const signature=JSON.stringify(current.questions||[]);
  if(signature===lastOptions)return;
  lastOptions=signature;
  options.replaceChildren();
  const questions=new Map([
   ['Is there an available room?','Room availability'],
   ['How much is the monthly rent?','Monthly rent'],
   ['Where is the boarding house located?','Location'],
   ['What amenities are available?','Amenities']
  ]);
  for(const question of current.questions||[])if(!questions.has(question))questions.set(question,question);
  for(const [question,label] of questions){
   const button=document.createElement('button');
   button.type='button';
   button.className='secondary';
   button.textContent=label;
   button.title=question;
   button.onclick=()=>send(question,true);
   options.append(button);
  }
 }
 async function refresh(){
  clearTimeout(timer);
  if(!root.isConnected)return;
  if(loading){again=true;return;}
  loading=true;
  try{
   if(document.hidden)return;
   rows=await api('/threads'+(id&&!owner?'?open='+encodeURIComponent(id):''));
   if(!root.isConnected)return;
   const snapshot=JSON.stringify(rows);
   if(snapshot!==previous){show();previous=snapshot;}
   find('.connection').textContent='';
   if(!id)return;
   const c=rows.find(r=>Number(r.id)===Number(id));
   if(!c){current=null;history.textContent='Conversation unavailable.';form.querySelector('button').disabled=true;return;}
   const changed=JSON.stringify(current)!==JSON.stringify(c);
   current=c;
   if(changed){
    details(c);
    updateHelp();
    if(!last)history.innerHTML='<p>Send a message to start your conversation.</p>';
   }
   if(c.latest&&Number(last)!==Number(c.latest)){
    const batch=await api('/threads/'+c.id+(last?'?after='+last:''));
    if(!root.isConnected)return;
    if(!batch.length)return;
    const bottom=!last||scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<70;
    if(!last){history.innerHTML='';first=batch[0].id;older.hidden=batch.length<50;}
    history.insertAdjacentHTML('beforeend',batch.map(bubble).join(''));
    last=batch.at(-1).id;
    if(bottom)scroll.scrollTop=scroll.scrollHeight;
    if(Number(last)<Number(c.latest))again=true;
   }
   if(!input.disabled)form.querySelector('button').disabled=false;
   if(c.unread&&last&&!document.hidden&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<70){
    await api('/threads/'+c.id+'/read','POST',{through:last});
   }
  }catch(e){find('.connection').textContent=feedback(e)+' · Retrying…';}
  finally{loading=false;if(root.isConnected)timer=setTimeout(refresh,again?0:2000);again=false;}
 }
 if(id){
  older.onclick=async()=>{
   older.disabled=true;
   try{
    const batch=await api('/threads/'+current.id+'?before='+first);
    const height=scroll.scrollHeight;
    history.insertAdjacentHTML('afterbegin',batch.map(bubble).join(''));
    first=batch[0]?.id||first;
    older.hidden=batch.length<50;
    scroll.scrollTop+=scroll.scrollHeight-height;
   }catch(e){error.textContent=feedback(e);}
   finally{older.disabled=false;}
  };
  form.onsubmit=e=>{e.preventDefault();send(input.value,false);};
 }
 async function send(message,quick){
   if(!current||input.disabled)return;
   if(!message.trim()){error.textContent='Enter a message.';return;}
   if(request?.message!==message||request.direct!==direct||request.quick!==quick)
    request={message,quick,direct,request_key:crypto.randomUUID()};
   const buttons=root.querySelectorAll('.chat-help button');
   buttons.forEach(b=>b.disabled=true);
   input.disabled=form.querySelector('button').disabled=true;
   error.textContent='';
   try{
    await api('/threads/'+current.id,'POST',request);
    if(!quick)input.value='';
    request=null;scroll.scrollTop=scroll.scrollHeight;refresh();
   }catch(e){error.textContent=feedback(e)+(quick?' Tap the question to retry.':' Your draft is saved here.');}
   finally{
    buttons.forEach(b=>b.disabled=false);
    input.disabled=form.querySelector('button').disabled=false;
    if(!quick)input.focus();
   }
 }
 refresh();
}

function rentDialog(dialog,c,api,go,esc){
 dialog.innerHTML=`<div class="inbox-head"><h2>Assign rent</h2><button aria-label="Close">×</button></div>
 <p>${esc(c.participant)} · ${esc(c.name)}</p><p>Assign only after the rental arrangement is agreed.</p>
 <form><label>Due date<input type="date" name="due" required></label>
 <label>Rent amount (PHP)<input type="number" min="0.01" step="0.01" name="amount" required></label>
 <label>Monthly schedule end (optional)<input type="date" name="end_due"></label>
 <button>Assign rent</button></form><p role="alert"></p>`;
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  const button=e.target.querySelector('button');
  button.disabled=true;
  try{await api(data.end_due?'/rent-plans':'/rents','POST',{...data,inquiry_id:c.inquiry_id});dialog.close();go('rents');}
  catch(e){dialog.querySelector('[role=alert]').textContent=feedback(e);}
  finally{button.disabled=false;}
 };
 dialog.showModal();
}

export async function renderFaq({main,id,api,esc,render}){
 main.innerHTML='<section class="faq"></section>';
 const root=main.firstElementChild;
 const path='/faqs/'+Number(id);
 const listing=await api(path);
 function editor(row={}){
  return `<form class="card" data-id="${row.id||''}">
   <label>Question<input required maxlength="250" name="question" value="${esc(row.question)}"></label>
   <label>Automated answer<textarea name="answer" maxlength="2000" required>${esc(row.answer)}</textarea></label>
   <label><input type="checkbox" name="active" ${row.active===false?'':'checked'}> Active</label>
   <div><button>${row.id?'Save changes':'Add question'}</button>
   ${row.id?'<button type="button" class="secondary">Delete</button>':''}</div><span role="alert"></span></form>`;
 }
 root.innerHTML=`<a href="#mine">← My listings</a><h1>${esc(listing.name)} · FAQs</h1>
 <label><input type="checkbox" id="enabled" ${listing.auto_reply?'checked':''}> Enable automated replies</label>
 <p>Balay uses the listing for rent, availability, location and amenities. Add exact questions for deposits, utilities, house rules or move-in details. Custom answers take priority.</p>
 <div role="alert"></div>${listing.rows.map(editor).join('')}${editor()}`;
 const toggle=root.querySelector('#enabled');
 toggle.onchange=async()=>{
  toggle.disabled=true;
  try{await api(path,'PUT',{enabled:toggle.checked});}
  catch(e){toggle.checked=!toggle.checked;root.querySelector('[role=alert]').textContent=feedback(e);}
  finally{toggle.disabled=false;}
 };
 for(const form of root.querySelectorAll('form')){
  const save=async remove=>{
   const data=Object.fromEntries(new FormData(form));
   try{
    if(remove)await api(path+'/'+form.dataset.id,'DELETE');
    else await api(path,'PUT',{...data,active:!!data.active,id:form.dataset.id});
    if(root.isConnected)render();
   }catch(e){form.querySelector('span').textContent=feedback(e);}
  };
  form.onsubmit=e=>{e.preventDefault();save(false);};
  const del=form.querySelector('.secondary');
  if(del)del.onclick=()=>{if(confirm('Delete this question?'))save(true);};
 }
}
