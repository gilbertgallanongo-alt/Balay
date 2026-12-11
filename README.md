> **Student Rent Tracker:** Local practice link opens an isolated fictional rent demo; actual rent payment actions are unavailable. Do not enable the legacy database-writing simulator on shared databases. See [verification record](docs/PAYMENT-FINAL-VERIFICATION.md).

> **Local HTTP payment demonstration:** Run `npm run demo:payment` and open http://127.0.0.1:3100. Fictional in-memory records only; no external provider or deployed database. See [demo guide](docs/PAYMENT-DEMO.md).

> **Offline payment development checkpoint:** [Implementation and limitations](docs/STRIPE-OFFLINE-UPDATE.md). The external payment integration is not active.

> **Payment update:** Optional academic simulator replaces Xendit. See [sandbox setup and limitations](docs/PAYMENT-SANDBOX.md). Older Xendit references below are historical; no external payment integration is currently provided.

# Balay — Boarding House Finder and Rent Tracker
CS-10 · ELEC 3 · Node.js. Local URL: http://localhost:3000. Live URL: pending by request.

## Problem, objectives and users
Students need a single place to compare rent, amenities and availability; landlords need to manage their own listings, inquiries and rent. Guests browse; students inquire and track bills; landlords manage owned records.

## Features
Public catalog, filters, galleries, maps and directions; registration and sign-in; owner-scoped listings and inquiries; rent and monthly schedules; sandbox checkout. See [evidence guide](docs/EVIDENCE.md) for local desktop/mobile captures.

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
[Architecture](docs/architecture.html) or /architecture locally. Guest/student/landlord → browser → Express routes → PostgreSQL; backend → Nominatim, OSRM, Xendit.

## Course topics map
| Topic | Implementation |
|---|---|
| Fundamentals, functions, arrays | src/validation.js: num, money; public/app.js: cards |
| Callbacks | src/server.js: app.listen callback; public/app.js: bind |
| Sync vs async | src/validation.js: money; src/db.js: q |
| Promises, async/await | src/maps.js: request; public/app.js: api; scripts/demo-counts.js |
| Errors | src/server.js error middleware; src/payments.js webhook transaction |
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
| GET | /listings/:id | Details | — | 200 object | Signed in (observed local test) |
| POST | /listings | Create | name,address,price,amenities,description,available, optional location, required cover_photo (mime,label,base64 data) | 201 id | Landlord |
| PUT | /listings/:id | Edit | listing fields, optional location (no new cover required) | 200 id | Owner |
| DELETE | /listings/:id | Archive | — | 204 | Owner |
| GET | /listings/geocode | Geocode | query address | 200 lat,lon | Landlord |
| GET | /listings/:id/distance | Campus distance | — | 200 km,profile | Any |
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
| POST | /payments/checkout/:id | Sandbox checkout | — | 200 simulated rent details | Student |
| POST | /payments/simulate/:id | Legacy database-writing simulator (isolated test DB only) | outcome | 200 simulated result | Student |

## External APIs
[Nominatim](https://nominatim.org/) geocoding (keyless, contact User-Agent, throttling), [OSRM](https://project-osrm.org/) driving distance (keyless); src/maps.js uses timeout/cache. Leaflet and Google Maps directions are browser integrations. [Xendit](https://www.xendit.co/) requires test key and callback token; no real money. Nominatim and OSRM were verified locally by the team; OSRM returned 1.2613 km driving for listing 1. Demo coordinates are approximate; three listings were skipped during configuration. Xendit checkout and webhook remain pending.

## Installation and run
Node 22+, PostgreSQL running. Preserve your private `.env`. Run `npm ci`, `npm run db:migrate`, `npm run seed`, `npm run demo:counts`, `npm test`, then `npm start` or `npm run dev`.

## Environment variables
| Variable | Purpose |
|---|---|
| PORT | HTTP port |
| DATABASE_URL | PostgreSQL connection string |
| CAMPUS_LAT, CAMPUS_LON | Verified campus coordinates |
| GEOCODER_AGENT | Contact-bearing user agent |
| XENDIT_TEST_KEY, XENDIT_CALLBACK_TOKEN | Private sandbox credentials |
| PUBLIC_URL | Checkout return URL |
| PGSSLMODE | Set to `require` for managed PostgreSQL TLS |
| TRUST_PROXY | Proxy setting |
| ALLOW_DEMO_SEED | Reserved; seed remains local only |

## Database and sample data
[schema.sql](schema.sql). users → listings (landlord); users + listings → inquiries, rents, rent_plans; rents → payments; listings → listing_photos; users → sessions. Seeder targets 20 landlords, 24 students, 20 listings, 24 inquiries, 96 rent records, 24 cancelled historical plans, 24 simulated historical payments and 100 sample photos (reused illustrative assets for 14 additional demo properties) on a clean database. Sessions are transient, not seeded. Existing rows may change totals; run demo:counts. All sample names and properties fictional; no real rental offers. Demo password for every account: `password1234`. Simulated payment rows are not proof of Xendit transactions.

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

![Balay Entity Relationship Diagram](docs/Balay_ERD.png)

Created in MySQL Workbench by reverse engineering the local `cs10` database. [Editable MySQL Workbench model](docs/Balay_ERD.mwb). The schema defines `payments.rent_id` as UNIQUE (zero or one payment per rent); the exported diagram should be checked for this cardinality.

### Local database counts (December 10, 2026)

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

Counts include test records; they do not establish active listing totals. Refresh with `npm run demo:counts`.


## Testing

Run `npm test` and `npm run check` to verify system functionality and syntax.

The latest test run recorded 47 passed tests and 0 failures.

Testing evidence:
- [Previous Test Results](docs/test-results.txt)
- [Syntax Results](docs/syntax-results.txt)
- [Rent Management Test Results](docs/rent-management-test-results.txt)
- [API Verification Results](docs/API-TEST-RESULTS.md)

For Postman testing, import only `postman/Balay.postman_collection.json`, select No environment, and follow `postman/START_HERE.md`.

The Postman repair collection passed 6/6 requests and 8/8 assertions with zero failures. See [reported test results](docs/postman-repair-results.txt).

The full Postman collection run and VS Code extension-specific issues are not independently verified.

### Rent Management Improvements

- Prevents rent creation for archived properties.
- Prevents overlapping active monthly rent schedules.
- Enforces a maximum schedule duration of 10 years.
- Handles duplicate rent records.
- Implements database transactions, rollback, and connection cleanup.
- Includes 10 additional Rent Management tests.

### Testing Results

| Test Category | Passed | Failed |
|---|---:|---:|
| Existing Tests | 37 | 0 |
| Rent Management Tests | 10 | 0 |
| Total | 47 | 0 |

**Pass Rate: 100%**

The additional Rent Management tests use mocked database operations. Local API testing also confirmed schedule creation and deactivation. The actual overlapping schedule conflict response remains to be documented.

## Deployment
Deferred. No live URL or hosted DB verified. Do not commit .env or provider credentials. Render configuration retained for later.

## AI Slop vs engineered
[Compare page](docs/compare.html) or /compare. `node scripts/compare.js` compares illustrative weak rent validation and engineered validation. The reported local comparison run passed 2/5 baseline cases (40%) and 5/5 engineered cases (100%). See [comparison results](docs/comparison-test-results.txt). This is a reconstructed example, not historical evidence. Reconstructed desktop/mobile previews were captured locally; historical initial screenshots and group review remain unverified. Recapture after layout changes.

## AI usage disclosure
ChatGPT assisted with source review, UI revisions, sample data, testing assets, screenshot capture scripts and documentation. Team must review, test and explain the code independently.

## Contributors
Three proposed workstreams: catalog/maps/UI; authentication/inquiries; rent/payments/testing. Actual member names, GitHub usernames, commits and PRs must be supplied and verified by the team. No fabricated contributions.

### Deployed payment practice
The Rent Tracker links to `/payment-practice.html`, a browser-only fictional checkout. It never sends payment requests or updates rent records. The local HTTP demo remains available via `npm run demo:payment`. Actual external Stripe checkout is not connected. Keep the database-writing simulator disabled on public deployments.
