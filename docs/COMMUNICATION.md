# Messages and applications

## Student

Sign in, open a property and select **Message landlord**. Opening the property again returns to the same thread. Choose **Quick questions** to send any listed question immediately without clearing your draft. The choices stay available after each reply. Choose **Chat with landlord** to turn off automated replies for your messages in this tab until you switch back. The landlord sees the thread after your first message. **Messages** shows unread counts and lets you search by person or property. On mobile use the Messages link above the conversation to go back. Use **Earlier messages** for older history.

After sending a message, choose **Apply for a room** and confirm. Check the thread for the pending or accepted status. Confirm costs and move-in arrangements with the owner. Acceptance reserves one room. Billing is separate.

## Landlord

Go to **My listings → FAQs**. The master switch controls both built-in and custom replies. The listing supplies the posted rent, room count, address and amenities. Enter specific questions and verified answers for capacity, deposits, advance payments, utilities, electricity, water, internet, rules, visiting hours, curfew, pets, documents, move-in or public contact details. Custom questions match ignoring case and punctuation. Inactive matches suppress the configured answer. Unrecognized messages get a handoff response. For typed messages, repeated answers are suppressed for 24 hours per thread. Selecting a quick question again requests a fresh answer. Archived listings retain history without new automated answers.

Open **Messages** to reply. For a pending application, **Accept application** reserves one available room and queues an email. There is one application per student and listing. Use **Assign rent** after agreeing on terms. An optional schedule end creates a recurring plan. Neither rent assignment nor reading a message accepts a tenant.

## Operations

For balay-20g1.onrender.com the Render blueprint selects Brevo SMTP on port 2525 with STARTTLS. Verify a sender mailbox in Brevo, then set SMTP_FROM to that address, SMTP_USER to the Brevo SMTP login and SMTP_PASS to a Brevo SMTP key in Render. Leave RESEND_API_KEY unset. For services managed outside the blueprint also set SMTP_HOST=smtp-relay.brevo.com and SMTP_PORT=2525. Test from the deployed service with a controlled recipient before enabling real notifications. Brevo may rewrite a free mailbox sender address.

For Render services with blocked SMTP ports, set RESEND_API_KEY in the web service environment, SMTP_FROM to an address at your verified Resend domain and PUBLIC_URL to the deployed HTTPS origin. This selects HTTPS instead of SMTP. Leave SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS unset in this mode. Each acceptance uses a stable idempotency key across retries. Sent means the provider acknowledged the request with an email ID. Never commit the API key.

Install locked dependencies with `npm ci`, run `npm run db:migrate`, then `npm start`. Use the same database and timezone assumptions as the current deployment. Migrate before starting the new server. No reseed is needed. Historical inquiry replies have no reliable timestamps and display as time unavailable. Old messages start as read.

The Express service uses existing bearer sessions and owner checks on every request. Visible inboxes poll every two seconds and fetch new messages by ID. Navigation checks unread totals every twelve seconds. No persistent sockets, broker or public subscription endpoints are needed. Poll traffic scales with active clients. Writes are rate limited per account and server process. Retrying the same message uses the same request key. Do not log bearer tokens, message bodies or mail payloads.

Configure PUBLIC_URL as the trusted HTTPS origin and SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM as server secrets. Use a provider-verified sender. Port 465 uses implicit TLS, otherwise STARTTLS is required. Check outbound SMTP access on the selected hosting plan. Use a test inbox before enabling production. Registration does not verify landlord emails or obtain permission to share them, so the email directs replies to private messaging. No rent is quoted because no agreed rent exists at acceptance.

The server checks PostgreSQL every five seconds. Only committed jobs can be claimed. Queued jobs await processing or a retry. Sending means a worker holds the job. Sent means the SMTP relay accepted it. There is no delivery webhook. Temporary failures retry after 1, 2, 4 and 8 minutes. Invalid addresses, reserved example.com/org/net domains, missing settings, permanent rejection or exhausted attempts produce failed status. Fix the configuration or correct the verified recipient snapshot through an authorized database operator before choosing **Retry email**. For uncertain jobs (ambiguous SMTP DATA failure or a worker stalled for ten minutes), check the provider logs before any manual requeue. SMTP cannot guarantee exactly-once delivery after a lost acknowledgment.

## Verification

Use PostgreSQL on 127.0.0.1 with permission to create schemas. Set BALAY_LOCAL_TEST to its local connection URL and run `npm test` with Playwright Chromium installed. The communication test uses a random isolated schema, synthetic sessions and a loopback SMTP sink. It drops only that test schema. Without this setting the integration test skips. Run `npm run check` for JavaScript syntax. Static frontend files are served directly.
