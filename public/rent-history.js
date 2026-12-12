const calendar = new Intl.DateTimeFormat('en-PH', {
  day:'numeric', month:'short', year:'numeric', timeZone:'Asia/Manila'
});
function date(value) {
  if (!value) return '';
  const instant = new Date(value);
  return Number.isNaN(+instant) ? '' : calendar.format(instant);
}

function statusLabel(status, attempt) {
  switch (status) {
    case 'PAID':
    case 'SIMULATED': return [attempt ? 'Successful (test)' : 'Paid (test)', 'good'];
    case 'PENDING': return ['Pending', 'waiting'];
    case 'FAILED': return ['Failed', 'late'];
    case 'CANCELLED': return ['Cancelled', 'neutral'];
    case 'EXPIRED': return ['Expired', 'neutral'];
    default: return ['Unconfirmed', 'waiting'];
  }
}

export function rentHistory({payments, attempts, plans, rows, role, esc, peso}) {
  const bills = new Map(rows.map(row => [String(row.id), row]));
  const sessions = new Map(payments.map(p => [p.external_id, p.invoice_id]));
  const field = (key, value) => '<div><dt>'+key+'</dt><dd>'+esc(value)+'</dd></div>';
  function card(item, student, subtitle, status, dateLabel, dateText, details, action='') {
    return `<article class="rent-record">
      <div class="record-property"><h3>${esc(item.name)}</h3><span>${esc(student || subtitle)}</span></div>
      <div class="record-amount"><span>${esc(subtitle)}</span><strong>${peso(item.amount)}</strong></div>
      <div class="record-date"><span>${dateLabel}</span><strong>${esc(dateText)}</strong></div>
      <div class="record-status"><span class="dash-status ${status[1]}">${status[0]}</span></div>
      <details><summary>Details</summary><dl>${details}</dl>${action}</details>
    </article>`;
  }
  function payment(item, attempt=false) {
    const bill = bills.get(String(item.rent_id));
    const reference = attempt ? item.reference : item.external_id;
    const stripe = sessions.get(reference)?.startsWith('cs_test_') || reference.startsWith('stripe-test-');
    const historical = reference.startsWith('demo-history-');
    const source = stripe ? 'Stripe Sandbox' : historical ? 'Demo record' :
      reference.startsWith('xendit-test-') ? 'Xendit test' : reference.startsWith('sandbox-') ? 'Practice payment' : 'Payment record';
    const due = date(bill?.due);
    const paid = ['PAID','SIMULATED'].includes(item.status);
    const when = attempt ? date(item.created_at) : paid ? date(historical ? item.recorded_day || item.paid_at : item.paid_at) : '';
    const label = when ? (attempt ? 'Attempt date' : 'Paid on') : 'Rent due';
    const receipt = role==='student' && stripe && item.status==='PAID' && item.paid_at;
    const info = field('Rent ID','#'+item.rent_id) + field('Rent due',due || 'Not recorded') +
      field(item.status==='PENDING' ? 'Checkout reference' : 'Reference',reference) +
      (attempt && !when ? field('Attempt date','Not recorded in the original history') : '') +
      (item.status==='PENDING' ? field('Payment status','Awaiting confirmation. This bill is still unpaid.') : '');
    return card(item,item.student || bill?.student,source,statusLabel(item.status,attempt),
      label,when || due || 'Not recorded',info,receipt ?
      '<a class="button" href="/payment-practice.html?rent='+encodeURIComponent(item.rent_id)+'">View test receipt</a>' : '');
  }
  function schedule(plan) {
    return card(plan,plan.student,'Monthly rent',plan.active ? ['Active','good'] : ['Cancelled','neutral'],
      'Schedule',date(plan.start_due)+' \u2013 '+date(plan.end_due),
      field('First due date',date(plan.start_due))+field('Last scheduled date',date(plan.end_due)),
      role==='landlord' && plan.active ? '<button data-cancel="'+esc(String(plan.id))+'">Cancel future rent</button>' : '');
  }
  function section(title, items, render, empty) {
    return `<section class="rent-history"><h2>${title} <span>${items.length}</span></h2>
      ${items.length ? items.map(item=>render(item)).join('') : '<p class="muted">'+empty+'</p>'}</section>`;
  }
  return section('Payment history',payments,p=>payment(p),'No payment records yet.') +
    section('Payment attempt history',attempts,a=>payment(a,true),'No completed attempts yet.') +
    section('Monthly schedules',plans,schedule,'No monthly schedules yet.');
}
