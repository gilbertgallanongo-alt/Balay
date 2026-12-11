# Offline payment integration checkpoint

This update adds the missing SQL adapter methods and an offline integration test connecting the checkout service, webhook handler, lookup and settlement service. The test uses fictional in-memory records and a fake verifier; it does not establish real signature verification, actual PostgreSQL transactions, concurrent row locking or external provider connectivity. Existing separate SDK signature tests remain unchanged.

The public app and existing academic simulator are unchanged. No Stripe endpoint is mounted in the application, no provider keys are required, and no schema migration is included. Do not connect this prototype to a shared or live database. An authorized adult/instructor must arrange any provider sandbox access and review the remaining integration, including authenticated checkout creation, session persistence, raw-body signature verification, asynchronous outcomes, concurrency and end-to-end testing in an isolated environment. No real payments.

## Local verification
Run `npm ci` and `npm test` using Node 22+. The focused offline command is `node --test test/stripe-database.test.js test/stripe-settlement.test.js test/stripe-payments.test.js test/stripe-offline-flow.test.js`. See `stripe-offline-results.txt` for the actual focused run. The container could not install the missing Stripe dependency from its offline cache, so the complete suite was not verified here. Existing historical test logs are preserved.

The nested stale Balay directory and bundled dependencies are excluded from the clean project archive. For an existing Git checkout use the overlay archive instead; it contains only changed files. No credentials or database data are included intentionally.
