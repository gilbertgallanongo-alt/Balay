# Simulated payments and attempt history

The simulator records fictional outcomes and makes no actual charges. A separate exercise is available through `npm run demo:payment` on the loopback server at port 3100.

## Migration

Use the correct private environment for each isolated test database. Verify the actual database host, name and data ownership before migration. Reference commands and Render settings are in [the deployment guide](DEPLOYMENT.md). The migration creates the attempts table and imports surviving historical simulated snapshots once by unique reference. Earlier overwritten attempts cannot be reconstructed. Unknown historical dates remain unavailable.

## Main application workflow

1. On a fictional-data test database, set `BALAY_PAYMENT_SANDBOX=1` and `BALAY_ISOLATED_TEST_DATABASE=1`. Put the eligible unpaid test rent IDs in `BALAY_TEST_RENT_IDS`.
2. Sign in as the student who owns an eligible rent and open Pay Rent. Checkout reads the amount and property from PostgreSQL.
3. A failed attempt displays Failed and offers Retry Payment. A cancelled attempt displays Cancelled. Both retain the unpaid rent status.
4. Success updates the rent to Paid and saves the attempt in the same transaction. Replaying the successful outcome returns the existing reference. Each newly accepted attempt gets a unique reference.
5. Refresh or sign back in as the student and check payment history. The responsible landlord sees the same attempts in Rent management.

| Endpoint | Access and response |
| --- | --- |
| GET /api/payments/availability | Student. Returns enabled and caller's eligible unpaid rent IDs |
| GET /api/payments | Student or landlord. Returns latest snapshots in role scope |
| GET /api/payments/attempts | Student or landlord. Returns role-scoped history in descending ID order |
| POST /api/payments/checkout/:id | Student. Loads amount, PHP currency, property and due date |
| POST /api/payments/simulate/:id | Student. Accepts success, failed or cancelled; returns simulated status and reference |

The checkout and simulation endpoints return 401 for guests, 403 for ineligible calls, 404 for another student's allowlisted rent, 409 for conflicts and 503 when disabled. Invalid outcomes return 400. Hosted payment testing is pending.
