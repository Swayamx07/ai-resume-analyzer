# Deployment Runbook (Zero-Cost Architecture Template)

> **Current Deployment Status (`P4-01`):** `BLOCKED` on live external publish — deployment templates, health probes, CORS validation, and runbook are **VERIFIED** locally; live cloud provisioning requires owner authorization, a MongoDB Atlas M0 cluster connection string, and cloud provider accounts (Vercel + Render). Per project budget rules (`AGENTS.md` / Part 9), no paid plans or external billing were activated.

---

## 1. Free-Tier Architecture Mapping

| Layer | Target Platform (Free Tier) | Config File | Notes |
|---|---|---|---|
| **Frontend SPA** | Vercel (Hobby / Free static build from `client/`) | `client/vercel.json` | HTTPS included; SPA fallback rewrite routes client navigation to `/index.html`; set `VITE_API_URL=https://<api-host>/api` |
| **Backend API** | Render (Free Node Web Service from repo root) | `render.yaml` | HTTPS included; set `NODE_ENV=production`, `CORS_ORIGIN=https://<vercel-domain>`, health check on `/api/health` |
| **Database** | MongoDB Atlas M0 Shared Cluster (512 MB Free) | `config/db.js` | Seed `JobRole` catalogue idempotently with `node scripts/importCSV.js` after taking backup |

---

## 2. Production Security & Storage Strategy

1. **HTTPS & Origin Allowlist (`index.js`):**
   - When `NODE_ENV=production`, `resolveAllowedOrigins()` requires an explicit comma-separated `CORS_ORIGIN` allowlist; unknown origins receive `403 CORS_FORBIDDEN`.
   - Never use wildcard `*` CORS alongside credentialed or `Authorization: Bearer` flows.
2. **Temporary Upload Ephemerality (`config/multer.js` + `ADR-011`):**
   - Render free web instances use ephemeral local storage. This application stores uploaded PDFs only in `os.tmpdir()/ai-resume-analyzer-uploads` (`UPLOAD_TEMP_DIR` optional override) during milliseconds of `pdf-parse` extraction and immediately invokes `safeUnlink` before calling Gemini.
   - Downloadable ATS reports (`GET /api/resumes/:id/report`) are generated purely in memory (`utils/pdfReportGenerator.js`) and streamed directly—zero files persist on the web container disk.
3. **Secrets & Privacy:**
   - Supply `JWT_SECRET`, `MONGO_URI`, `GEMINI_API_KEY`, `ADZUNA_ID`, and `ADZUNA_KEY` only via provider dashboard secret vaults (`sync: false` in `render.yaml`). Never commit `.env`.
   - Remember Gemini Developer Free Tier privacy limitations: obtain user consent and review provider data-use terms before allowing real user resumes in public production.
4. **Rate Limiting Caveat (`ADR-013`):**
   - Current rate limiters (`middleware/rateLimit.js`) store counters in single-process memory. Free-tier single-instance deployment is compatible; if scaled horizontally later, migrate rate limiting and async analysis queues to Redis.

---

## 3. Step-by-Step Deployment Checklist

1. **Provision MongoDB Atlas M0:**
   - Create cluster, create least-privilege DB user, restrict network IP allowlist (or Render outbound IPs), copy `MONGO_URI`.
   - Export/import or initialize consolidated roles:
     ```bash
     MONGO_URI="<atlas-uri>" node scripts/backupBeforeConsolidation.js
     MONGO_URI="<atlas-uri>" node scripts/importCSV.js
     MONGO_URI="<atlas-uri>" node scripts/verifyConsolidatedDb.js
     ```
2. **Deploy Backend on Render:**
   - Connect GitHub repository using `render.yaml` (`plan: free`, root directory `.`).
   - Populate secrets (`MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.6-flash`, `CORS_ORIGIN=https://<your-vercel-domain>`, optional `ADZUNA_ID`, `ADZUNA_KEY`).
   - Confirm `GET https://<render-host>/api/health` returns `200 { status: "ok" }` and `GET https://<render-host>/api/ready` returns `200 { status: "ready", db: "connected" }`.
3. **Deploy Frontend on Vercel:**
   - Set Root Directory to `client`.
   - Set Environment Variable `VITE_API_URL=https://<render-host>/api`.
   - Deploy and confirm `render.yaml` `CORS_ORIGIN` matches the exact Vercel HTTPS origin (`https://...` with no trailing slash).
4. **Post-Deploy Smoke Test (Disposable User Only):**
   - Register disposable user -> Login -> `GET /api/jobs` -> Upload synthetic PDF -> Verify Option S2 score + AI feedback -> Export PDF report -> Delete disposable test records afterward if needed.

---

## 4. Rollback & Recovery Procedure

1. **Application Rollback:** Redeploy the previous known-good commit in Render & Vercel dashboards (`autoDeploy: false` prevents accidental untested deploys).
2. **Database Safety:** Before any future schema/catalogue migration against Atlas M0, create a fresh Atlas snapshot and local JSON backup (`scripts/backupBeforeConsolidation.js`). Never run `scripts/rollbackConsolidation.js` on live data without validating on a disposable test database first.
