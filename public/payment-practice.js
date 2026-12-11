const get = id => document.getElementById(id);
const checkout = get('checkout'), choices = get('choices');
let paid = false, pending = false;
checkout.addEventListener('click', () => {
  if (paid || pending) return;
  pending = true; checkout.hidden = true; choices.hidden = false;
  get('message').textContent = ''; get('outcome').focus();
});
get('confirm').addEventListener('click', () => {
  if (!pending || paid) return;
  const outcome = get('outcome').value;
  if (!['success','failed','cancelled'].includes(outcome)) return;
  pending = false; choices.hidden = true; paid = outcome === 'success';
  checkout.hidden = paid;
  get('state').textContent = paid ? 'Paid (test)' : 'Unpaid';
  get('heading').textContent = paid ? 'Payment Successful' : 'Payment checkout';
  get('message').dataset.result = outcome;
  get('message').textContent = paid ? 'Your test transaction is complete.' : outcome === 'failed' ? 'Payment declined. You may try again.' : 'Payment cancelled. No charges were made.';
  get('reference').textContent = paid ? 'Test transaction reference: BL-TEST-' + Date.now() : '';
  get('confirmation-note').hidden = !paid; get('return').hidden = !paid;
});
get('reset').addEventListener('click', () => {
  paid = pending = false; checkout.hidden = false; choices.hidden = true;
  get('heading').textContent = 'Payment checkout'; get('state').textContent = 'Unpaid';
  get('message').textContent = get('reference').textContent = '';
  get('confirmation-note').hidden = get('return').hidden = true; get('outcome').value = 'success';
});
