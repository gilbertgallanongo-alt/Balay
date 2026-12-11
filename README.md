# Balay — Boarding House Finder and Rent Tracker
CS-10 · ELEC 3 · Node.js. Local URL: http://localhost:3000. Live URL: https://balay-20g1.onrender.com (Render deployment reported live; latest UI smoke test pending).

## Problem, objectives and users
Students need a single place to compare rent, amenities and availability; landlords need to manage their own listings, inquiries and rent. Guests browse; students inquire and track bills; landlords manage owned records.

## Features
Public catalog, filters, galleries, maps and directions; registration and sign-in; owner-scoped listings and inquiries; rent and monthly schedules; isolated fictional payment practice. See [evidence guide](docs/EVIDENCE.md) for historical local desktop/mobile captures; recapture changed screens.

### System screenshots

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
[Architecture](docs/architecture.html) or /architecture locally. Guest/student/landlord → browser → Express routes → PostgreSQL; backend → Nominatim and OSRM routing services. Stripe modules are offline only.

## Course topics map
| Topic | Implementation |
|---|---|
| Fundamentals, functions, arrays | src/validation.js: num, money; public/app.js: cards |
| Callbacks | src/server.js: app.listen callback; public/app.js: bind |
| Sync vs async | src/validation.js: money; src/db.js: q |
| Promises, async/await | src/maps.js: request; public/app.js: api; scripts/demo-counts.js |
| Errors | src/server.js error middleware; src/payments.js simulator transaction; src/stripe-webhook.js offline handler |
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
| GET | /inquiries | Own inquiries | — | 200 array | Signed in |
| POST | /inquiries | Send | listing_id,message | 201 id | Student |
| PUT | /inquiries/:id | Reply | reply | 200 message | Owner |
| GET | /rents | Own bills | — | 200 array | Signed in |
| POST | /rents | Assign | inquiry_id,due,amount | 201 id | Landlord |
| GET | /rent-plans | Own schedules | — | 200 array | Signed in |
| POST | /rent-plans | Schedule | inquiry_id,due,end_due,amount | 201 id | Landlord |
| DELETE | /rent-plans/:id | Cancel | — | 204 | Owner |
| GET | /payments | Own payment history | — | 200 array | Signed in |
| POST | /payments/checkout/:id | Legacy checkout (disabled on public deployment) | — | 200 simulated rent details | Student |
| POST | /payments/simulate/:id | Legacy database-writing simulator (isolated test DB only) | outcome | 200 simulated result | Student |

## External APIs
[Nominatim](https://nominatim.org/) geocoding and [OSRM](https://project-osrm.org/) routing (driving, walking, cycling) are keyless. `src/maps.js` uses a five-second timeout, one-hour cache, geocoding throttling and provider error handling. Leaflet and Google Maps links are browser integrations. Earlier local geocoding and driving tests were reported successful; coordinates are illustrative. Current live provider calls have not been independently rechecked.

Payment practice at `/payment-practice.html` is browser-only, fictional and never updates rental records. `npm run demo:payment` starts a separate loopback HTTP exercise on port 3100. Stripe checkout, signature validation and settlement modules are tested offline; no external Stripe checkout or webhook is mounted in the main server. External payment requirement remains outstanding. See [payment verification](docs/PAYMENT-FINAL-VERIFICATION.md).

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
| BALAY_PAYMENT_SANDBOX | Legacy database-writing simulator; disabled by default; keep disabled publicly |
| NODE_ENV | Runtime environment |
| PUBLIC_URL, ALLOW_DEMO_SEED | Retained configuration; not active payment credentials |

## Database and sample data
[schema.sql](schema.sql). users → listings (landlord); users + listings → inquiries, rents, rent_plans; rents → payments; listings → listing_photos; users → sessions. Seeder targets 20 landlords, 24 students, 20 listings, 24 inquiries, 96 rent records, 24 cancelled historical plans, 24 simulated historical payments and 100 sample photos (reused illustrative assets for 14 additional demo properties) on a clean database. Sessions are transient, not seeded. Existing rows may change totals; run demo:counts. All sample names and properties fictional; no real rental offers. Demo password for every account: `password1234`. Simulated payment rows are not proof of external transactions.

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

![PostgreSQL schema relationship diagram](docs/Balay_PostgreSQL_ERD.png)

Generated from the checked-in PostgreSQL schema (8 tables, 10 foreign keys). [Editable Graphviz source](docs/erd.dot). The older MySQL Workbench model and PNG are historical, not current PostgreSQL evidence. Hosted schema has not been independently introspected.

### Historical local database counts (December 10, 2026; before PostgreSQL migration)

| Record | Count |
|---|---:|
| Students | 24 |
| Landlords | 22 |
| Listings | 22 |
| Inquiries | 25 |
| Rents | 96 |
| Payments (SIMULATED) | 24 |
| Rent plans | 25 |
| Listing photos | 105 |

Counts include test records; they do not establish active listing totals. Refresh with `npm run demo:counts` on the intended database; hosted counts remain unverified.


## Testing
Latest supplied local terminal output after the payment UI fix: **98 passed, 0 failed, 0 skipped**. Earlier 47-test reports are historical. Run `npm test` and `npm run check` after changes. [Prior 98-test evidence](docs/stripe-test-results.txt), [API verification](docs/API-TEST-RESULTS.md), [payment verification](docs/PAYMENT-FINAL-VERIFICATION.md). The repair collection recorded 6 requests and 8 assertions, zero failures; full collection pass is not claimed. Use [Postman instructions](postman/START_HERE.md) on an isolated database. Browser payment practice and live smoke tests remain to be verified after the UI fix.

## Deployment
Render web service `balay`, branch `main`, managed PostgreSQL `balay-db`; [live application](https://balay-20g1.onrender.com). Render screenshot confirmed commit `6143d75` live on December 11, 2026; uploaded source is `a2eb0be`, whose deployment is not independently confirmed. Build/start/health configuration is in `render.yaml`. Keep the legacy simulator disabled and never commit `.env`. See [release review](docs/RELEASE-REVIEW.md).

## AI Slop vs engineered
[Compare page](docs/compare.html) or /compare. `node scripts/compare.js` compares illustrative weak rent validation and engineered validation. The reported local comparison run passed 2/5 baseline cases (40%) and 5/5 engineered cases (100%). See [comparison results](docs/comparison-test-results.txt). This is a reconstructed example, not historical evidence. Reconstructed desktop/mobile previews were captured locally; historical initial screenshots and group review remain unverified. Recapture after layout changes.

## AI usage disclosure
ChatGPT assisted with source review, UI revisions, sample data, testing assets, screenshot capture scripts and documentation. Team must review, test and explain the code independently.

## Contributors
Three workstreams reported by the team: `iskidoe-gif` — property management; `mark2367` — user management; `gilbertgallanongo-alt` — rent management/payment. PR #4 payment merge was reported and terminal output confirmed commit `6143d75`. Confirm full names, individual commits and peer reviews against GitHub before submission.

### Deployed payment practice
The Rent Tracker uses the Pay Rent label and links to `/payment-practice.html`, a browser-only fictional checkout with a visible test-environment notice. It never sends payment requests or updates rent records. The local HTTP demo remains available via `npm run demo:payment`. Actual external Stripe checkout is not connected. Keep the database-writing simulator disabled on public deployments.

### Persistent academic payment testing
Payment checkout now uses selected rent IDs and stores simulated outcomes through the existing transactional API. Both flags `BALAY_PAYMENT_SANDBOX=1` and `BALAY_ISOLATED_TEST_DATABASE=1` plus an explicit comma-separated `BALAY_TEST_RENT_IDS` allowlist are required. Use a separate deployment and database containing only fictional records; never enable these flags on a shared or real rental database. The flags are operator assertions, not automatic database isolation. Student and landlord rent views read the saved records and payment history. No external provider is connected. Verify on the isolated database before claiming end-to-end completion.

### Payment attempt history update
See [migration and verification guide](docs/PAYMENT-ATTEMPTS.md). This supersedes earlier browser-only payment descriptions for eligible isolated test rents. `payment_attempts` is a ninth table linked to `rents`; it retains new simulated outcomes separately from the latest `payments` snapshot. `GET /api/payments/attempts` returns signed-in, role-scoped attempt history (200 array). Existing snapshots are imported without inventing historical timestamps. No external provider is connected.
