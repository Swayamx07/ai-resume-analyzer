# Deployment Runbook (Zero-Cost Architecture Template)

> **Current Deployment Status (`P4-01`):** `BLOCKED` on live external publish — deployment templates (`render.yaml`, `client/vercel.json`), health probes, strict CORS + CSP, and runbook are ready locally; live cloud provisioning awaits MongoDB Atlas M0 setup and owner cloud credentials (`Render` + `Vercel`). Per zero-cost budget rules, no paid plans were activated.

---

## 1. Free-Tier Architecture Mapping

| Layer | Target Platform (Free Tier) | Config File | Notes |
|---|---|---|---|
| **Frontend SPA** | Vercel (Hobby / Free static build from `client/`) | `client/vercel.json` | HTTPS included; SPA rewrite + strict `Content-Security-Policy`; set `VITE_API_URL=https://<api-host>/api` |
| **Backend API** | Render (Free Node Web Service from repo root) | `render.yaml` | HTTPS included; sets `NODE_ENV=production`, `TRUST_PROXY=1`, `CORS_ORIGIN=https://<vercel-domain>`, health check on `/api/health` |
| **Database** | MongoDB Atlas M0 Shared Cluster (512 MB Free) | `config/db.js` | Seed `JobRole` catalogue idempotently with `node scripts/importCSV.js` after taking backup |

---

## 2. Production Security & Storage Strategy

1. **HTTPS, Origin Allowlist & CSP:**
   - `NODE_ENV=production` requires explicit comma-separated `CORS_ORIGIN`; disallowed origins receive `403 CORS_FORBIDDEN`.
   - `client/vercel.json` enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Content-Security-Policy` with zero external third-party script or font CDNs.
2. **Privacy-First Storage & Consent-Gated AI (`ADR-020`, `ADR-021`):**
   - Uploaded PDFs reside solely in `os.tmpdir()/ai-resume-analyzer-uploads` during milliseconds of text extraction and are immediately deleted (`safeUnlink`).
   - Original PDFs, complete extracted text, emails, phones, addresses, profile links, and raw prompts are never persisted in MongoDB, cached, or logged.
   - **External AI Processing Notice:** Groq AI qualitative coaching runs **only** when a user explicitly grants `aiConsent`. Before contacting Groq, `utils/resumeSanitizer.js` removes candidate names, emails, phones, addresses, URLs, dates, headers, and employer names and verifies payload safety (`SANITIZATION_BLOCKED` aborts cleanly to local coaching). External processing is **not anonymous**; declining consent produces deterministic local coaching and identical ATS scores.
   - Downloadable ATS reports (`GET /api/resumes/:id/report`) stream purely from memory (`utils/pdfReportGenerator.js`).
3. **Secrets & Model Configuration:**
   - Supply `JWT_SECRET`, `MONGO_URI`, `CORS_ORIGIN`, `GROQ_API_KEY`, `GROQ_MODEL` (`openai/gpt-oss-20b` currently active on Groq catalog), and optional `ADZUNA_ID` / `ADZUNA_KEY` via provider environment vaults (`sync: false` in `render.yaml`). Never commit `.env` or expose `GROQ_API_KEY` to `client/`.
4. **Rate Limiting Caveat (`ADR-013`):**
   - Current rate limiters (`middleware/rateLimit.js`) and external job caches store counters in single-instance memory. Compatible with free-tier single-instance deployment; horizontal multi-instance scaling requires migrating counters/cache to Redis.

---

## 3. Step-by-Step Deployment Checklist

1. **Provision MongoDB Atlas M0:**
   - Create cluster, DB user, and network IP allowlist; populate `MONGO_URI`.
   - Initialize consolidated roles cleanly:
     ```bash
     MONGO_URI="<atlas-uri>" node scripts/backupBeforeConsolidation.js
     MONGO_URI="<atlas-uri>" node scripts/importCSV.js
     MONGO_URI="<atlas-uri>" node scripts/verifyConsolidatedDb.js
     ```
2. **Deploy Backend on Render:**
   - Connect repository using `render.yaml` (`plan: free`).
   - Populate secrets (`MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN=https://<your-vercel-domain>`, `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-20b`, optional `ADZUNA_ID`, `ADZUNA_KEY`).
   - Confirm `GET https://<render-host>/api/health` (`200 ok`) and `GET https://<render-host>/api/ready` (`200 ready`).
3. **Deploy Frontend on Vercel:**
   - Set Root Directory to `client`.
   - Set `VITE_API_URL=https://<render-host>/api`.
   - Deploy and confirm `CORS_ORIGIN` matches the exact Vercel HTTPS domain (no trailing slash).
4. **Post-Deploy Smoke Test (Synthetic PDF Only):**
   - Register disposable user -> Login -> `GET /api/jobs` -> Upload synthetic PDF -> Verify separated ATS dimensions & local coaching -> Export PDF report.

---

## 4. Rollback & Recovery Procedure

1. **Application Rollback:** Redeploy the previous known-good commit in Render & Vercel dashboards (`autoDeploy: false`).
2. **Database Safety:** Before any future schema migration, verify a fresh backup (`scripts/backupBeforeConsolidation.js`). Never execute `scripts/rollbackConsolidation.js` or `scripts/migratePrivacyAudit.js --apply` without explicit owner approval and prior disposable-DB verification.
