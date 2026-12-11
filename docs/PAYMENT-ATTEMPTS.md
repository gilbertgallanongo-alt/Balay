# Payment attempt history update

Apply the overlay at the project root. Stop local server. Before deploying, migrate both isolated databases using the commands below from PowerShell. Existing payment rows are preserved. Never enable simulation on real rental data.

```powershell
node --env-file=.env.test -e "const u=new URL(process.env.DATABASE_URL); if(u.hostname!=='127.0.0.1'||u.pathname!=='/balay_test') throw Error('Wrong database'); await import('./scripts/migrate-db.js')"
node --env-file=.env.hosted-test -e "const u=new URL(process.env.DATABASE_URL); if(!u.hostname.endsWith('.oregon-postgres.render.com')||u.pathname!=='/balay_test') throw Error('Wrong database'); await import('./scripts/migrate-db.js')"
npm run check
npm test
```

Restart local server with `.env.test` only after verifying its database and port. Commit changed files and deploy main after both migrations succeed. Verify Render still points to the isolated hosted database (Blueprint sync may change its connection). Keep secrets out of Git.

Both student and landlord see separate rent and payment status and attempt history. Failed and cancelled attempts do not settle rent. Success settles rent and appends an attempt in the same transaction. Repeated successful settlement returns the existing reference without appending a duplicate. Existing payment snapshots are imported once; overwritten historical attempts cannot be recovered and unknown dates are displayed as unavailable. No actual charges or external provider calls.

GET /api/payments/attempts returns role-scoped history with id, rent_id, reference, status, amount, created_at, name, student. Verify failed, cancelled, successful, refresh, landlord view, and duplicate success. Use a fresh eligible unpaid rent. Runtime and live database verification pending.
