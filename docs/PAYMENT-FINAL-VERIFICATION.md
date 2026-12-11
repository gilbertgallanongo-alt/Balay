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

## Current release status
The uploaded source a2eb0be contains a browser-only practice page linked from Rent Tracker. It does not write to PostgreSQL. The separate loopback HTTP demo remains available for Postman. The legacy simulator must remain disabled publicly. The latest supplied local test run passed 98/98 after the UI fix; current deployed browser practice has not been verified. External Stripe checkout, authenticated persistence and signed provider webhook verification remain outstanding. Instructor approval is needed if submitting a simulation instead.
