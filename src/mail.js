
import nodemailer from 'nodemailer';
import {q} from './db.js';

const address = /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

const escape = s => s
 .replaceAll('&', '&amp;')
 .replaceAll('<', '&lt;')
 .replaceAll('>', '&gt;')
 .replaceAll('"', '&quot;');

// Acceptance email template
export function acceptance({student, email, landlord, name, date, id}, env) {
 const day = new Date(date).toLocaleDateString('en-PH', {
  dateStyle: 'long',
  timeZone: 'Asia/Manila'
 });

 const paragraphs = [
  'Hello ' + student + ',',
  landlord + ' accepted your application for ' + name + ' on ' + day + '.',
  'Open your conversation to confirm rental terms, required documents and move-in arrangements with your landlord.'
 ];

 const link = env.PUBLIC_URL
  ? new URL('/#inquiries/' + id, env.PUBLIC_URL).href
  : '';

 return {
  from: {
   name: 'BALAY',
   address: env.SMTP_FROM
  },
  to: {
   address: email
  },
  subject: 'Your Boarding House Application Has Been Accepted – BALAY',
  text: [...paragraphs, link, 'BALAY'].join('\n\n'),
  html: `<div style="max-width:560px;margin:auto;font:16px/1.6 Arial;color:#193d39;padding:24px">
   <strong style="letter-spacing:3px">BALAY</strong>
   <h1 style="font-size:24px">Application accepted</h1>
   ${paragraphs.map(p => '<p>' + escape(p) + '</p>').join('')}
   ${link ? '<a style="background:#13584c;color:white;padding:12px 18px;display:inline-block" href="' + escape(link) + '">View application</a>' : ''}
  </div>`
 };
}

// SMTP email transport
function smtp(env) {
 const port = Number(env.SMTP_PORT || 587);

 return nodemailer.createTransport({
  host: env.SMTP_HOST,
  port,
  secure: port === 465,
  requireTLS: true,
  auth: {
   user: env.SMTP_USER,
   pass: env.SMTP_PASS
  },
  connectionTimeout: 15000,
  socketTimeout: 30000,
  disableFileAccess: true,
  disableUrlAccess: true
 });
}

// Resend HTTPS email transport
export function resend(env, payload, request = fetch) {
 return {
  async sendMail({from, to, subject, text, html}) {
   const response = await request('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
     Authorization: 'Bearer ' + env.RESEND_API_KEY,
     'Content-Type': 'application/json',
     'Idempotency-Key':
      'balay-acceptance/' + payload.id + '/' +
      new Date(payload.date).getTime()
    },
    body: JSON.stringify({
     from: 'BALAY <' + from.address + '>',
     to: [to.address],
     subject,
     text,
     html
    })
   });

   if (!response.ok) {
    const retry =
     response.status >= 500 ||
     [408, 429].includes(response.status);

    throw Object.assign(
     Error('Email provider rejected request'),
     {permanent: !retry}
    );
   }

   if (!(await response.json()).id) {
    throw Error('Missing provider acknowledgment');
   }

   return {accepted: [to.address]};
  }
 };
}

// Brevo HTTPS email transport
export function brevo(env, payload, request = fetch) {
 return {
  async sendMail({from, to, subject, text, html}) {
   let response;

   try {
    response = await request(
     'https://api.brevo.com/v3/smtp/email',
     {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
       'api-key': env.BREVO_API_KEY,
       'Content-Type': 'application/json',
       'Accept': 'application/json'
      },
      body: JSON.stringify({
       sender: {
        name: from.name,
        email: from.address
       },
       to: [
        {email: to.address}
       ],
       subject,
       textContent: text,
       htmlContent: html
      })
     }
    );
   } catch {
    throw Object.assign(
     Error('Brevo request outcome is uncertain'),
     {deliveryUncertain: true}
    );
   }

   if (!response.ok) {
    const uncertain =
     response.status >= 500 ||
     response.status === 408;

    throw Object.assign(
     Error('Brevo rejected request'),
     {
      permanent: response.status !== 429 && !uncertain,
      deliveryUncertain: uncertain
     }
    );
   }

   let result;

   try {
    result = await response.json();
   } catch {
    throw Object.assign(
     Error('Invalid Brevo acknowledgment'),
     {deliveryUncertain: true}
    );
   }

   if (!result?.messageId) {
    throw Object.assign(
     Error('Missing Brevo acknowledgment'),
     {deliveryUncertain: true}
    );
   }

   return {accepted: [to.address]};
  }
 };
}

// Process queued acceptance email notifications
export async function processMail(env = process.env, transport) {

 // Prevent automatic duplicate delivery after an interrupted send.
 await q(`
  UPDATE acceptance_mail
  SET status='uncertain'
  WHERE status='sending'
  AND next_try < now()-interval '10 minutes'
 `);

 const [job] = await q(`
  UPDATE acceptance_mail
  SET status='sending',
      attempts=attempts+1,
      next_try=now()
  WHERE conversation_id=(
   SELECT conversation_id
   FROM acceptance_mail
   WHERE status='queued'
   AND next_try<=now()
   ORDER BY next_try
   LIMIT 1
   FOR UPDATE SKIP LOCKED
  )
  RETURNING *
 `);

 if (!job) return;

 const {
  payload,
  conversation_id: id,
  attempts
 } = job;

 // Provider priority: Brevo, Resend, then SMTP.
 if (!transport && env.BREVO_API_KEY) {
  transport = brevo(env, payload);
 }

 if (!transport && env.RESEND_API_KEY) {
  transport = resend(env, payload);
 }

 let status = 'sent';

 if (
  !address.test(payload.email) ||
  /@example\.(com|org|net)$/i.test(payload.email)
 ) {
  status = 'failed';
 } else if (
  !address.test(env.SMTP_FROM) ||
  (
   !transport &&
   !(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)
  )
 ) {
  status = 'failed';
 } else {
  try {
   const result = await (transport ?? smtp(env))
    .sendMail(acceptance(payload, env));

   if (!result.accepted?.length) {
    status = 'failed';
   }
  } catch (e) {
   const ambiguous =
    e.deliveryUncertain ||
    (!e.responseCode && e.command === 'DATA');

   status = ambiguous
    ? 'uncertain'
    : attempts >= 5 || e.permanent || e.responseCode >= 500
     ? 'failed'
     : 'queued';
  }
 }

 if (status !== 'sent') {
  console.warn('Acceptance notification', id, status);
 }

 await q(`
  UPDATE acceptance_mail
  SET status=$2,
      next_try=now()+interval '1 minute'*power(2,attempts-1),
      sent_at=CASE
       WHEN $2='sent' THEN now()
      END
  WHERE conversation_id=$1
  AND status='sending'
 `, [id, status]);
}
