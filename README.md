# Privacy-First ATS Resume Analyzer & Consent-Gated Groq Coaching Studio

A full-stack MERN platform that extracts PDF resume text purely in transient local memory, deletes uploaded files immediately, never persists PDFs or raw text in MongoDB, calculates **deterministic multi-dimension ATS scores**, separates **Evidence-Backed vs Listed-Only vs Unverified skills**, and offers **explicit-consent Groq LLM coaching** using PII-scrubbed analysis context—with safe automatic **local rule-based coaching fallback**.

---

## Project Overview

Built around strict privacy, explainability, and honest skill accounting:

- **Derived-Only Persistence & Sanitized Groq Consent (`ADR-020`, `ADR-021`):** Original PDFs upload into `os.tmpdir()` and unlink immediately after extraction. Raw text, PDF bytes, emails, phones, addresses, profile URLs, and full prompts are never saved in MongoDB, cached, or logged. External **Groq LLM coaching requires explicit `aiConsent`**: before contacting Groq, `utils/resumeSanitizer.js` removes candidate names, emails, phones, addresses, profile links, dates, headers, and employer names and validates payload safety. External AI processing is **not completely anonymous**; declining consent or sanitization blocks produce **deterministic local coaching** with zero external AI requests.
- **Deterministic ATS Independence:** Groq never calculates or alters numeric ATS scores (`Role Match`, `Resume Quality`, `Evidence Strength`, `General Career Readiness`). An 8-field JSON validator (`utils/aiFeedback.js`) strips XSS/HTML, filters hallucinated skills absent from the resume, flags conflicting score mentions, and handles timeouts/429s/503s via local fallback.
- **3-Tier Skill Classification (`utils/skillClassification.js`):** Explicitly separates **Detected Skills**, **Evidence-Backed Skills** (projects/work context with strict `C`/`R`/`Go` boundaries), and **Independently Verified Skills** (`0` unless an external verifier exists).
- **Four Analysis Modes:** **Job Role Profile** (alphabetical `351`-role catalogue from `IT_Job_Roles_Skills.csv`), **General Audit (No JD)**, **Live Market Role** (`Live market data` vs `No live data` with retrieval timestamp), and **Custom Job Description** (Required vs Preferred qualifications while filtering boilerplate).

---

## Key Features

### Privacy-First Processing & Security Hardening
- `bcrypt` password hashing + HMAC-SHA256 JWT authentication (`controllers/authController.js`, `middleware/authMiddleware.js`).
- Strict per-user `ObjectId` ownership scoping on `/api/analyze`, `/api/resumes*` (including in-place `/api/resumes/:id/refresh-coaching`), `/api/jobs/recommend`, `/api/recommendations`, `/api/jobs/real`, and `/api/saved-jobs*`.
- Isolated `os.tmpdir()/ai-resume-analyzer-uploads` upload directory (`config/multer.js`), byte-0 `%PDF-x.y` signature check, `20`-page / `5 MB` (`413`) / `200k` char / `10s` timeout limits, immediate `safeUnlink` before downstream scoring, and email/phone filename redaction.
- `helmet()`, explicit production `CORS_ORIGIN` allowlist, strict `Content-Security-Policy` in `client/vercel.json`, HTTP/HTTPS link validation on external job postings, sliding-window rate limiters, centralized `errorMiddleware`, and redacting JSON logs (`utils/logger.js`).

### Groq Coaching, Local Fallback & PDF Reports
- **Groq Chat Completions (`utils/aiFeedback.js` & `utils/localCoachingEngine.js`):** Produces structured 8-category coaching (**Overall Assessment**, **Technical Strengths**, **Weaknesses**, **Project Improvements**, **Experience Improvements**, **ATS Improvements**, **Actionable Recommendations**, **Career Advice**). **Retry Groq AI Feedback** executes in-place via `POST /api/resumes/:id/refresh-coaching` using derived DB context without re-uploading the PDF or duplicating history rows.
- **In-Memory PDF Reports (`GET /api/resumes/:id/report`):** Zero-dependency multi-page PDF 1.4 export (`utils/pdfReportGenerator.js`) summarizing all 4 ATS dimensions, 3-tier skill breakdown, active coaching source/model, and independent-assessment disclaimer.

### Curated Role Catalogue, External Job Listings & Paginated History
- **Alphabetical Catalogue (`repositories/jobRoleRepository.js`):** Displays exact availability (`Skills available`, `Partial role data`, `Benchmark unavailable`) and preview skills before running analysis.
- **Cached Live Job Listings (`GET /api/jobs/real`):** Queries Adzuna India (with Remotive fallback and optional `?location=`/`?refresh=true` filters), enforces HTTP/HTTPS URL validation, ranks by resume skill overlap, and caches results for `30` minutes.
- **Paginated History & Snapshot Diff:** `GET /api/resumes?page=1&limit=15&summary=true`, `GET /api/resumes/compare?baseId=&targetId=`, and lazy detail inspection preserve immutable historical scores.

---

## Technology Stack

- **Frontend (`client/`):** React (`^19.2.0`), Vite (`^7.3.8`, route-level lazy code splitting), Tailwind CSS (`^4.3.3`), Axios (`^1.23.0`), Recharts (`^3.10.1`), Framer Motion (`^12.43.0`), Lucide React (`^0.575.0`), `@fontsource/inter`.
- **Backend:** Node.js (`v24.x` / `v22.x`), Express (`^5.2.1`), Helmet (`^8.1.0`), CORS (`^2.8.5`), Multer (`^2.5.0`), `pdf-parse ^2.4.5`, `jsonwebtoken ^9.0.3`, `bcrypt ^6.0.0`, `axios ^1.23.0`, `csvtojson ^2.0.14`.
- **Database:** MongoDB + Mongoose (`^9.13.4`).
- **Testing & CI:** Native `node --test` unit & integration suites, GitHub Actions (`.github/workflows/ci.yml`).

---

## Installation & Environment Variables

```bash
npm install
npm --prefix client install
```

Copy `.env.example` to `.env` (never commit `.env`):

| Variable | Default / Example | Required | Description |
|---|---|---|---|
| `PORT` | `4000` | Optional | Express listening port |
| `NODE_ENV` | `development` | Optional | Enables strict `CORS_ORIGIN` and `trust proxy` |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/ai-resume-analyzer` | **Required** | MongoDB connection string |
| `JWT_SECRET` | `change_me_to_a_long_random_secret` | **Required** | HMAC signing secret for JWT auth |
| `GROQ_API_KEY` | *(secret)* | Optional (Consent AI) | Server-only Groq API key (never exposed to browser) |
| `GROQ_MODEL` | `openai/gpt-oss-20b` | Optional (Consent AI) | Active Groq model ID checked via `/v1/models` |
| `GROQ_TIMEOUT_MS` | `25000` | Optional | Per-attempt timeout (`ms`) before local fallback |
| `CORS_ORIGIN` | `http://localhost:4173` | **Prod Required** | Comma-separated allowed frontend origins |
| `TRUST_PROXY` | `1` (prod) | Optional | Reverse-proxy hop trust for rate limiting |
| `UPLOAD_TEMP_DIR` | *(OS temp dir)* | Optional | Override isolated temporary PDF upload directory |
| `ADZUNA_ID` / `ADZUNA_KEY` | *(optional)* | Optional | Enables live Adzuna India postings |

---

## Running Locally

```bash
# Terminal 1 — Express backend (http://localhost:4000)
npm start

# Terminal 2 — React/Vite frontend (http://localhost:4173)
npm --prefix client run dev
```

Observability & OpenAPI endpoints:
- `GET http://localhost:4000/api/health`
- `GET http://localhost:4000/api/ready`
- `GET http://localhost:4000/api/docs` & `GET http://localhost:4000/api/docs/openapi.json`

---

## Testing & Verification Commands

```bash
npm run lint
npm test
npm run test:integration
npm --prefix client run lint
npm --prefix client run build
node scripts/verifyConsolidatedDb.js
node scripts/migratePrivacyAudit.js
```

---

## Known Limitations

1. **Image/Scanned PDFs:** `pdf-parse` requires selectable text PDFs; image-only exports return `400 PDF_NO_TEXT`.
2. **Dataset Generic Roles:** `148–155` CSV roles contain broad/non-technical descriptors and intentionally show `Benchmark unavailable` rather than fabricating skill requirements.
3. **Single-Instance Rate Limiting & Cache:** In-memory rate limiters and external job caches are suitable for single-instance deployment; multi-instance horizontal scaling requires Redis.
4. **Independent Assessment & External AI Disclosure:** Scores reflect deterministic local evaluation only. When a user opts in for Groq AI feedback, scrubbed non-identifying context is processed externally on Groq infrastructure (not anonymous); users declining consent receive deterministic local coaching.

---

## Author

**Swayam Patil**
