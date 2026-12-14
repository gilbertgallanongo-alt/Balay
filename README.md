# Balay — Boarding House Finder and Rent Tracker
CS-10 · ELEC 3 · Node.js. Local URL: http://localhost:3000. Live URL: https://balay-20g1.onrender.com.

See the [messages, FAQ and application guide](docs/COMMUNICATION.md) for user instructions, SMTP setup and testing.

## Problem, objectives and users
Students need a single place to compare rent, amenities and availability; landlords need to manage their own listings, inquiries and rent. Guests browse; students inquire and track bills; landlords manage owned records.

## Features
Public catalog, filters, galleries, maps and directions; registration and sign-in; owner-scoped listings and inquiries; rent and monthly schedules; Stripe Sandbox checkout and printable test receipts for designated bills. See [evidence guide](docs/EVIDENCE.md) for historical local desktop/mobile captures.

### System screenshots

[Earlier simulator checkout](docs/screenshots/payment-checkout-desktop.png). [Architecture](docs/screenshots/architecture-desktop.png). [Comparison](docs/screenshots/comparison-mobile.png). Other captures below are historical local evidence.

**Boarding house details** — property information and gallery access.

![Property details](docs/screenshots/property-details-desktop.png)

**Student dashboard** — rental overview and recent activity.

![Student dashboard](docs/screenshots/student-dashboard-desktop.png)

**Landlord dashboard** — listing and rent management overview.

![Landlord dashboard](docs/screenshots/landlord-dashboard-desktop.png)

**Mobile interfaces**

| Student inquiries | Manage listings |
|---|---|
| ![Student inquiries](docs/screenshots/student-inquiries-mobile.png) | ![Manage listings](docs/screenshots/manage-listings-mobile.png) |

[Full screenshot index](docs/SCREENSHOTS.md) — desktop and mobile captures of the local system.

## Tech stack
Node.js 22+, Express 5, PostgreSQL, pg, bcryptjs, Helmet, express-rate-limit, HTML/CSS/JS, Leaflet, node:test. Render-ready.

## Architecture
[Architecture](docs/architecture.html) or /architecture locally. Guest/student/landlord → browser → Express routes → PostgreSQL; backend → Nominatim and OSRM routing services. Express creates and retrieves Stripe Sandbox Checkout Sessions.

## Course topics map
| Topic | Implementation |
|---|---|
| Fundamentals, functions, arrays | src/validation.js: num, money; public/app.js: cards |
| Callbacks | src/server.js: app.listen callback; public/app.js: bind |
| Sync vs async | src/validation.js: money; src/db.js: q |
| Promises, async/await | src/maps.js: request; public/app.js: api; scripts/demo-counts.js |
| Errors | src/server.js error middleware; src/payments.js simulator transaction; src/stripe-webhook.js signed event handler |
| ES modules | src/server.js imports; src/auth.js exports; CommonJS uses require/module.exports instead |
| npm | package.json scripts and dependencies |
| Built-ins | src/auth.js crypto; src/server.js path/url; src/seed.js fs |
| HTTP/REST | src/listings.js CRUD; src/server.js |
| Middleware | express.json, Helmet, identity, role, error handler |
| Git | GitHub workflow and contribution history |

## RESTful API
Base /api. Bearer token for authenticated routes. Error shape `{ "error": "message" }`. Full request examples and assertions in [Postman collection](postman/Balay.postman_collection.json).

| Method | Path | Purpose | Body | Success | Role |
|---|---|---|---|---|---|
| GET | /health | DB health | — | 200 {ok:true} | Any |
| POST | /auth/register | Register | name,email,password,role | 201 message | Any |
| POST | /auth/login | Sign in | email,password | 200 token | Any |
| GET | /auth/me | Identity | — | 200 user/null | Any |
| POST | /auth/logout | Sign out | — | 200 message | Signed in |
| GET | /listings | Catalog/filter | query search,amenity,max | 200 array | Any |
| GET | /listings/mine | Own listings | — | 200 array | Landlord |
| GET | /listings/:id | Details | — | 200 object | Any (guest access covered by automated tests) |
| POST | /listings | Create | name,address,price,amenities,description,available, optional location, required cover_photo (mime,label,base64 data) | 201 id | Landlord |
| PUT | /listings/:id | Edit | listing fields, optional location (no new cover required) | 200 id | Owner |
| DELETE | /listings/:id | Archive | — | 204 | Owner |
| GET | /listings/geocode | Geocode | query address | 200 lat,lon | Landlord |
| GET | /listings/:id/distance | Campus distance | query profile (driving/walking/cycling) | 200 km,durationSeconds,profile | Any |
| GET | /listings/:id/photos | Photo list | — | 200 array | Any |
| GET | /listings/:id/photos/:photo | Image | — | 200 binary | Any |
| POST | /listings/:id/photos | Upload | binary JPEG/PNG/WebP | 201 id | Owner |
| PUT | /listings/:id/photos/:photo/cover | Cover | — | 200 ok | Owner |
| PUT | /listings/:id/photos/:photo/label | Rename | label | 200 ok | Owner |
| DELETE | /listings/:id/photos/:photo | Delete | — | 204 | Owner |
| GET | /threads, /threads-unread | Inbox and unread total | - | 200 | Signed in |
| POST | /threads | Open or reuse conversation | listing_id | 200 id | Student |
| GET | /threads/:id | Up to 50 messages | before or after ID | 200 array | Participant |
| POST | /threads/:id | Send | message, request_key | 201 inquiry id | Participant |
| POST | /threads/:id/read | Mark received history read | through | 204 | Participant |
| POST | /threads/:id/application | Apply or accept according to role | - | 204 | Participant |
| POST | /threads/:id/retry | Retry failed email | - | 204 | Owner |
| GET, PUT | /faqs/:listing | Read or configure | enabled or question, answer, active, optional id | 200 / 204 | Owner |
| DELETE | /faqs/:listing/:id | Remove answer | - | 204 | Owner |
| GET | /inquiries | Own inquiries | — | 200 array | Signed in |
| POST | /inquiries | Send | listing_id,message | 201 id | Student |
| PUT | /inquiries/:id | Reply | reply | 200 message | Owner |
| GET | /rents | Own bills | — | 200 array | Signed in |
| POST | /rents | Assign | inquiry_id,due,amount | 201 id | Landlord |
| GET | /rent-plans | Own schedules | — | 200 array | Signed in |
| POST | /rent-plans | Schedule | inquiry_id,due,end_due,amount | 201 id | Landlord |
| DELETE | /rent-plans/:id | Cancel | — | 204 | Owner |
| GET | /payments | Own payment history | — | 200 array | Signed in |
| POST | /payments/checkout/:id | Checkout details or a verified test receipt | — | 200 rent details | Student |
| POST | /payments/stripe/:id | Start, resume or verify Stripe test checkout | start (boolean) | 200 checkout status | Student |
| POST | /payments/stripe/webhook | Verify signed sandbox events when configured | raw Stripe event | 200 acknowledged | Stripe signature |
| POST | /payments/simulate/:id | Record a simulated outcome on an isolated test DB | outcome | 200 simulated result | Student |

## External APIs
[Nominatim](https://nominatim.org/) geocoding and [OSRM](https://project-osrm.org/) routing (driving, walking, cycling) are keyless. `src/maps.js` uses a five-second timeout, one-hour cache, geocoding throttling and provider error handling. Leaflet and Google Maps links are browser integrations. Earlier local geocoding and driving tests were reported successful; coordinates are illustrative. Direct release probes returned HTTP 200 for Nominatim and all three OSRM modes. The OpenStreetMap tile connectivity probe failed from the verification environment.

Stripe Sandbox runs through the student Rent Tracker. See [deployment](docs/DEPLOYMENT.md) for hosted demo limits. The separate npm run demo:payment exercise remains offline.

## Installation and run
Use Node.js 22+ and a separate local PostgreSQL test database. Copy `.env.example` to `.env` only if it does not exist, configure the local connection privately, then run `npm ci`, `npm run db:migrate`, `npm run seed`, `npm run demo:counts`, `npm test`, and `npm start` or `npm run dev`. Never seed or run mutating tests against the shared Render database. Do not publish credentials.

## Environment variables
| Variable | Purpose |
|---|---|
| PORT | HTTP port (default 3000) |
| DATABASE_URL | PostgreSQL connection string |
| PGSSLMODE | Managed PostgreSQL TLS setting (`require`) |
| CAMPUS_LAT, CAMPUS_LON | Campus coordinates for routing |
| GEOCODER_AGENT | Contact-bearing user agent |
| OSRM_DRIVING_URL, OSRM_WALKING_URL, OSRM_CYCLING_URL | Optional routing service overrides |
| TRUST_PROXY | Set to 1 behind trusted proxy |
| BALAY_PAYMENT_SANDBOX, BALAY_ISOLATED_TEST_DATABASE | Set both to 1 only on a confirmed fictional-data database |
| BALAY_TEST_RENT_IDS | Comma-separated eligible rent IDs |
| NODE_ENV | Runtime environment |
| PUBLIC_URL, ALLOW_DEMO_SEED | Retained configuration; not active payment credentials |

## Database and sample data
[schema.sql](schema.sql). users → listings (landlord); users + listings → inquiries, rents, rent_plans; rents → payments; listings → listing_photos; users → sessions. Seeder targets 20 landlords, 24 students, 20 listings, 24 inquiries, 96 rent records, 24 cancelled historical plans, 24 simulated historical payments and 100 sample photos (reused illustrative assets for 14 additional demo properties) and 24 payment attempts after migration backfill on a clean database. The final local verification reproduced those counts. Sessions start at zero. Existing rows may change totals; run demo:counts. All sample names and properties fictional; no real rental offers. Demo password for every account: `password1234`. Simulated payment rows are not proof of external transactions.

### Demo landlord accounts

| Email | Boarding house |
|---|---|
| landlord1@example.com | Amber Student House |
| landlord2@example.com | Blue Haven Boarding House |
| landlord3@example.com | Sunrise Residence |
| landlord4@example.com | Quiet Corner Rooms |
| landlord5@example.com | Golden Nest |
| landlord6@example.com | Home Base Dormitory |
| landlord7@example.com | Acacia Rooms |
| landlord8@example.com | Bamboo Residence |
| landlord9@example.com | Cedar Student Lodge |
| landlord10@example.com | Dahlia Rooms |
| landlord11@example.com | Elm Boarding House |
| landlord12@example.com | Fern Residence |
| landlord13@example.com | Garden View Rooms |
| landlord14@example.com | Hibiscus Lodge |
| landlord15@example.com | Ilang-Ilang House |
| landlord16@example.com | Jasmine Residence |
| landlord17@example.com | Kamuning Rooms |
| landlord18@example.com | Lotus Student House |
| landlord19@example.com | Maple Lodge |
| landlord20@example.com | Narra Residence |

### Demo student accounts

| Email | Name | Assigned boarding house |
|---|---|---|
| student1@example.com | Andrea Mendoza | Amber Student House |
| student2@example.com | Miguel Ramos | Blue Haven Boarding House |
| student3@example.com | Sofia Villanueva | Sunrise Residence |
| student@example.com | Daniel Reyes | Quiet Corner Rooms |
| student4@example.com | Camille Flores | Amber Student House |
| student5@example.com | Joshua Lim | Blue Haven Boarding House |
| student6@example.com | Patricia Cruz | Sunrise Residence |
| student7@example.com | Nathan Garcia | Quiet Corner Rooms |
| student8@example.com | Isabel Torres | Golden Nest |
| student9@example.com | Paolo Bautista | Home Base Dormitory |
| student10@example.com | Lea Aquino | Acacia Rooms |
| student11@example.com | Marco Castillo | Bamboo Residence |
| student12@example.com | Julia Navarro | Cedar Student Lodge |
| student13@example.com | Luis Diaz | Dahlia Rooms |
| student14@example.com | Bea Perez | Elm Boarding House |
| student15@example.com | Carlo Tan | Fern Residence |
| student16@example.com | Mia Rivera | Garden View Rooms |
| student17@example.com | Noel Lopez | Hibiscus Lodge |
| student18@example.com | Ella Dela Cruz | Ilang-Ilang House |
| student19@example.com | Ivan Mendoza | Jasmine Residence |
| student20@example.com | Alyssa Santos | Kamuning Rooms |
| student21@example.com | Gabriel Cruz | Lotus Student House |
| student22@example.com | Rina Flores | Maple Lodge |
| student23@example.com | Leo Garcia | Narra Residence |

### Entity Relationship Diagram (ERD)

See the [PostgreSQL ERD and schema notes](docs/DATABASE.md), with nine tables and eleven foreign keys. The [Graphviz source](docs/erd.dot) is editable.

## Testing

Run `npm run check`, `npm test` and `node scripts/compare.js`. With a local PostgreSQL test database available, run `npx playwright install chromium` and `node --env-file=.env.test scripts/verify-local.mjs`. See the [final verification and compliance checklist](docs/RELEASE-REVIEW.md) and [Postman instructions](postman/START_HERE.md).

## Deployment

See the [local and Render deployment guide](docs/DEPLOYMENT.md). The existing service remains at https://balay-20g1.onrender.com.

## AI Slop vs engineered
[Compare page](docs/compare.html) or /compare. `node scripts/compare.js` compares illustrative weak rent validation and engineered validation. The reported local comparison run passed 2/5 baseline cases (40%) and 5/5 engineered cases (100%). See [comparison results](docs/comparison-test-results.txt). This is a reconstructed example, not historical evidence. Reconstructed desktop/mobile previews were captured locally; historical initial screenshots and group review remain unverified. Recapture after layout changes.

## AI usage disclosure
ChatGPT assisted with source review, UI revisions, sample data, testing assets, screenshot capture scripts and documentation. Team must review, test and explain the code independently.

## Contributors
Three workstreams reported by the team: `iskidoe-gif` — property management; `mark2367` — user management; `gilbertgallanongo-alt` — rent management/payment. PR #4 payment merge was reported and terminal output confirmed commit `6143d75`. Confirm full names, individual commits and peer reviews against GitHub before submission.

## Local payment simulator

On an isolated fictional-data deployment, students can open a checkout for eligible rents from Rent Tracker. Simulation requires both safety flags and an explicit allowlist. A successful attempt marks the rent Paid and stores its reference in the same PostgreSQL transaction. Failed and cancelled attempts leave rent unpaid and remain visible in attempt history. A repeated successful settlement returns the prior reference. This workflow makes no actual charges. See the [payment and migration guide](docs/PAYMENT-ATTEMPTS.md).

### Xendit test checkout

Use an isolated PostgreSQL test database with schema.sql applied. In your ignored .env.test set BALAY_PAYMENT_SANDBOX=1, BALAY_ISOLATED_TEST_DATABASE=1 and BALAY_TEST_RENT_IDS to a comma-separated list of fictional rent IDs. Add XENDIT_TEST_KEY with a development secret from Xendit Test Mode with permission to create and read Payment Sessions. Never commit the secret. Leave it empty for the offline simulator.

Start with node --env-file=.env.test src/server.js in a shell without DATABASE_URL overrides. Sign in as the student who owns an unpaid test rent. Choose Rent Tracker > Pay Rent > Continue with Xendit (test) > Open Xendit test checkout. Use only test data. Return to Balay and click Check payment status. Reopen Pay Rent to resume an active session if necessary.

POST /api/payments/xendit/:id creates or checks the hosted session. Verification is manual, with no webhook required. Only a matching completed PAY session records a SIMULATED payment and updates the test rent. Run node --test test/xendit.test.js for offline provider mocks.

### Stripe Sandbox for Balay

Use the isolated test database and allowed fictional rent IDs described above. Add STRIPE_TEST_SECRET_KEY from the Stripe sandbox to the ignored .env.test file. Only sk_test_ keys are accepted. Stripe takes priority over Xendit and disables local simulation while configured. Set PUBLIC_URL to the exact origin used by the browser (default http://localhost:3000) so the same tab retains its student login.

Run node --env-file=.env.test src/server.js. Open Rent Tracker as the student, select Pay Rent and choose Pay with Stripe (test). Use only Stripe test data from https://docs.stripe.com/testing. A declined card stays unpaid and can be retried in Checkout. Returning to Balay checks the stored Checkout Session with Stripe. Reload the rent checkout to check again if the browser was closed. Verified payments have a printable test receipt in Payment history.

For automatic updates even if the tab closes, configure a sandbox webhook for checkout.session.completed at /api/payments/stripe/webhook and put its signing secret in STRIPE_TEST_WEBHOOK_SECRET. For localhost, use stripe listen --events checkout.session.completed --forward-to localhost:3000/api/payments/stripe/webhook with the sandbox CLI and restart Balay with the listener signing secret. Without a webhook, verification runs on return or reopening the checkout. Never commit any key or signing secret.
