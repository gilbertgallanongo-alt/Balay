# Local API verification — December 10, 2026

Results below are based on the team's reported local runs, not an independently executed full collection.

| Area | Result | Evidence method |
|---|---|---|
| Health, student and landlord login | Passed | Postman, reported |
| List, create, update, archive, confirm archived | Passed | Postman, reported |
| Invalid price, student forbidden, anonymous forbidden, missing listing | Passed | Postman, reported |
| List photos | Passed | Postman, reported |
| Binary upload | Passed | HTTP 201; uploaded photo verified; earlier PowerShell test also passed |
| Set cover, restore original, delete test photo | Passed | PowerShell; final gallery IDs 1–5 only |
| Create inquiry, student and landlord lists, reply | Passed | Postman, reported |
| Student and landlord rents, create/list/deactivate schedule | Passed | Postman; deactivation 204 and 1/1 assertion shown |
| Geocode and campus distance | Passed | Postman, reported; earlier OSRM 1.2613 km driving |
| Landlord logout | Passed | HTTP 200; earlier PowerShell test also passed |
| Student logout | Not separately confirmed | Recheck |
| External payment checkout and webhook | Pending | No sandbox credentials configured |

Not a full collection pass. Other unreported requests remain unverified. Capture actual Postman results locally; redact tokens. No real payments. Historical local evidence; Render was subsequently deployed.

## Postman repair collection
December 10, 2026: 6 requests, 8 assertions, 0 failures; duration 1337 ms; average response 122 ms. Login, identity, upload, verification, deletion and logout passed. Test photo 107 was deleted (HTTP 204). See [reported terminal results](postman-repair-results.txt). The original VS Code extension issues were bypassed, not independently retested.
