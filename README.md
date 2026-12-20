# AI Resume Analyzer & Job Match Platform

A production-hardened MERN application that parses PDF resumes inside isolated temporary storage, extracts and normalizes candidate skills, computes deterministic **Option S2** ATS scores against a consolidated **351-role catalogue** or **custom job descriptions**, generates structured qualitative coaching via **Groq** (`GROQ_API_KEY`), exports in-memory **PDF analysis reports**, tracks **immutable analysis history**, and surfaces filtered role and Adzuna job recommendations.

---

## Project Overview

Built to pair explainable backend scoring with resilient AI feedback:

- **Deterministic ATS Core (`ADR-001`, `ADR-006`):** Numerical match scores are computed strictly by backend code (`utils/calculateScore.js`, `utils/skillResolver.js`). The LLM explains results qualitatively and cannot invent or alter scores.
- **Consolidated Catalogue (`ADR-004`):** `493` rows from `IT_Job_Roles_Skills.csv` consolidate idempotently into `351` unique `roleKey` `JobRole` records preserving `sourceRows` provenance while keeping distinct roles/seniorities separate.
- **Honest Evaluation Status (`Option S2`):** Roles with zero concrete verifiable technical skills return `NEEDS_REVIEW` (`"Requirements need review"`, `matchScore: null`) rather than misleading percentages; mixed concrete + generic roles return `PARTIAL_EVALUATION` (`"<score>% (Verified skills only)"`).
- **Two Analysis Modes:** Evaluate uploaded PDFs against any consolidated catalogue role **or** paste an exact employer job description (`utils/jdAnalyzer.js`) distinguishing required vs preferred skills without fabricating unmentioned technologies.

---

## Key Features

### Authentication, Security & API Protection
- `bcrypt` password hashing + HMAC-SHA256 JWT authentication (`controllers/authController.js`, `middleware/authMiddleware.js`).
- Strict per-user `ObjectId` scoping across all private endpoints (`/api/analyze`, `/api/resumes*`, `/api/jobs/recommend`, `/api/recommendations`, `/api/jobs/real`, `/api/saved-jobs*`) blocking IDOR/BOLA (`404` on cross-owner access, `400` on invalid IDs).
- `helmet()` security headers, strict production `CORS_ORIGIN` allowlist (`403 CORS_FORBIDDEN`), `256kb` payload limits (`413`), sliding-window rate limiters (`api`, `auth`, `analyze` emitting `429` + `Retry-After`), centralized `errorMiddleware`, and redacting structured JSON logging (`utils/logger.js`) with `X-Request-Id` tracing.

### Hardened PDF Processing & Zero-Residue Storage
- Isolated `os.tmpdir()/ai-resume-analyzer-uploads` storage (`config/multer.js`) using cryptographic filenames (never inside web-served paths).
- Rejects non-PDF extensions/MIME types, null-byte or traversal filenames, files `> 5 MB` (`413`), polyglots lacking byte-0 `%PDF-x.y` headers, `> 20` pages, `> 200,000` extracted characters, blank PDFs, or parses exceeding `10s`.
- Immediately calls `safeUnlink` after text extraction (before waiting on the external AI request) and awaits cleanup in `finally`.

### Explainable Scoring, Custom JD Parsing & PDF Export
- **Custom Job Descriptions (`P3-01`):** `POST /api/analyze` (`analysisMode: "job_description"`) separates `Required` vs `Preferred` skills, extracts experience/education/keywords cleanly, and stores immutable vacancy provenance (`targetDescription`, `jdExtractionVersion`, `jdDetails`).
- **Explainable Breakdown (`P3-02`):** `<ScoreBreakdownCard>` displays required vs optional skill matches, missing gaps, excluded unverifiable phrases, and the exact numerator/denominator formula (`scoreFormulaExplanation`).
- **Downloadable PDF Reports (`P3-05`):** Owner-scoped `GET /api/resumes/:id/report` streams a zero-dependency multi-page PDF 1.4 summary generated cleanly in memory (`utils/pdfReportGenerator.js`).

### Resilient Groq AI Integration
- Zero-dependency Groq Chat Completions client via Node `fetch` (`utils/aiFeedback.js`, `ADR-018`) configured for free-tier `openai/gpt-oss-120b` (`GROQ_MODEL`) with `25s` per-attempt timeout (`AbortController`), `45s` total cap, fail-fast + `gsk_` secret redaction on `401`/`403`/`404`/`429`, bounded `503`/`504` retries with jitter, and JSON schema validation.
- If Groq fails or is unconfigured, deterministic ATS scoring and history persistence still succeed, surfacing `aiError` so `Analyze.jsx` displays a degraded-mode banner and **Retry AI Feedback** button.

### Recommendations, Saved Jobs & Immutable History Comparison
- **Job Recommendations (`utils/recommendJobs.js`):** Shares canonical `skillResolver` + Option S2 scoring, excludes `NEEDS_REVIEW` roles, adds `matchReason` explanations, and filters via `role`, `skill`, `minScore`, `evaluationStatus`, `experience`, and `location` query parameters.
- **Immutable History & Comparison (`P3-07`):** Compound MongoDB indexes (`IXSCAN`-verified) power paginated `/api/resumes` queries (`?page=&limit=&summary=true`), `ScoreTrendChart`, breakdown modals, and `GET /api/resumes/compare?baseId=&targetId=` diffing score deltas, newly acquired skills, and resolved gaps without altering historical scores.

---

## Technology Stack

- **Frontend (`client/`):** React `^19.2.0`, Vite `^7.2.4`, Tailwind CSS `^4.1.18`, Axios `^1.13.3`, Recharts `^3.7.0`, Framer Motion `^12.35.2`, Lucide React `^0.575.0`, `@fontsource/inter`
- **Backend:** Node.js, Express `^5.2.1`, Helmet `^8.1.0`, CORS `^2.8.5`, Multer `^2.0.2`, `pdf-parse ^2.4.5`, `jsonwebtoken ^9.0.3`, `bcrypt ^6.0.0`, `axios ^1.13.6`, `csvtojson ^2.0.14`
- **Database:** MongoDB + Mongoose `^9.1.5`
- **AI Provider:** Groq API (`https://api.groq.com/openai/v1/chat/completions`, `GROQ_MODEL=openai/gpt-oss-120b`)
- **Testing & CI:** Native Node.js test runner (`node --test`), GitHub Actions (`.github/workflows/ci.yml` with `mongo:7` service)

---

## Architecture

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for Mermaid component, trust-boundary, and `/api/analyze` sequence diagrams, and [docs/TECHNICAL_DOCS.md](./docs/TECHNICAL_DOCS.md) for modular monolith layer details, MongoDB indexes, security model, and `ADR-015` synchronous benchmark rationale (`56 ms` avg local pipeline latency).

```text
React 19 + Vite SPA (client/)
        |  HTTPS + Bearer JWT + CORS Allowlist + Rate Limiters + Helmet
        v
Express 5 Modular Monolith (routes -> controllers -> services -> domain/repositories)
        |-- OS Temp Extraction Engine (config/multer + utils/pdfParser -> immediate unlink)
        |-- Deterministic Option S2 & JD Engine (skillExtractor + skillResolver + calculateScore + jdAnalyzer)
        |-- Pure-JS PDF 1.4 Export (utils/pdfReportGenerator -> in-memory Buffer stream)
        |-- MongoDB + Mongoose (users, jobroles [351], resumes [IXSCAN], savedjobs [IXSCAN])
        |-- Groq Chat Completions (25s timeout, bounded retry, degraded fallback)
        '-- Adzuna India Jobs REST API (authenticated query forwarding)
```

---

## Screenshots & Walkthrough

- Interactive step-by-step demonstration script using synthetic test accounts and resumes: [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md).
- **UI Preview Note:** Automated interactive browser screenshots were not captured during local CLI runs because remote Chrome DevTools (`DevToolsActivePort`) was unavailable on the Windows host (`BLOCKED` noted in `ROADMAP.md` `P1-01`). You can preview the live redesigned **Dark Precision Studio** UI locally by starting backend + frontend dev servers and visiting `http://localhost:5173`.

---

## Installation & Environment Variables

### 1. Install Dependencies

```bash
npm install
cd client
npm install
cd ..
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root (never commit `.env`):

| Variable | Default / Example | Required | Description |
|---|---|---|---|
| `PORT` | `5000` | Optional | Express server listening port |
| `NODE_ENV` | `development` | Optional | Enables strict `CORS_ORIGIN` enforcement when `production` |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/ai-resume-analyzer` | **Required** | MongoDB connection string |
| `JWT_SECRET` | `change_me_to_a_long_random_secret` | **Required** | HMAC signing secret for JWT auth |
| `GROQ_API_KEY` | *(secret)* | Recommended | Groq API key (`gsk_...`; ATS scoring still works if omitted) |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Optional | Production Groq model supporting JSON object output |
| `CORS_ORIGIN` | `http://localhost:5173` | **Prod Required** | Comma-separated allowed frontend origins in production |
| `UPLOAD_TEMP_DIR` | *(OS temp dir)* | Optional | Override isolated temporary PDF upload directory |
| `ADZUNA_ID` / `ADZUNA_KEY` | *(optional)* | Optional | Enables `/api/jobs/real` live job feed |

For the frontend (`client/.env`):

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Catalogue Scripts (`scripts/`)

Source dataset: `IT_Job_Roles_Skills.csv` (`493` CSV rows -> `351` consolidated `JobRole` documents).

- `node scripts/backupBeforeConsolidation.js` — Create verified JSON backups in gitignored `backups/`
- `node scripts/importCSV.js` — Idempotent consolidated role upsert (requires verified backup)
- `node scripts/backfillResumeRoleProvenance.js` — Additive provenance backfill for historical `Resume` docs
- `node scripts/verifyConsolidatedDb.js` — Read-only verification of `351` roles, Option S2 rules, and intact user data
- `scripts/rollbackConsolidation.js` — **UNTESTED** emergency rollback script (never execute against live DB without approval and disposable-DB test)

---

## Running Locally

```bash
# Terminal 1 — Express backend (http://localhost:5000)
npm start

# Terminal 2 — React/Vite frontend (http://localhost:5173)
npm --prefix client run dev
```

Observability endpoints:
- `GET http://localhost:5000/api/health` — Process uptime & liveness
- `GET http://localhost:5000/api/ready` — MongoDB readiness ping + PDF/AI/DB latency metrics

---

## API Documentation (OpenAPI 3.0.3)

- **Raw JSON Specification:** [docs/openapi.json](./docs/openapi.json) or `GET http://localhost:5000/api/docs/openapi.json`
- **HTML Endpoint Explorer (zero external scripts):** `GET http://localhost:5000/api/docs`

Implemented route groups:
- `/api/health`, `/api/ready`, `/api/docs`, `/api/docs/openapi.json`
- `/api/auth/register`, `/api/auth/login`, `/api/protected`
- `/api/jobs`, `/api/jobs/by-key/:roleKey`
- `/api/analyze` (PDF multipart + `role_template` or `job_description` mode)
- `/api/resumes`, `/api/resumes/compare`, `/api/resumes/:id`, `/api/resumes/:id/report`
- `/api/jobs/recommend`, `/api/recommendations`, `/api/jobs/real`
- `/api/saved-jobs`, `/api/saved-jobs/:id`

---

## Testing & CI Instructions

All automated unit and integration suites use **mocked AI responses** and **isolated `ai-resume-analyzer-test-*` MongoDB databases** so owner history and free-tier quotas are never touched:

```bash
# Backend syntax lint across all source, script, and test files
npm run lint

# Offline unit tests (no DB or API calls needed)
npm test

# MongoDB integration tests (requires running local MongoDB on 127.0.0.1:27017 or TEST_MONGO_BASE_URI)
npm run test:integration

# Frontend ESLint and Vite production bundle build
npm --prefix client run lint
npm --prefix client run build

# Read-only DB & S2 scoring verification
node scripts/verifyConsolidatedDb.js
```

Continuous integration in [.github/workflows/ci.yml](./.github/workflows/ci.yml) runs backend lint, frontend lint, unit tests, `mongo:7` integration tests, and Vite production build on pushes and PRs to `main` and `ui-redesign` without secrets.

---

## Deployment Instructions

Zero-cost provider templates (`render.yaml`, `client/vercel.json`) and step-by-step HTTPS/CORS/MongoDB Atlas M0 instructions are documented in [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md). Live public cloud deployment (`P4-01`) is currently **BLOCKED** awaiting cloud account provisioning, Atlas M0 setup, and owner authorization.

---

## Governance & Known Limitations

- **Project Docs:** [AGENTS.md](./AGENTS.md), [PROJECT_STATE.md](./PROJECT_STATE.md), [ROADMAP.md](./ROADMAP.md), [DECISIONS.md](./DECISIONS.md), [docs/ROLE_DATA_AUDIT.md](./docs/ROLE_DATA_AUDIT.md).
- **Known Limitations:**
  1. **Groq Free Tier:** Development relies on free-tier quota and does not provide production SLA or zero-data-retention contractual guarantees.
  2. **Dataset Generic Requirements:** Out of `351` consolidated CSV roles, `155` roles with zero verifiable technical keywords remain transparently flagged `NEEDS_REVIEW` (`docs/ROLE_DATA_AUDIT.md`) rather than fabricating missing requirements.
  3. **Single-Instance Rate Limiting:** `middleware/rateLimit.js` keeps counters in process memory (`ADR-013`), suitable for single-instance deployment and replaceable with Redis on horizontal scale-out.
  4. **Browser Walkthrough & Live Deploy:** Interactive Chrome capture (`P1-01`) awaits host remote debugging (`DevToolsActivePort`), and external cloud deploy (`P4-01`) awaits owner credentials.

---

## Author

**Swayam Patil**
