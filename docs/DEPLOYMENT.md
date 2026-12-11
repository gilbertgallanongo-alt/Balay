# Local and Render deployment

## Local

Install Node.js 22 or newer and PostgreSQL. Install locked dependencies with `npm ci`. Create a dedicated local PostgreSQL database named `balay_test`, then use [.env.example](../.env.example) to prepare a private `.env.test` with the loopback connection and port 3000.

```powershell
node --env-file=.env.test scripts/migrate-db.js
node --env-file=.env.test src/seed.js
node --env-file=.env.test scripts/migrate-db.js
node --env-file=.env.test scripts/demo-counts.js
node --env-file=.env.test src/server.js
```

Open http://localhost:3000. The second migration imports the seed's simulated payment snapshots into attempt history. Migration runs transactionally and can be repeated. For payment testing, confirm the database contains fictional records, enable both simulation flags, add eligible rent IDs and restart the process. [Payment guide](PAYMENT-ATTEMPTS.md)

## Render

Keep the existing web service and URL. Verify the linked database, ownership, backup or export, target branch and auto-deploy settings before merging or syncing the blueprint. Set `DATABASE_URL` privately to the correct Render PostgreSQL connection, `PGSSLMODE=require`, `NODE_ENV=production` and `TRUST_PROXY=1`. Keep the simulator disabled on the public/shared service.

The blueprint installs locked dependencies and runs migration in the build, starts with `npm start` and checks `/api/health`. Review the database plan before provisioning a new environment. Render free PostgreSQL has a 30-day expiry. Render also supports a separate pre-deploy migration command on paid web services. [Render deploys](https://render.com/docs/deploys), [Render free plan](https://render.com/docs/free)

Run persistent payment verification on a separate service and PostgreSQL database with fictional records. Verify the actual connection target before seeding or enabling either flag. After deployment, check the Render deploy commit, health endpoint, public catalog and role workflows using the isolated test service.

## Commit and push

```powershell
git switch -c release/balay-final-review
git status --short
git diff --check
git add -u
git add docs/DATABASE.md docs/DEPLOYMENT.md docs/screenshots/payment-checkout-desktop.png scripts/verify-local.mjs
git diff --cached --stat
git commit -m "Verify and prepare Balay for final submission"
git push -u origin release/balay-final-review
```

Open a pull request and merge after review and database target verification. If Render auto-deploys from main, the merge can trigger a rollout.
