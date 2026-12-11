const get = id => document.getElementById(id);
const checkout = get('checkout'), choices = get('choices');
let paid = false, pending = false;
checkout.addEventListener('click', () => {
  if (paid || pending) return;
  pending = true; checkout.disabled = true; choices.hidden = false;
  get('message').textContent = 'Fictional checkout ready.';
});
for (const button of document.querySelectorAll('[data-outcome]')) button.addEventListener('click', () => {
  if (!pending || paid) return;
  pending = false; choices.hidden = true;
  const outcome = button.dataset.outcome;
  paid = outcome === 'success'; checkout.disabled = paid;
  get('state').textContent = paid ? 'Paid (fictional)' : 'Unpaid (fictional)';
  get('message').textContent = 'Demo outcome: ' + outcome;
  get('reference').textContent = paid ? 'Fictional reference: DEMO-' + Date.now() : '';
});
get('reset').addEventListener('click', () => {
  paid = pending = false; checkout.disabled = false; choices.hidden = true;
  get('state').textContent = 'Unpaid (fictional)';
  get('message').textContent = get('reference').textContent = '';
});
