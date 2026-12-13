# AI Resume Analyzer & Job Match Platform

A MERN-stack resume analysis platform that extracts skills from PDF resumes, evaluates candidate coverage against a consolidated IT job-role catalogue using deterministic Option S2 ATS scoring, generates qualitative feedback via the Google Gemini API (`@google/genai`), stores per-user analysis history in MongoDB, and surfaces role-based and Adzuna job recommendations.

---

## Overview

This platform models deterministic technical skill screening paired with structured LLM feedback:

- Upload PDF resumes (`5 MB` max via Multer, parsed with pure-JS `pdf-parse`).
- Select a consolidated IT job role sourced from `IT_Job_Roles_Skills.csv` (`351` unique roles from `493` CSV rows).
- Extract candidate skills (`utils/skillExtractor.js`) and resolve canonical aliases (`utils/skillResolver.js`).
- Compute deterministic, explainable skill-match scores (`utils/calculateScore.js`, Option S2).
- Generate structured qualitative feedback via backend Google Gemini integration (`utils/aiFeedback.js`).
- Save user-owned analysis history, score trends, and bookmarked jobs in MongoDB.

---

## Key Features

### Authentication & Ownership Scoping

- JWT-based authentication (`jsonwebtoken`, `bcrypt` password hashing, `Authorization: Bearer <token>`).
- Protected API routes via `middleware/authMiddleware.js`.
- Per-user scoping on saved jobs (`routes/savedJobs.js`), resume history (`GET /api/resumes`), and personalized job recommendations (`GET /api/jobs/recommend`).
- *Note:* Route-by-route security hardening, auth controller validation, `routes/jobFetcher.js` fixes, upload abuse hardening, and multi-user integration tests remain active Phase 1 tasks (`P1-02`, `P1-03` in `ROADMAP.md`).

---

### Resume Processing Engine

- PDF upload handling via `config/multer.js` (`.pdf` extension, MIME filter, `5 MB` cap, randomized filenames).
- Pure-JS `pdf-parse` (`PDFParse`) text extraction (`utils/pdfParser.js`) with `%PDF-` signature validation.
- Contextual skill extraction (`utils/skillExtractor.js`, `data/skillsMap.js`) and alias normalization (`utils/skillResolver.js`, e.g., `NodeJS` -> `Node.js`, `HTML5` -> `HTML`) without conflating distinct technologies.
- Rule-based resume section completeness check (`utils/resumeSectionAnalyzer.js`).

---

### Deterministic ATS Match Scoring (Option S2)

Scores are computed strictly in deterministic backend code (`utils/calculateScore.js`). Gemini never computes or overrides numeric scores.

**Option S2 Rules:**

- Evaluates verified skill coverage strictly over concrete, verifiable requirements (`verifiableSkillCount`):
  ```text
  Match Score = round( (Matched Verifiable Skills / Verifiable Required Skills) * 100 )
  ```
  *(If a role defines optional skills, weighted optional coverage fills up to 25% of any remaining gap; the current `IT_Job_Roles_Skills.csv` dataset has no optional-skills column, so `optionalSkills` remains `[]`.)*
- Generic or unverifiable phrases (e.g., broad category placeholders) are preserved in `unverifiableRequirements` for transparency and **excluded** from the denominator rather than auto-matched.
- When a role has zero verifiable requirements (`verifiableSkillCount === 0`, `canReliablyEvaluate: false`), the engine returns `evaluationStatus: "NEEDS_REVIEW"`, `matchScore: null`, and `scoreDisplay: "Requirements need review"`.
- When a role has verifiable skills alongside generic requirements (`needsDataReview: true`), the engine returns `evaluationStatus: "PARTIAL_EVALUATION"` and labels results as `"<score>% (Verified skills only)"`.
- CSV `certifications` are stored separately and are never scored as technical skills.

---

### AI Resume Feedback System

Generates structured qualitative insights via `@google/genai` on the backend (`utils/aiFeedback.js`):

- Resume Summary (`summary`)
- Strengths (`strengths`)
- Missing Skills Guidance (`missingSkills`)
- Improvement Suggestions (`suggestions`)
- Career Growth Advice (`careerAdvice`)

Includes `401`/`403`/`429` fail-fast handling with secret redaction and bounded retries on transient `503` failures. When the AI provider fails, deterministic ATS scoring and resume persistence still complete and return an `aiError` payload.

---

### Job Recommendations & Saved Jobs

- **Role Catalogue Recommendations (`utils/recommendJobs.js`):** Compares detected resume skills against stored `JobRole` documents in MongoDB (`GET /api/jobs/recommend` and embedded in `POST /api/analyze`). *(Pending `P1-05` update to align matching with `utils/skillResolver.js` and Option S2.)*
- **External Job Search (`routes/jobFetcher.js`):** Fetches live listings from the Adzuna India Search API (`GET /api/jobs/real`) using `ADZUNA_ID` and `ADZUNA_KEY`.
- **Saved Jobs (`routes/savedJobs.js`):** Users can bookmark, list, and remove saved job listings under `/api/saved-jobs`.

---

### Dashboard & Analytics

- Role selector displaying consolidated role titles and data-review/evaluation indicators.
- Analysis results view (`client/src/pages/Analyze.jsx`) showing deterministic score display, matched/missing skills, unverifiable requirements, structure score, AI feedback, and recommended jobs.
- Resume history table and ATS score trend chart (`client/src/pages/History.jsx`, `client/src/pages/DashboardHome.jsx`).

---

## System Architecture

```text
React + Vite + Tailwind Frontend (client/)
        |  Axios + JWT Bearer Token
        v
Node.js + Express 5 Backend (index.js, routes/)
        |-- Multer + pdf-parse + skillExtractor + skillResolver + calculateScore (Option S2)
        |-- MongoDB + Mongoose (Users, JobRoles, Resumes, SavedJobs)
        |-- Google Gemini API (@google/genai) -> Structured Qualitative Feedback
        '-- Adzuna Job Search API (axios) -> External Job Listings
```

---

## Tech Stack

- **Frontend:** React 19, Vite 7, Tailwind CSS 4, React Router, Axios, Chart.js (`react-chartjs-2`), Recharts, Framer Motion, Lucide React
- **Backend:** Node.js, Express 5, Multer, `pdf-parse`, `jsonwebtoken`, `bcrypt`, `axios`, `cors`
- **Database:** MongoDB, Mongoose
- **AI Provider:** Google Gemini Developer API via `@google/genai`
- **External Job API:** Adzuna Jobs API

---

## Database Schema Overview

- **`User` (`models/User.js`):** `name`, `email` (unique), `password` (bcrypt hash), timestamps.
- **`JobRole` (`models/JobRole.js`):** `roleKey` (unique), `title`, `displayTitle`, `normalizedTitle`, `sourceRows`, `sourceTitles`, `sourceDescriptions`, `requiredSkills`, `mergedRequiredSkills`, `optionalSkills`, `certifications`, `verifiableSkillCount`, `unverifiableRequirements`, `needsDataReview`, `canReliablyEvaluate`, `description`, `level`, `salaryRange`.
- **`Resume` (`models/Resume.js`):** `user`, `fileName`, `detectedSkills`, `matchScore`, `scoreDisplay`, `evaluationStatus`, `verifiableSkillCount`, `totalRequirementsCount`, `unverifiableCount`, `needsDataReview`, `canReliablyEvaluate`, `unverifiableRequirements`, `role`, `roleId`, `roleKey`, `roleSourceRows`, `roleResolutionMethod`, `legacyRoleInferred`, `missingSkills`, `aiFeedback`, `structureScore`, `sectionDetails`, `recommendedJobs`, timestamps.
- **`SavedJob` (`models/SavedJob.js`):** `user`, `title`, `company`, `location`, `link`, timestamps.

---

## Installation & Local Setup

### 1. Backend Setup

```bash
npm install
```

Create `.env` from `.env.example` (never commit `.env`):

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/ai-resume-analyzer
JWT_SECRET=change_me_to_a_long_random_secret
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.6-flash
ADZUNA_ID=
ADZUNA_KEY=
```

Start the backend (`http://localhost:5000`):

```bash
npm start
```

### 2. Frontend Setup

```bash
cd client
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

### 3. Role Catalogue Consolidation Scripts (`scripts/`)

Source dataset: `IT_Job_Roles_Skills.csv` (`493` rows consolidated into `351` `JobRole` records).

- `node scripts/backupBeforeConsolidation.js` — create verified pre-consolidation JSON backups in gitignored `backups/` and inspect references.
- `node scripts/importCSV.js` — idempotent consolidation/upsert of `IT_Job_Roles_Skills.csv` into `JobRole` (requires backups to exist).
- `node scripts/backfillResumeRoleProvenance.js` — add `roleId`/`roleKey`/`roleSourceRows` provenance to historical `Resume` records without altering legacy scores or timestamps.
- `node scripts/verifyConsolidatedDb.js` — read-only DB invariant verification against backups.
- `scripts/rollbackConsolidation.js` — **UNTESTED** rollback utility (has **not** been tested on a disposable or live database; do not run against live MongoDB without explicit approval and verified backups).

---

## API Endpoints

### Authentication (`/api/auth`)

- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Authenticate and receive a JWT

### Analysis & Resumes (JWT Protected)

- `POST /api/analyze` — Upload PDF (`resume` form field) + `roleId` / `roleKey` / `role` to run deterministic ATS scoring, section analysis, recommendations, AI feedback, and persistence
- `GET /api/resumes` — Fetch the authenticated user's analysis history
- `GET /api/protected` — Verify JWT authentication

### Job Roles & Recommendations (`/api/jobs`)

- `GET /api/jobs` — List consolidated job roles with provenance and evaluation-readiness metadata
- `GET /api/jobs/by-key/:roleKey` — Fetch full role details by `roleKey`
- `GET /api/jobs/recommend` — Recommend roles from the authenticated user's latest resume (JWT protected)
- `GET /api/jobs/real` — Fetch live Adzuna job listings from the user's latest resume skills (JWT protected)

### Saved Jobs (`/api/saved-jobs`, JWT Protected)

- `POST /api/saved-jobs` — Save a job listing for the authenticated user
- `GET /api/saved-jobs` — List the authenticated user's saved jobs
- `DELETE /api/saved-jobs/:id` — Remove a saved job owned by the authenticated user

### Health / Smoke Endpoints

- `GET /api/test` — Basic backend check
- `GET /api/test-analyze` — Analyze route status check

---

## Verification, Governance & Known Limitations

- **Project Governance:** See [AGENTS.md](./AGENTS.md), [PROJECT_STATE.md](./PROJECT_STATE.md), [ROADMAP.md](./ROADMAP.md), and [DECISIONS.md](./DECISIONS.md) for verified state, active tasks, and ADRs (`ADR-001` through `ADR-010`).
- **Known Current Gaps (tracked in `ROADMAP.md`):**
  - Root `package.json` `"test"` script is still a placeholder (`P2-02`); permanent repository test suites and GitHub Actions CI (`P2-03`) are pending.
  - `client/` `npm run build` succeeds, while full `client/` `npm run lint` still has pre-existing errors in untouched legacy files (`P1-07`).
  - `P1-01` awaits final manual live browser + `/api/analyze` + Gemini E2E closeout (`IN_REVIEW`).
  - Security hardening (`P1-02`, `P1-03`), recommendation normalization (`P1-05`), and AI null/error UX (`P1-06`) remain active Phase 1 work.

---

## Author

**Swayam Patil**
