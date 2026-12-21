# Project State — Resume Analyzer

> **Purpose:** Current, evidence-labelled snapshot for developers and AI agents. Update after every approved task. Do not treat old reports as live verification.
>
> **Evidence Labels (`AGENTS.md` §2):** `VERIFIED` | `REPORTED` | `PARTIAL` | `PENDING` | `PROPOSED` | `BLOCKED` | `UNKNOWN`

## 1. Project goal

Build a reliable, secure, multi-user Resume Analysis Platform that:

- Accepts and safely processes PDF resumes.
- Extracts and normalizes candidate skills.
- Compares candidate skills against a selected consolidated job-role profile or a specific job description.
- Produces deterministic, explainable skill-match scoring.
- Uses an LLM for supporting feedback (summary, strengths, missing-skill explanations, and career advice), without delegating the numerical score to the LLM.
- Stores user-owned analysis history safely.
- Provides useful job recommendations and a polished responsive interface.
- Can be tested, deployed, monitored, documented, and defended in a backend engineering interview.

## 2. Current status at a glance

**Last verified state audit:** 2026-12-13 (Asia/Kolkata)

| Area | Current status | Evidence / qualification |
|---|---|---|
| Consolidated job-role catalogue | **VERIFIED** | 493 CSV rows consolidated into **351** MongoDB `JobRole` records (`needsDataReview: true` = **316**, `canReliablyEvaluate: false` = **155**); verified by live DB query, `scripts/verifyConsolidatedDb.js`, and live `routes/jobRoutes.js` test. |
| Deterministic ATS scoring (S2) | **VERIFIED** | `utils/calculateScore.js` calculates concrete-only denominator over verifiable skills; excludes generic requirements and surfaces `"Requirements need review"` when zero verifiable requirements exist. Verified by `scripts/verifyConsolidatedDb.js` and `test_consolidated_migration.js`. |
| Resume provenance backfill | **VERIFIED** | **99/99** historical `Resume` records backfilled with non-empty `roleKey`, `roleId`, `roleSourceRows`, `legacyRoleInferred: true`, and `roleResolutionMethod: "inferred_from_legacy_title"`; legacy scores, roles, skills, feedback, and timestamps preserved; second run updated 0 records. |
| Skill extraction | **VERIFIED** (unit suites) | `utils/skillExtractor.js` passed contextual matching and boundary checks in `verify_p1.js` (8/8) and `test_fixes.js` (10/10). |
| PDF text extraction (parser behavior) | **VERIFIED** (unit suites) | `utils/pdfParser.js` pure-JS `pdf-parse` (`PDFParse`) preserves casing and handles corrupt/spoofed files in `verify_p1.js` and `test_fixes.js`; upload security/abuse hardening remains **PARTIAL** / **PENDING** (`P1-03`). |
| JWT validation | **VERIFIED** | `middleware/authMiddleware.js` validates `JWT_SECRET`, case-insensitive Bearer tokens, `ObjectId.isValid(decoded.id)` (preventing `500` CastErrors), token expiration (`401`), and user lookup. Verified in `tests/authOwnership.integration.test.js`. |
| SavedJob ownership | **VERIFIED** | `routes/savedJobs.js` validates user/payload strings (`http`/`https` URLs, rejecting operator injection), scopes `POST /`, `GET /`, `DELETE /:id` by `user: userId` with `ObjectId.isValid`. Verified via two-user BOLA/IDOR tests in `tests/authOwnership.integration.test.js`. |
| Resume history ownership | **VERIFIED** | `index.js` (`GET /api/resumes`, `GET /api/resumes/:id`, `POST /api/analyze`), `routes/jobRoutes.js`, `routes/recommendationRoutes.js`, and `routes/jobFetcher.js` all enforce `protect` + `userId` scoping (`404` on cross-user access, `400` on invalid IDs). Verified in `tests/authOwnership.integration.test.js`. |
| Multi-user integration tests | **VERIFIED** | `tests/authOwnership.integration.test.js` executes disposable two-user (`User A` vs `User B`) isolation tests against isolated MongoDB without touching the owner's 99 personal records. |
| PDF upload validation | **VERIFIED** | `config/multer.js` + `utils/pdfParser.js` enforce `.pdf` ext, PDF MIME, `5 MB` cap (`413`), null-byte/path-separator rejection, pure random filenames, strict byte-0 `%PDF-x.y` signature (blocking polyglots), `20`-page cap, `200k` char cap, blank-page rejection, and `10s` parse timeout (`tests/pdfUploadSecurity.test.js`). |
| PDF cleanup and resource limits | **VERIFIED** | Uploads go to isolated `os.tmpdir()` (`UPLOAD_TEMP_DIR` overridable), unlinked immediately after `extractTextFromPDF` (before Gemini), awaited in `finally`, and `/uploads` static serving is absent (`404`). Verified zero leaked temp files in `tests/pdfUploadSecurity.test.js`. |
| Auth validation, route hygiene & security hardening | **VERIFIED** (API protection) | `P1-02`, `P1-03`, and `P2-04` verified: `helmet()`, strict CORS, `256kb` JSON payload limit, zero-dependency sliding-window rate limiters (`auth`, `analyze`, `api`), centralized error middleware, and `.gitignore` exclusions (`tests/apiProtectionAndHealth.test.js`). |
| AI provider integration & UX | **VERIFIED** (offline & API degraded mode; Groq live smoke **PENDING** user `.env` key) | `utils/aiFeedback.js` calls Groq Chat Completions (`GROQ_API_KEY`, `GROQ_MODEL`, zero external SDK via `fetch`) with `25s` timeouts + `45s` total deadline + `AbortController`, `401`/`403`/`404`/`429` fail-fast + `gsk_` secret redaction, bounded `503`/`504` retries with jitter. `Analyze.jsx` surfaces errors, loading state, degraded-mode banner + Retry button, and hides blank AI cards (`tests/aiFeedback.test.js`, `tests/analyzeDegraded.integration.test.js`). |
| Full live PDF upload → API → Gemini → MongoDB flow after catalogue migration | **PARTIAL** (API **VERIFIED**; Browser **BLOCKED**) | Live HTTP `POST /api/analyze` (`Full Stack Developer`, isolated `ai-resume-analyzer-e2e` DB + live `gemini-3.6-flash`) **VERIFIED** (`58% (Verified skills only)`, `sourceRows: [101, 275]`, `aiFeedback` persisted). Interactive Chrome walkthrough **BLOCKED** (host `DevToolsActivePort` missing). |
| Role data review | **VERIFIED** (Phase 1 audit) | All 351 consolidated roles & 9 priority roles audited against `IT_Job_Roles_Skills.csv` in `docs/ROLE_DATA_AUDIT.md`; missing concrete CSV extractor keys (`Maven`, `JUnit`, `J2EE`, `Ansible`, `ETL`, `Hadoop`, `Spark`, `Statistics`, `Power BI`, `Machine Learning`, `Deep Learning`, `Google Cloud`, `Natural Language Processing` -> `NLP`) added with zero collisions (`tests/roleDataQuality.test.js`). |
| Recommendation skill normalization | **VERIFIED** | `utils/recommendJobs.js` now delegates directly to `calculateScore` + `skillResolver` (Option S2), excluding `NEEDS_REVIEW` roles and unifying alias matching (`tests/recommendJobs.test.js`). |
| Frontend build & ESLint | **VERIFIED** | Dead broken `Results.jsx` and unused `ResumeUpload.jsx` removed; `App.jsx` & `DashboardLayout.jsx` lint fixes applied; `npm --prefix client run lint` (`0` errors) and `npm --prefix client run build` pass. |
| Workspace & governance skill discovery | **VERIFIED** | Antigravity opened on repo root `d:\Resume Analyzer\ai-resume-analyzer`; `AGENTS.md` auto-loaded as workspace rule (`PARTIAL` evidence label included) and both custom skills (`.agents/skills/project-task/SKILL.md`, `.agents/skills/task-verification/SKILL.md`) plus 9 UI skills auto-discovered (verified 2026-12-13). Duplicate staging pack absent. |
| CI/CD, deployment, monitoring | **PARTIAL** (CI, observability, docs **VERIFIED**; live deploy **BLOCKED**) | `.github/workflows/ci.yml` configured with MongoDB 7 service; `GET /api/health`, `GET /api/ready`, `GET /api/docs` / OpenAPI 3.0.3 (`docs/openapi.json`), `docs/{ARCHITECTURE,TECHNICAL_DOCS,DEPLOYMENT,DEMO_SCRIPT}.md`, `render.yaml`, and `client/vercel.json` verified (`tests/phase4DocsAndOpenApi.test.js`). Live external cloud deploy (`P4-01`) remains **BLOCKED** pending Atlas/Render/Vercel credentials and owner authorization. |

## 3. Technology stack

**Verified against `package.json`, `client/package.json`, `.env.example`, and source code (2026-12-13):**

- Frontend: React (`^19.2.0`) + Vite (`^7.2.4`), Tailwind CSS (`^4.1.18`), Axios (`^1.13.3`), Recharts (`^3.7.0`), Framer Motion (`^12.35.2`), Lucide React (`^0.575.0`), `@fontsource/inter`.
- Backend: Node.js + Express (`^5.2.1`), Helmet (`^8.1.0`), CORS (`^2.8.5`).
- Database: MongoDB + Mongoose (`^9.1.5`).
- Authentication: JWT (`jsonwebtoken ^9.0.3`) + `bcrypt ^6.0.0` (`middleware/authMiddleware.js`, `controllers/authController.js`).
- PDF upload & parsing: `multer ^2.0.2` (`config/multer.js`), pure-JS `pdf-parse ^2.4.5` (`utils/pdfParser.js`), plus zero-dependency PDF 1.4 export (`utils/pdfReportGenerator.js`).
- LLM: Groq Chat Completions API via zero-dependency Node `fetch` (`GROQ_API_KEY`, `.env.example` configures `GROQ_MODEL=openai/gpt-oss-120b`, superseding `@google/genai` per `ADR-018`).
- Source job-role dataset: `IT_Job_Roles_Skills.csv`.

Never record actual API keys, secrets, or `.env` values in this file.

## 4. Repository context

**Verified Git state & folders (2026-12-13):**

- **Active branch:** `ui-redesign...origin/ui-redesign` (local commits `a8bc0f3`, `0b85ca8`, `6b0bf00`, `40ce019`, `5a9ac4e`, `6463bdd` + Phase 4 commit; never pushed to remote).
- **Intentionally excluded local artifacts:** `client/package-lock.json` (pre-existing drift preserved untouched per owner instruction), legacy `scripts/backupJobRoles.js` & `scripts/verifyCleanSync.js`, 7 unreferenced `.agents/skills/*` directories, and gitignored `.env`, `uploads/`, `backups/`, `node_modules/`.
- **Root test scripts (`node --test`):** `npm test` executes `6` permanent offline unit suites (`tests/{aiFeedback,recommendJobs,roleDataQuality,scoringAndExtraction,jdAndExplainableScore,phase4DocsAndOpenApi}.test.js`); `npm run test:integration` executes `7` real-MongoDB integration suites (`tests/{authOwnership.integration,pdfUploadSecurity,analyzeDegraded.integration,apiProtectionAndHealth,mongoOptimization,reliabilityAndConcurrency,phase3Flows.integration}.test.js`) against isolated `ai-resume-analyzer-test-*` DBs.

**Verified project folders (`d:\Resume Analyzer\ai-resume-analyzer`):**

- `client/` — React/Vite Dark Precision Studio SPA (`App.jsx`, `api.js`, `vercel.json`, `pages/`, `components/`).
- `config/` — `db.js` and `multer.js`.
- `controllers/` — `authController.js`, `analyzeController.js`, `jobController.js`, `savedJobController.js`.
- `services/` — `analysisService.js`, `comparisonService.js`, `jobService.js`, `savedJobService.js`.
- `repositories/` — `jobRoleRepository.js`, `resumeRepository.js`, `savedJobRepository.js`.
- `data/` — `skillsMap.js`.
- `docs/` — `ARCHITECTURE.md`, `DEMO_SCRIPT.md`, `DEPLOYMENT.md`, `ROLE_DATA_AUDIT.md`, `TECHNICAL_DOCS.md`, `openapi.json`.
- `middleware/` — `authMiddleware.js`, `errorMiddleware.js`, `rateLimit.js`, `requestContext.js`.
- `models/` — `JobRole.js`, `Resume.js`, `SavedJob.js`, `User.js`.
- `routes/` — `authRoutes.js`, `docsRoutes.js`, `healthRoutes.js`, `jobFetcher.js`, `jobRoutes.js`, `recommendationRoutes.js`, `resumeRoutes.js`, `savedJobs.js`.
- `scripts/` — `importCSV.js`, `backupBeforeConsolidation.js`, `backfillResumeRoleProvenance.js`, `rollbackConsolidation.js` (`STATUS: UNTESTED`), `verifyConsolidatedDb.js`, `lintBackend.js`, `benchmarkSyncPipeline.js`, plus guarded/legacy scripts (`importJobs.js`, `convertJobs.js`, `backupJobRoles.js`, `verifyCleanSync.js`).
- `utils/` — `pdfParser.js`, `pdfReportGenerator.js`, `skillExtractor.js`, `skillResolver.js`, `calculateScore.js`, `jdAnalyzer.js`, `jobRoleNormalizer.js`, `aiFeedback.js`, `recommendJobs.js`, `resumeSectionAnalyzer.js`, `logger.js`, `metrics.js`.
- `index.js` — Express modular app (`createApp` factory + entrypoint) and `render.yaml`.
- `.github/workflows/ci.yml` — Automated lint, unit/integration tests (`mongo:7`), and frontend build workflow.
- `.agents/skills/` — workspace governance (`project-task`, `task-verification`) and UI skills.

## 5. Job catalogue and ATS scoring — current contract and verified state

### Source and consolidation

- Source file: `IT_Job_Roles_Skills.csv` (**493** rows).
- Consolidated MongoDB roles: **351** (`VERIFIED` 2026-12-13).
- Catalogue rule: one selectable role per normalized title (`roleKey` unique index enforced), uniting unique skills and preserving `sourceRows`, `sourceTitles`, `sourceDescriptions`, `certifications` (separate from scoring), and `optionalSkills: []`.
- Distinct titles remain separate (for example, `Back End Developer` ≠ `Full Stack Developer` ≠ `Front End Developer`).

### Scoring semantics (Option S2)

- Scoring is deterministic; Gemini must not calculate or alter the numerical score.
- Verified aliases normalize equivalent labels via `utils/skillResolver.js`; related technologies are not conflated and generic categories are not auto-matched.
- **S2 policy:** verified skill ratio is calculated strictly over concrete, verifiable requirements (`verifiableSkillCount`). When zero requirements are verifiable (`canReliablyEvaluate: false`), return `NEEDS_REVIEW` / `"Requirements need review"` (`matchScore: null`). When generic requirements exist alongside concrete skills, return `PARTIAL_EVALUATION` / `"<score>% (Verified skills only)"`.
- Historical scores and timestamps remain immutable; legacy analyses receive additive provenance only.

### Verified MongoDB counts (2026-12-13, read-only check)

| Collection / Metric | Verified Value | Status |
|---|---:|---|
| `jobroles` (total) | 351 | **VERIFIED** (2026-12-13) |
| `jobroles` (`needsDataReview: true`) | 316 | **VERIFIED** (2026-12-13) |
| `jobroles` (`canReliablyEvaluate: false`) | 155 | **VERIFIED** (2026-12-13) |
| `resumes` (total) | 99 | **VERIFIED** (2026-12-13; user's own historical analyses) |
| `resumes` (with non-empty `roleKey`) | 99 | **VERIFIED** (2026-12-13) |
| `users` | 5 | **VERIFIED** (2026-12-13) |
| `savedjobs` | 10 | **VERIFIED** (2026-12-13) |

## 6. Migration and backup record

Executed consolidation operations (2026-12-13, **VERIFIED** via migration logs and `scripts/verifyConsolidatedDb.js`):

- Pre-consolidation backup: `backups/jobroles-pre-consolidation-backup.json` — **486** `JobRole` documents (local, gitignored).
- Pre-consolidation backup: `backups/resumes-pre-consolidation-backup.json` — **99** `Resume` documents (local, gitignored).
- Pre-migration reference check found 0 obsolete `roleId` or `recommendedJobs._id` references and 16/16 distinct legacy `Resume.role` strings cleanly mappable.
- Run #1 (`scripts/importCSV.js`): `351` roles upserted in place preserving all `351` existing `_id` values, `135` obsolete duplicate rows removed, unique `roleKey_1` index synced.
- Run #2 (`scripts/importCSV.js`): `0` inserts, `0` deletes (idempotent).
- Resume provenance backfill (`scripts/backfillResumeRoleProvenance.js`): updated `99/99` on Run #1 and `0/99` on Run #2 (`updatedCount: 0, alreadyPopulatedCount: 99`); legacy fields and timestamps verified intact vs. backup.
- Rollback script `scripts/rollbackConsolidation.js` exists in repo and carries an explicit `STATUS: UNTESTED` header warning; rollback execution has **NOT been tested** against a disposable or live database (`PENDING`). Do not execute against live MongoDB.

## 7. AI integration state

- Provider: Groq Developer API (`https://api.groq.com/openai/v1/chat/completions`, zero extra SDK dependencies via native `fetch`, `ADR-018`).
- Configured env vars: `GROQ_API_KEY` (secret) and `GROQ_MODEL` (`.env.example` and `test-groq.mjs` fallback default to `openai/gpt-oss-120b`).
- Offline suite (`tests/aiFeedback.test.js`) and integration degraded-mode/concurrency suites (`tests/analyzeDegraded.integration.test.js`, `tests/reliabilityAndConcurrency.test.js`) verify `401`/`403`/`404`/`429` fast-fail + `gsk_` secret redaction, `25s`/`45s` `AbortController` timeouts, bounded `503`/`504` retries with jitter, and graceful partial persistence without blocking ATS scores.
- Prior Gemini HTTP E2E verification (`33,941 ms`, `gemini-3.6-flash`) remains historical baseline before switching to Groq (`ADR-018`); live Groq verification runs via `node test-groq.mjs` once `GROQ_API_KEY` is populated in `.env`.
- Free Tier quotas and privacy terms remain development constraints, not production guarantees.

## 8. Remaining open risks & blockers (verified 2026-12-13)

1. **Interactive Chrome walkthrough (`BLOCKED` — `P1-01` / `P3-04` / `P4-06`):** Live HTTP API + Gemini + MongoDB flows passed, while interactive Chrome walkthrough & live UI screenshot capture remain `BLOCKED` on host (`DevToolsActivePort` missing unless Chrome remote debugging is launched).
2. **External cloud deployment (`BLOCKED` — `P4-01`):** Free-tier deployment templates (`render.yaml`, `client/vercel.json`, `docs/DEPLOYMENT.md`) are prepared and verified; live cloud deploy awaits MongoDB Atlas M0 provisioning, Render/Vercel credentials, and owner authorization.
3. **CSV generic-skill roles (`NEEDS_REVIEW` transparent data debt):** Out of `351` consolidated CSV roles, `155` roles with zero verifiable technical requirements remain transparently flagged `NEEDS_REVIEW` until curated (`docs/ROLE_DATA_AUDIT.md`).
4. **Single-instance in-memory rate limits (`ADR-013`):** Sliding-window counters in `middleware/rateLimit.js` work for single-instance deployment; horizontal multi-instance scaling will require moving counters to Redis.
5. **Untested database rollback script (`PENDING` restore drill):** `scripts/rollbackConsolidation.js` retains its `STATUS: UNTESTED` header warning and must not run on live MongoDB without disposable-DB verification and explicit approval.
6. **Excluded pre-existing workspace items (`PENDING` review):** `client/package-lock.json` pre-existing drift, legacy `scripts/backupJobRoles.js` & `scripts/verifyCleanSync.js`, and 7 unreferenced `.agents/skills/*` directories remain uncommitted per owner instruction.

## 9. Current development position

- **Current roadmap:** Phases 1, 2, 3, and offline/documentation Phase 4 deliverables complete across `25/28` automated/documented verification scopes; `P1-01` interactive Chrome walkthrough and `P4-01` live cloud deployment remain `BLOCKED` pending external host/cloud setup, and `P4-06` live video recording remains `PARTIAL` (script complete).
- **Phase 4 verified outcomes:** `P4-01` templates/runbook **VERIFIED** (live publish **BLOCKED**), `P4-02` `docs/ARCHITECTURE.md` **VERIFIED**, `P4-03` `docs/openapi.json` + `/api/docs` **VERIFIED**, `P4-04` `docs/TECHNICAL_DOCS.md` **VERIFIED**, `P4-05` `DECISIONS.md` (`ADR-001`–`ADR-017`) **VERIFIED**, `P4-06` `docs/DEMO_SCRIPT.md` **PARTIAL** (awaiting browser capture), and `P4-07` `README.md` **VERIFIED**.
- **Next planned actions for user review:** Review the complete local commits on `ui-redesign`, capture live Chrome UI walkthrough screenshots/video (`chrome://inspect/#remote-debugging`), authorize Atlas/Render/Vercel credentials to unblock `P4-01` live deployment, and push reviewed commits when ready.

## 10. Change log & update format

### 2026-12-13 — Pre-P1-02 Documentation Sync & Git Housekeeping
- **Status:** `VERIFIED` (documentation & housekeeping only; zero application code or DB modifications during this task)
- **Changed files:** `PROJECT_STATE.md`, `ROADMAP.md`; removed duplicate `resume-analyzer-governance-pack/` staging directory after verifying 7/7 SHA256 file hashes matched canonical copies (`AGENTS.md`, `DECISIONS.md`, `INSTALL.md`, `PROJECT_STATE.md`, `ROADMAP.md`, `.agents/skills/project-task/SKILL.md`, `.agents/skills/task-verification/SKILL.md`).
- **Database operations:** None executed (read-only count check verified `351` `JobRole`s, `316` `needsDataReview`, `155` `canReliablyEvaluate: false`, `99` `Resume`s with `99` non-empty `roleKey`s, `5` `User`s, `10` `SavedJob`s).
- **Commands/checks:** `git status -sb`, `git diff --stat`, `git ls-files .env uploads backups`, `git check-ignore -v .env uploads backups`, SHA256 hash comparison across governance files, secret/PII scans across candidate files.
- **Manual/remaining checks:** Reopen workspace at `d:\Resume Analyzer\ai-resume-analyzer` in fresh conversation so `project-task` and `task-verification` auto-discover; review staging plan and commit; complete `P1-01` manual E2E check; start `P1-02`.

### 2026-12-13 — Final Governance Synchronization & Three-Commit Baseline
- **Status:** `VERIFIED` (three-commit separation prepared and executed locally without pushing or executing DB migrations/rollback)
- **Commits recorded:**
  - Commit 1 (`a8bc0f3`): `feat: add consolidated job role matching, S2 ATS scoring, and Gemini feedback` (16 files — runtime app, models, `package.json`/`package-lock.json`, Option S2 frontend, `utils/skillResolver.js`, `utils/jobRoleNormalizer.js`, `.env.example`, `.gitignore`)
  - Commit 2 (`0b85ca8`): `chore(db): add consolidated catalogue migration, backfill, verification, and untested rollback scripts` (5 files — `scripts/importCSV.js`, `scripts/backupBeforeConsolidation.js`, `scripts/backfillResumeRoleProvenance.js`, `scripts/verifyConsolidatedDb.js`, `scripts/rollbackConsolidation.js`)
  - Commit 3 (`6b0bf00`): `docs: add project governance, roadmap, decisions, skills, and updated README` (13 files — `AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, `DECISIONS.md`, `INSTALL.md`, `README.md`, `project-task`/`task-verification`, `skills-lock.json`, `frontend-design`, `web-design-guidelines`)
- **Database operations:** None
- **Commands/checks:** Verified active workspace `D:\Resume Analyzer\ai-resume-analyzer`, `AGENTS.md` auto-loading, custom skill discovery, `git diff --cached --check`, `git diff --cached --stat`, secret/PII scans (`0` hits), `node --check` & `require.resolve` (`102/102` resolved), and `npm --prefix client run build` (`✓ 2798 modules transformed`).
- **Manual/remaining checks:** Explain `client/package-lock.json` drift separately; guard destructive `scripts/importJobs.js` separately; fix `test-gemini.mjs` (`P1-06`); `P1-01` live end-to-end browser + `/api/analyze` + Gemini + MongoDB test (`IN_REVIEW`); security work (`P1-02` `PARTIAL`, `P1-03` `PARTIAL`, `P2-04`/`P2-06` `PENDING`).
- **Next task:** Finish `P1-01` live browser E2E closeout, guard `scripts/importJobs.js`, and start `P1-02`.

### 2026-12-13 — Phase 1, Phase 2 & Phase 3 Checkpoints
- **Status:** `VERIFIED` (Phase 1 `40ce019` & Phase 2 `5a9ac4e` committed locally; Phase 3 `P3-01`–`P3-07` verified locally)
- **Changed files (Phase 2):** `index.js`, `config/db.js`, `package.json`, `models/{Resume,SavedJob}.js`, `repositories/{jobRoleRepository,resumeRepository,savedJobRepository}.js`, `services/{analysisService,jobService,savedJobService}.js`, `controllers/{analyzeController,jobController,savedJobController}.js`, `routes/{healthRoutes,resumeRoutes,jobRoutes,jobFetcher,recommendationRoutes,savedJobs}.js`, `middleware/{requestContext,rateLimit,errorMiddleware}.js`, `utils/{logger,metrics,skillExtractor}.js`, `scripts/lintBackend.js`, `.github/workflows/ci.yml`, `tests/{apiProtectionAndHealth,mongoOptimization,reliabilityAndConcurrency}.test.js`.
- **Changed files (Phase 3):** `models/Resume.js`, `utils/{calculateScore,jdAnalyzer,pdfReportGenerator,recommendJobs}.js`, `services/{analysisService,comparisonService}.js`, `controllers/{analyzeController,jobController}.js`, `routes/resumeRoutes.js`, `scripts/benchmarkSyncPipeline.js`, `tests/{jdAndExplainableScore.test.js,phase3Flows.integration.test.js}`, `package.json`, and `client/` (`index.html`, `src/index.css`, `src/main.jsx`, `src/App.jsx`, `src/components/{DashboardLayout,HeroBackground,JobCard,ResumeHistoryTable,ScoreBreakdownCard,ScoreTrendChart}.jsx`, `src/pages/{Analyze,DashboardHome,History,Jobs,Login,Register}.jsx`), plus `DECISIONS.md`, `ROADMAP.md`, and `PROJECT_STATE.md`.
- **Database operations:** Zero writes to live owner `ai-resume-analyzer` DB; benchmark and integration tests ran strictly against isolated `ai-resume-analyzer-bench` and `ai-resume-analyzer-test-*` DBs.
- **Commands/checks (Phase 3):** `npm run lint` (`65/65` passed), `npm test` (`12/12` passed), `npm run test:integration` (`8/8` passed), `node scripts/verifyConsolidatedDb.js` (passed, `351` roles / `99` resumes / `5` users / `10` savedJobs intact), `npm --prefix client run lint` (`0` errors), `npm --prefix client run build` (passed `25.00s`, `2803` modules).

### 2026-12-13 — Phase 4 Documentation, OpenAPI & Deployment Config Checkpoint
- **Status:** `VERIFIED` (`P4-02`, `P4-03`, `P4-04`, `P4-05`, `P4-07` `VERIFIED`; `P4-06` `PARTIAL` awaiting video capture; `P4-01` templates `VERIFIED`, live cloud publish `BLOCKED`)
- **Changed files (Phase 4):** `.env.example`, `render.yaml`, `client/vercel.json`, `index.js`, `package.json`, `routes/docsRoutes.js`, `docs/{ARCHITECTURE.md,DEMO_SCRIPT.md,DEPLOYMENT.md,TECHNICAL_DOCS.md,openapi.json}`, `tests/phase4DocsAndOpenApi.test.js`, `README.md`, `DECISIONS.md`, `ROADMAP.md`, `PROJECT_STATE.md`.
- **Database operations:** Zero writes to live owner `ai-resume-analyzer` DB; read-only verification intact (`351` roles / `99` resumes / `5` users / `10` savedJobs).
- **Commands/checks (Phase 4):** `npm run lint` (`67/67` passed), `npm test` (`14/14` passed), `npm run test:integration` (`8/8` passed), `node scripts/verifyConsolidatedDb.js` (passed), `npm --prefix client run lint` (`0` errors), `npm --prefix client run build` (`12.08s`, `2803` modules).
- **Next task:** Owner review, interactive Chrome browser closeout (`P1-01` / `P4-06`), and optional cloud account setup (`P4-01`).

### 2026-12-20 — Provider Switch from Gemini (`@google/genai`) to Groq (`ADR-018`)
- **Status:** `PARTIAL` (offline unit & integration suites passed with mocked Groq responses; live Groq API call awaits `GROQ_API_KEY` in user's local `.env`)
- **Changed files:** `utils/aiFeedback.js`, `utils/logger.js`, `utils/metrics.js`, `services/analysisService.js`, `client/src/pages/Analyze.jsx`, `package.json`, `package-lock.json`, `.env.example`, `.github/workflows/ci.yml`, `render.yaml`, `test-groq.mjs` (replaced `test-gemini.mjs`), `tests/{aiFeedback.test.js,analyzeDegraded.integration.test.js,apiProtectionAndHealth.test.js,phase4DocsAndOpenApi.test.js,reliabilityAndConcurrency.test.js}`, `AGENTS.md`, `DECISIONS.md` (`ADR-018`), `PROJECT_STATE.md`, `README.md`, and `docs/{ARCHITECTURE.md,DEMO_SCRIPT.md,DEPLOYMENT.md,TECHNICAL_DOCS.md,openapi.json}`.
- **Database operations:** Zero writes by integration tests (ran against isolated `ai-resume-analyzer-test-*` DBs). Read-only check (`node scripts/verifyConsolidatedDb.js`) confirmed `351` consolidated roles intact and failed strictly at its backup-count assertion (`100 !== 99`) because 1 new live `Resume` record was added between 2026-12-13 and 2026-12-20.
- **Commands/checks:** `npm uninstall @google/genai` (removed `34` packages), `npm run lint` (`67/67`), `npm test` (`14/14`), `npm run test:integration` (`8/8`), `npm --prefix client run lint` (`0` errors), `npm --prefix client run build` (`29.37s`, `2803` modules), `node scripts/verifyConsolidatedDb.js` (`351` roles verified, exit `1` on `100 !== 99` resume backup assertion).

### 2026-12-21 — General ATS Readiness Audit, Live Market Consensus Fallback & Calibration (`ADR-019`)
- **Status:** `VERIFIED` (offline unit & integration suites passed cleanly; live external Adzuna/Remotive/Arbeitnow fetch uses mocked `fetcher` in offline tests)
- **Changed files:** `data/skillsMap.js`, `utils/{skillExtractor.js,resumeSectionAnalyzer.js,resumeQualityScorer.js,liveMarketRoles.js,recommendJobs.js,pdfReportGenerator.js}`, `models/Resume.js`, `services/{analysisService.js,jobService.js}`, `client/src/{pages/Analyze.jsx,components/ScoreBreakdownCard.jsx,components/ResumeHistoryTable.jsx}`, `package.json`, `tests/{scoringAndExtraction.test.js,readinessAndLiveMarket.test.js,phase3Flows.integration.test.js}`, `docs/openapi.json`, `DECISIONS.md` (`ADR-019`), `PROJECT_STATE.md`.
- **Database operations:** Zero writes to live owner `ai-resume-analyzer` DB; additive schema fields only (`analysisMode` enum expanded, `compositeScore`, `readinessScore`, `readinessBreakdown`, `liveMarketMeta`); historical resume documents remain untouched.
- **Commands/checks:** `npm run lint` (`70/70`), `npm test` (`17/17`), `npm run test:integration` (`8/8`), `npm --prefix client run lint` (`0` errors), `npm --prefix client run build` (`12.09s`, `✓ 2803 modules`).
- **Next task:** Review local changes on `ui-redesign`, verify live Groq/market flow in browser (`npm start` + `npm --prefix client run dev`), and stage/commit desired changes (`client/package-lock.json` excluded).

After future approved tasks, append dated entries recording: date/task ID, status (`VERIFIED`, `PARTIAL`, `REPORTED`, `PENDING`, `BLOCKED`, `UNKNOWN`), changed files, DB operations, commands/tests with exact results, manual checks remaining, new issues, and next task.
