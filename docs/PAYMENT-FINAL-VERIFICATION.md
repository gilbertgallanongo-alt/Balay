# Payment verification and release checklist

Scope: fictional local practice, not Stripe or real rent settlement. No external provider credentials or database changes are required for this practice.

## Evidence from the team's local run (December 11, 2026)

The supplied terminal output before this patch recorded 98 tests, 98 passed, zero failed. The user reported completing the manual Postman sequence after collection import repeatedly failed. The following records distinguish observed response bodies from reported completion; HTTP status codes were not supplied for every request.

| Request | Evidence |
|---|---|
| Initial state | Supplied JSON: unpaid, PENDING, simulated true |
| Checkout | Supplied JSON: cs_test_local_demo, PHP 250000 centavos |
| Failed outcome | Supplied JSON: FAILED |
| Cancelled outcome | Reported done; exact response not supplied |
| Unsigned webhook | Reported done; expected HTTP 400 not independently observed |
| Successful outcome | Supplied JSON: VERIFIED_TEST_PAYMENT; final state paid |
| Duplicate outcome | First supplied response VERIFIED_TEST_PAYMENT; retry reported done, ALREADY_PAID not supplied |
| Final state | Supplied JSON: PAID, pi_test_local_demo, paid_at 2026-12-11T10:30:18.285Z, simulated true |

Browser outcomes were reported tested. Save genuine screenshots from your local run; no new screenshots are supplied by this patch.

## This patch

The student Rent Tracker offers a local-only link to the separate practice page. Actual rent rows show payment unavailable; the practice page displays a fictional completed reference and timestamp. The existing legacy API remains unchanged for compatibility with tests. Do not enable BALAY_PAYMENT_SANDBOX on a shared or deployed database. No payment records are migrated or modified by this patch.

Focused HTTP tests rerun in the preparation environment: 4 passed, 0 failed. JavaScript syntax check of public/app.js passed. Full suite and browser integration must be rerun locally; Stripe dependency unavailable in preparation environment.

## Apply and verify

1. Extract overlay into the existing Balay root, replacing matching files. Run npm test; expected 98 tests, zero failures.
2. Run npm run demo:payment and open http://127.0.0.1:3100. Verify failed, cancelled, successful and repeated success outcomes. Restart to reset. Manual Postman requests can use the existing collection as reference; no import required.
3. On an isolated local Balay installation with a separate test database, sign in as student and open Rent Tracker. Verify the practice link opens a new tab, no actual rent is marked paid, and the fictional reference appears after success. Do not start a local application connected to the shared database for this test.
4. Commit the overlay, push the feature branch, and request peer review. Do not deploy the local demo. Before deploying the main application, verify the legacy simulator is disabled and confirm all normal features work. Actual authorized external sandbox checkout, webhook verification, isolated PostgreSQL settlement and provider evidence remain outstanding; instructor approval is needed if submitting a simulation instead.
