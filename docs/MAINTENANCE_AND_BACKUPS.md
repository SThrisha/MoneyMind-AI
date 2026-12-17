# MoneyMind-AI — Maintenance, Backups, and Free-Tier Operations

## 1. Supabase PostgreSQL Backup Strategy

Because Supabase's free tier does not include automated daily backups or Point-in-Time Recovery (PITR), maintain regular manual or scheduled logical backups using `pg_dump`.

### Manual Backup (`pg_dump`)
Run from a secure local machine (never commit `.sql` or `.dump` files to Git):

```bash
pg_dump "$POSTGRES_DATABASE_URL" --format=custom --no-owner --no-acl -f "moneymind_backup_$(date +%Y%m%d).dump"
```

### Recommended Cadence
- **Before any schema migration or major release:** Always take a fresh `.dump` backup.
- **Weekly / bi-weekly during active testing:** Export a `.dump` backup and store it in a secure local folder or private cloud storage.
- **Original MySQL database & backup:** Keep the original local MySQL database and its initial backup untouched as a historical baseline.

---

## 2. Recovery Procedures

### Restore to a Clean Supabase PostgreSQL Database
1. Ensure the target database schema is deployed (if restoring into a brand-new Supabase project, run `npm run migrate:pg:deploy` from `server/` first, or let `pg_restore` recreate objects).
2. Restore data from the latest `.dump` file:
   ```bash
   pg_restore --dbname="$POSTGRES_DATABASE_URL" --clean --if-exists --no-owner --no-acl moneymind_backup_YYYYMMDD.dump
   ```
3. Verify record counts and health:
   - Check `GET /api/health/db` on the deployed backend.
   - Spot-check core tables (`User`, `Workspace`, `Account`, `Transaction`, `Budget`, `SavingsGoal`) in the Supabase Table Editor.

### Rollback a Bad Deployment on Render
- In the Render Dashboard, open the **Web Service** or **Static Site** -> **Events / Deploys** -> select the last known good deploy and click **Rollback to this deploy**.

---

## 3. Free-Tier Hosting Limitations

### Render (Free Tier)
- **Backend Web Service cold starts:** Spins down after **15 minutes** of inactivity; the next request takes ~30–60 seconds to wake up.
- **Monthly hours:** 750 free instance hours per month across free web services.
- **Ephemeral filesystem:** Local files written at runtime are lost on restart/redeploy (all persistent data lives in Supabase PostgreSQL).
- **Static Site (Frontend):** Hosted on Render's CDN with generous free bandwidth and automatic HTTPS.

### Supabase (Free Tier)
- **Database size:** 500 MB storage limit.
- **Inactivity pause:** Free projects pause after **7 days** of no database activity and must be resumed from the Supabase Dashboard.
- **Connections:** Use Supabase's connection pooler URL (or SSL-enabled connection string) and avoid opening unnecessary Prisma Client instances (the backend uses a single shared `prisma` instance in `server/src/config/db.js`).

---

## 4. Production Error Handling and Logging

- **Startup validation (`server/src/config/env.js`):** In `NODE_ENV=production`, the server validates `DATABASE_PROVIDER=postgresql`, a valid non-placeholder `POSTGRES_DATABASE_URL`, strong non-placeholder `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (min 16 chars, distinct), and `PORT` before binding or initializing Prisma. Secret values are never logged.
- **CORS (`server/src/app.js`):** Fail-closed in production; only origins listed in `CORS_ORIGIN` are allowed for browser requests.
- **API error responses (`server/src/app.js`):** Unhandled errors are logged server-side (`console.error`) and return `{ success: false, message: "Internal server error" }` with HTTP `500` — no stack traces, DB URLs, or secrets are sent to clients.
- **Health endpoints:**
  - `GET /` — API welcome check.
  - `GET /api/health` — Express liveness check.
  - `GET /api/health/db` — Runs `SELECT 1` via Prisma and returns `200` (`PostgreSQL`) or `503` without exposing credentials.
- **Monitoring logs:** View live request and error logs in **Render Dashboard -> Web Service -> Logs**.

---

## 5. Ongoing Maintenance Checklist

- **Weekly:** Check Render logs for unexpected `500` errors or `503` DB health failures; take a `pg_dump` backup if new test data was added.
- **Monthly:** Review `npm audit` in `server/` and `client/` for security patches; verify Supabase storage usage is well under 500 MB.
- **Quarterly / as needed:** Rotate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in Render Environment Variables (note: rotating refresh secret invalidates existing refresh tokens).
