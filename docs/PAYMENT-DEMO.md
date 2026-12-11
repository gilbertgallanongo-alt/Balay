# Local HTTP payment demonstration

Run `npm run demo:payment` from the project root and open http://127.0.0.1:3100. Click Pay Rent (demo), then choose a fictional outcome. Restart the demo to reset its in-memory records. The student Rent Tracker now links to a separate browser-only practice page at `/payment-practice.html`, not this loopback server. Its database-writing payment button is unavailable. The legacy API remains for isolated test databases only; leave BALAY_PAYMENT_SANDBOX disabled on shared databases.

Import `postman/Balay-Local-Payment-Demo.postman_collection.json` and run requests in order after restarting the demo. No credentials are needed. The server binds to loopback when started by the script. Do not deploy this demo or expose it publicly.

Flow: fictional checkout → local HMAC-signed event → raw HTTP webhook handler → validation → serialized mocked settlement → fictional rent state. The local signature is not Stripe's signature format. The demo has no authentication because it is an isolated fictional exercise. It does not connect to Stripe or PostgreSQL. Actual provider access, authenticated checkout persistence, PostgreSQL concurrency and end-to-end verification remain pending instructor/authorized account review. No real money or external API requirement is satisfied by this demo.

Four HTTP tests passed in the container; see `payment-demo-test-results.txt`. The full suite needs the installed Stripe dependency and must be rerun locally. Postman collection and browser UI were not manually verified here.

Manual verification: see [payment verification record](PAYMENT-FINAL-VERIFICATION.md). The VS Code collection importer failed; manual requests were used instead.
