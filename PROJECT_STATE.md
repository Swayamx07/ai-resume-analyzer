# Project State — Resume Analyzer

> **Purpose:** Current, evidence-labelled snapshot for developers and AI agents. Update after every approved task. Do not treat old reports as live verification.
>
> **Evidence Labels (`AGENTS.md` §2):** `VERIFIED` | `REPORTED` | `PARTIAL` | `PENDING` | `PROPOSED` | `BLOCKED` | `UNKNOWN`

## 1. Project goal

Build a reliable, secure, multi-user Resume Analysis Platform that:

- Accepts and safely processes PDF resumes.
- Extracts and normalizes candidate skills.
- Compares candidate skills against a selected consolidated job-role profile or a specific job description.
- Produces deterministic, explainable skill-match and 4-dimension ATS scoring.
- Generates personalized 8-category qualitative coaching via opt-in Groq LLM on PII-scrubbed analysis context (`utils/resumeSanitizer.js`, `utils/aiFeedback.js`), with automatic fallback to deterministic local coaching (`utils/localCoachingEngine.js`) whenever consent is declined, sanitization blocks identifiers, or Groq is unavailable (`ADR-021`).
- Stores user-owned analysis history safely.
- Provides useful job recommendations and a polished responsive interface.
- Can be tested, deployed, monitored, documented, and defended in a backend engineering interview.

## 2. Current status at a glance

**Last verified state audit:** 2026-12-27 (Asia/Kolkata)

| Area | Current status | Evidence / qualification |
|---|---|---|
| Consolidated job-role catalogue & data availability | **VERIFIED** | 493 CSV rows consolidated into **351** MongoDB `JobRole` records sorted alphabetically, with honest `dataStatus` labels (`Skills available`, `Partial role data`, `Benchmark unavailable`) derived dynamically via `repositories/jobRoleRepository.js` and `verifiableSkillCount: 0` when non-evaluable. Verified via `scripts/verifyConsolidatedDb.js` (`351` roles). |
| Deterministic 4-dimension ATS & Section Engine | **VERIFIED** | `utils/calculateScore.js`, `utils/resumeQualityScorer.js`, and `utils/resumeSectionAnalyzer.js` compute separate Role Match (`Concrete skills only`), Resume Quality, Evidence Strength, and General Career Readiness scores (plus disclosed composite formula), Month-Year/`Present`/internship non-overlapping experience timeline, project counts, and degree credentials without silent live-market fallback in `role_template` mode. |
| Resume privacy-first persistence & PII redaction | **VERIFIED** (runtime) / **PARTIAL** (legacy flag backfill `--dry-run` only) | Temporary PDFs upload to `os.tmpdir()` and unlink immediately post-extraction; `models/Resume.js` `pre("validate")` strips forbidden raw text/PDF/PII/prompt keys; `utils/resumeSanitizer.js` removes names, emails, phones, addresses, profile links, dates, headers, and employers before consented Groq calls; `config/multer.js` redacts filenames. `scripts/migratePrivacyAudit.js --dry-run` confirmed `0` legacy forbidden text fields across `110` DB resumes (`110` missing `privacyGuarantee` flag awaiting user-approved `--apply`). |
| 3-tier skill extraction & classification | **VERIFIED** | `utils/skillExtractor.js` fixes single-character `C`/`R`/`Go` false positives (`Objective-C`, `USB-C`, `C-DAC`, `Option C`, `R&D`); `utils/skillClassification.js` separates `detectedSkills`, `evidenceBackedSkills` (proven in projects/experience), `listedOnlySkills`, and `independentlyVerifiedSkills: []` (`NO_INDEPENDENT_VERIFICATION`). |
| JWT validation | **VERIFIED** | `middleware/authMiddleware.js` validates `JWT_SECRET`, case-insensitive Bearer tokens, `ObjectId.isValid(decoded.id)`, token expiration (`401`), and user lookup. Verified in `tests/authOwnership.integration.test.js`. |
| SavedJob & External URL ownership | **VERIFIED** | `routes/savedJobs.js` validates string fields and strict `http:`/`https:` URLs (blocking XSS/operator injection) and scopes reads/writes/deletes by `user: userId`. `services/jobService.js` enforces the same `sanitizeExternalUrl` guard on live market listings and caches `/api/jobs/real` (`30 min` TTL). |
| Resume history ownership, Retry & Pagination | **VERIFIED** | Private endpoints scope strictly to `req.user.id`; `POST /api/resumes/:id/refresh-coaching` regenerates Groq AI (when consented) or local coaching **in place** using derived DB context (`returnDocument: 'after'`), fixing duplicate-record Retry; `History` and `DashboardHome` use API pagination (`page`, `limit`). |
| Multi-user integration tests | **VERIFIED** | `tests/authOwnership.integration.test.js` and `tests/privacyAndFunctionalFlow.integration.test.js` execute isolated disposable-user tests without modifying owner production history. |
| PDF upload validation & cleanup | **VERIFIED** | `config/multer.js` + `utils/pdfParser.js` enforce `.pdf` ext, PDF MIME, `5 MB` cap (`413`), null-byte/path-separator rejection, random filenames, strict byte-0 `%PDF-x.y` signature, `20`-page / `200k`-char / `10s` caps, blank-page rejection, immediate temp unlink, and zero `/uploads` static exposure. |
| Auth validation, route hygiene & security hardening | **VERIFIED** | `helmet()`, strict CORS, strict `client/vercel.json` CSP (`font-src 'self' data:`), env-gated `TRUST_PROXY`, `256kb` JSON cap, sliding-window rate limiters, tightened email regex, removed `/api/test*` dev endpoints (`routes/healthRoutes.js`), and `0` npm audit vulnerabilities (`npm audit fix` + `client` `audit fix`). |
| Consent-gated Groq AI & Local Fallback | **VERIFIED** (`ADR-021`) | `utils/aiFeedback.js` calls Groq Chat Completions (`GROQ_API_KEY`, verified active `GROQ_MODEL=openai/gpt-oss-20b`) strictly after explicit `aiConsent` and `utils/resumeSanitizer.js` verification, enforcing `25s`/`45s` timeouts, retries, 8-category JSON validation, anti-hallucination `validationFlags`, and safe fallback to `utils/localCoachingEngine.js`. |
| End-to-end live privacy & scoring flow | **PARTIAL** (API **VERIFIED**; Browser visual check **PENDING**) | Backend privacy, scoring, 4 modes, in-place refresh-coaching, location filter, and PDF export verified in isolated tests; interactive Chrome UI walkthrough remains **PENDING** manual preview. |
| Role data review | **VERIFIED** | Curated extractor keys and dynamic `evaluateRequirementAudit` preserve review flags accurately without mislabeling non-evaluable roles (`tests/roleDataQuality.test.js`). |
| Recommendation skill normalization | **VERIFIED** | `utils/recommendJobs.js` delegates to `calculateScore` + `skillResolver` (Option S2), fixes the non-existent `JobRole.location` filter bug on catalog roles, and explains concrete matches (`tests/recommendJobs.test.js`). |
| Frontend build, ESLint & Bundle Split | **VERIFIED** | Removed unused `chart.js`/`react-chartjs-2`/`tailwind-merge`, replaced external brand image & Google Fonts CDN with local `BrandMark.jsx` & `@fontsource/inter`, added `CoachingFeedbackSection.jsx` + `Analyze.jsx` consent control, lazy-loaded pages/charts (`214.72 kB` main chunk), `0` ESLint errors. |
| Workspace & governance skill discovery | **VERIFIED** | Antigravity opened on repo root `d:\Resume Analyzer\ai-resume-analyzer`; `AGENTS.md` auto-loaded as workspace rule (`PARTIAL` evidence label included) and both custom skills (`.agents/skills/project-task/SKILL.md`, `.agents/skills/task-verification/SKILL.md`) plus 9 UI skills auto-discovered (verified 2026-12-13). Duplicate staging pack absent. |
| CI/CD, deployment, monitoring | **PARTIAL** (CI, observability, docs **VERIFIED**; live deploy **BLOCKED**) | `.github/workflows/ci.yml` configured with MongoDB 7 service; `GET /api/health`, `GET /api/ready`, `GET /api/docs` / OpenAPI 3.0.3 (`docs/openapi.json`), `docs/{ARCHITECTURE,TECHNICAL_DOCS,DEPLOYMENT,DEMO_SCRIPT}.md`, `render.yaml`, and `client/vercel.json` verified (`tests/phase4DocsAndOpenApi.test.js`). Live external cloud deploy (`P4-01`) remains **BLOCKED** pending Atlas/Render/Vercel credentials and owner authorization. |

## 3. Technology stack

**Verified against `package.json`, `client/package.json`, `.env.example`, and source code (2026-12-27):**

- Frontend: React (`^19.2.0`) + Vite (`^7.2.4`), Tailwind CSS (`^4.1.18`), Axios (`^1.13.3`), Recharts (`^3.7.0`), Framer Motion (`^12.35.2`), Lucide React (`^0.575.0`), `@fontsource/inter`.
- Backend: Node.js + Express (`^5.2.1`), Helmet (`^8.1.0`), CORS (`^2.8.5`).
- Database: MongoDB + Mongoose (`^9.1.5`).
- Authentication: JWT (`jsonwebtoken ^9.0.3`) + `bcrypt ^6.0.0` (`middleware/authMiddleware.js`, `controllers/authController.js`).
- PDF upload & parsing: `multer ^2.0.2` (`config/multer.js`), pure-JS `pdf-parse ^2.4.5` (`utils/pdfParser.js`), plus zero-dependency PDF 1.4 export (`utils/pdfReportGenerator.js`).
- Coaching Engine: Consent-gated Groq Chat Completions API via HTTPS `fetch` (`GROQ_API_KEY`, active `GROQ_MODEL=openai/gpt-oss-20b`) receiving PII-scrubbed analysis context (`utils/resumeSanitizer.js`), paired with deterministic local coaching fallback (`utils/localCoachingEngine.js`, `ADR-021`).
- Source job-role dataset: `IT_Job_Roles_Skills.csv` (plus optional outbound metadata-only search queries to Adzuna/Remotive/Arbeitnow with `30 min` TTL cache and zero resume PII).

Never record actual API keys, secrets, or `.env` values in this file.

## 4. Repository context

**Verified Git state & folders (2026-12-27):**

- **Active branch:** `ui-redesign...origin/ui-redesign` (working tree holds uncommitted privacy-first refactoring + UI/security updates; never reset or auto-committed).
- **Intentionally excluded / local items:** `client/package-lock.json` lockfile updates reviewed on disk (`audit fix` & unused dependency removal), legacy `scripts/backupJobRoles.js` & `scripts/verifyCleanSync.js`, manual `test-groq.mjs` script (now obsolete for runtime analysis per `ADR-020`), and gitignored `.env`, `uploads/`, `backups/`, `node_modules/`.
- **Root test scripts (`node --test`):** `npm test` executes `6` permanent offline unit suites (`tests/{aiFeedback,recommendJobs,roleDataQuality,scoringAndExtraction,jdAndExplainableScore,phase4DocsAndOpenApi}.test.js`); `npm run test:integration` executes `8` real-MongoDB integration suites (`tests/{authOwnership.integration,pdfUploadSecurity,analyzeDegraded.integration,apiProtectionAndHealth,mongoOptimization,reliabilityAndConcurrency,phase3Flows.integration,privacyAndFunctionalFlow.integration}.test.js`) against isolated `ai-resume-analyzer-test-*` DBs.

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
- `scripts/` — `importCSV.js`, `backupBeforeConsolidation.js`, `backfillResumeRoleProvenance.js`, `migratePrivacyAudit.js` (`--dry-run` default), `rollbackConsolidation.js` (`STATUS: UNTESTED`), `verifyConsolidatedDb.js`, `lintBackend.js`, `benchmarkSyncPipeline.js`, plus guarded/legacy scripts (`importJobs.js`, `convertJobs.js`, `backupJobRoles.js`, `verifyCleanSync.js`).
- `utils/` — `pdfParser.js`, `pdfReportGenerator.js`, `skillExtractor.js`, `skillResolver.js`, `skillClassification.js`, `calculateScore.js`, `resumeQualityScorer.js`, `jdAnalyzer.js`, `jobRoleNormalizer.js`, `resumeSanitizer.js`, `aiFeedback.js`, `localCoachingEngine.js`, `recommendJobs.js`, `liveMarketRoles.js`, `resumeSectionAnalyzer.js`, `logger.js`, `metrics.js`.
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

- Scoring is deterministic; no external LLM calculates, alters, or receives resume text or numerical scores.
- Verified aliases normalize equivalent labels via `utils/skillResolver.js`; single-character skills (`C`, `R`, `Go`) require strict boundary rules; related technologies are not conflated and generic categories are not auto-matched.
- **S2 & 4-Dimension Policy:** `Role Match Score` uses concrete, verifiable requirements (`verifiableSkillCount`). `Resume Quality Score`, `Evidence Strength`, and `General Career Readiness` are surfaced separately with a disclosed optional composite score and independent-assessment disclaimer. When zero requirements are verifiable (`canReliablyEvaluate: false`), roles report `NEEDS_REVIEW` / `Benchmark unavailable` (`matchScore: null`). When generic requirements exist alongside concrete skills, roles report `PARTIAL_EVALUATION` / `"<score>% (Concrete skills only)"`.
- **3-Tier Skill Classification:** `detectedSkills` vs `evidenceBackedSkills` (demonstrated in projects/experience) vs `independentlyVerifiedSkills: []` (`NO_INDEPENDENT_VERIFICATION` until a certified third-party verification mechanism exists).
- Historical scores and timestamps remain immutable; legacy analyses receive additive provenance/privacy metadata only.

### Verified MongoDB counts (2026-12-27, read-only check)

| Collection / Metric | Verified Value | Status |
|---|---:|---|
| `jobroles` (total) | 351 | **VERIFIED** (`scripts/verifyConsolidatedDb.js`) |
| `jobroles` (`needsDataReview: true`) | 316 | **VERIFIED** |
| `jobroles` (`canReliablyEvaluate: false`) | 155 | **VERIFIED** |
| `resumes` (total) | 110 | **VERIFIED** (99 pre-consolidation backup records intact + subsequent analyses; `0` forbidden raw text fields found by `migratePrivacyAudit.js --dry-run`) |
| `resumes` (missing `privacyGuarantee`) | 110 | **PENDING** user-approved `node scripts/migratePrivacyAudit.js --apply` |
| `users` | 6 | **VERIFIED** |
| `savedjobs` | 10 | **VERIFIED** |

## 6. Migration and backup record

Executed consolidation operations (2026-12-13, **VERIFIED** via migration logs and `scripts/verifyConsolidatedDb.js`):

- Pre-consolidation backup: `backups/jobroles-pre-consolidation-backup.json` — **486** `JobRole` documents (local, gitignored).
- Pre-consolidation backup: `backups/resumes-pre-consolidation-backup.json` — **99** `Resume` documents (local, gitignored).
- Pre-migration reference check found 0 obsolete `roleId` or `recommendedJobs._id` references and 16/16 distinct legacy `Resume.role` strings cleanly mappable.
- Run #1 (`scripts/importCSV.js`): `351` roles upserted in place preserving all `351` existing `_id` values, `135` obsolete duplicate rows removed, unique `roleKey_1` index synced.
- Run #2 (`scripts/importCSV.js`): `0` inserts, `0` deletes (idempotent).
- Resume provenance backfill (`scripts/backfillResumeRoleProvenance.js`): updated `99/99` on Run #1 and `0/99` on Run #2 (`updatedCount: 0, alreadyPopulatedCount: 99`); legacy fields and timestamps verified intact vs. backup.
- Rollback script `scripts/rollbackConsolidation.js` exists in repo and carries an explicit `STATUS: UNTESTED` header warning; rollback execution has **NOT been tested** against a disposable or live database (`PENDING`). Do not execute against live MongoDB.

## 7. Coaching & privacy state (`ADR-021`)

- External Groq LLM feedback (`https://api.groq.com/openai/v1/chat/completions`, server-only `GROQ_API_KEY`, verified live model `openai/gpt-oss-20b`) runs **strictly with explicit `aiConsent`** and **never receives** raw PDFs, candidate names, emails, phones, addresses, profile URLs, headers, dates, or employer names (`utils/resumeSanitizer.js`). External processing is **not anonymous**.
- If `aiConsent` is declined, sanitization blocks any identifier, or Groq fails/times out/rate-limits, `services/analysisService.js` falls back automatically to deterministic 8-category local coaching (`utils/localCoachingEngine.js`, `generatedBy: "deterministic_local"`).
- `utils/aiFeedback.js` validates structured JSON across `summary`, `strengths`, `weaknesses`, `projectImprovements`, `experienceImprovements`, `atsImprovements`, `suggestions`, and `careerAdvice`, strips React XSS vectors, filters unsupported skill claims, flags conflicting scores (`validationFlags`), and never alters deterministic ATS numbers.
- `POST /api/resumes/:id/refresh-coaching` upgrades/retries Groq feedback or toggles local coaching **in place** using derived DB context without re-uploading PDFs or creating duplicate records (`returnDocument: "after"`).

## 8. Remaining open risks & blockers (verified 2026-12-27)

1. **Interactive browser walkthrough (`PENDING` — `P1-01` / `P3-04` / `P4-06`):** Backend API, privacy enforcement, Vite build, and ESLint checks pass cleanly; interactive Chrome visual walkthrough and demo capture remain pending user preview (`npm start` + `npm --prefix client run dev`).
2. **Legacy `privacyGuarantee` flag backfill & historical `uploads/` folder (`PENDING` user approval):** `node scripts/migratePrivacyAudit.js --dry-run` verified `0` forbidden raw text fields and `0` PII filenames across `110` DB resumes, while `110` records still lack the `privacyGuarantee` flag until `--apply` is approved. Historical local files inside `uploads/` were left untouched per data-protection rules and await owner cleanup approval.
3. **External cloud deployment (`BLOCKED` — `P4-01`):** Free-tier deployment templates (`render.yaml`, `client/vercel.json`, `docs/DEPLOYMENT.md`) are updated and verified; live cloud deploy awaits MongoDB Atlas M0 provisioning, Render/Vercel credentials, and owner authorization.
4. **CSV generic-skill roles (`Benchmark unavailable` transparent data debt):** Out of `351` consolidated CSV roles, `155` roles with zero concrete requirements remain transparently labeled `Benchmark unavailable` (`needsDataReview: true`, `verifiableSkillCount: 0`).
5. **Single-instance in-memory caches & rate limits (`ADR-013` / `ADR-020`):** Sliding-window counters (`middleware/rateLimit.js`) and `30 min` live job search cache (`services/jobService.js`) assume single-instance deployment; horizontal multi-instance scaling will require moving shared state to Redis.
6. **Untested database rollback script (`PENDING` restore drill):** `scripts/rollbackConsolidation.js` retains its `STATUS: UNTESTED` header warning and must not run on live MongoDB without disposable-DB verification and explicit approval.
7. **Pre-existing/obsolete workspace items (`PENDING` review):** Guarded legacy scripts (`scripts/{importJobs,convertJobs,backupJobRoles,verifyCleanSync}.js`), obsolete `test-groq.mjs`, and pre-existing `uploads/` files remain outside runtime paths for owner review.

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

### 2026-12-27 — Privacy-First Architecture, 3-Tier Skill Classification, 4-Dimension Scoring & Security/Bundle Fixes (`ADR-020`)
- **Status:** `PARTIAL` (application implementation, DB verification & dry-run audit, and offline/isolated-DB checks tracked in final deliverable; `--apply` DB flag backfill, `uploads/` cleanup, live interactive Chrome preview, and `P4-01` deploy await explicit owner action/approval)
- **Changed files:**
  - New files: `utils/skillClassification.js`, `utils/localCoachingEngine.js`, `scripts/migratePrivacyAudit.js`, `client/src/components/BrandMark.jsx`, `tests/privacyAndFunctionalFlow.integration.test.js`.
  - Modified backend & config: `index.js`, `config/multer.js`, `models/Resume.js`, `repositories/{jobRoleRepository,resumeRepository}.js`, `services/{analysisService,jobService}.js`, `controllers/{authController,analyzeController,jobController}.js`, `routes/{healthRoutes,docsRoutes,resumeRoutes}.js`, `utils/{aiFeedback,calculateScore,jdAnalyzer,liveMarketRoles,pdfReportGenerator,recommendJobs,resumeQualityScorer,resumeSectionAnalyzer,skillExtractor}.js`, `scripts/verifyConsolidatedDb.js`, `package.json`, `.env.example`, `render.yaml`, `.github/workflows/ci.yml`.
  - Modified frontend: `client/{index.html,package.json,package-lock.json,vite.config.js,vercel.json}`, `client/src/{App.jsx,components/DashboardLayout.jsx,components/JobCard.jsx,components/ResumeHistoryTable.jsx,components/ScoreBreakdownCard.jsx,pages/Analyze.jsx,pages/DashboardHome.jsx,pages/History.jsx,pages/Jobs.jsx,pages/Landing.jsx,pages/Login.jsx,pages/Register.jsx}`.
  - Modified tests & docs: `tests/{aiFeedback.test.js,jdAndExplainableScore.test.js,phase3Flows.integration.test.js,phase4DocsAndOpenApi.test.js,readinessAndLiveMarket.test.js,recommendJobs.test.js,roleDataQuality.test.js,scoringAndExtraction.test.js}`, `docs/{ARCHITECTURE.md,DEMO_SCRIPT.md,DEPLOYMENT.md,TECHNICAL_DOCS.md,openapi.json}`, `DECISIONS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, `README.md`.
- **Database operations:** Zero writes to live owner `ai-resume-analyzer` DB; `scripts/verifyConsolidatedDb.js` confirmed `351` roles, `99/99` backup resumes intact (`110` total resumes), `6` users, `10` savedJobs; `scripts/migratePrivacyAudit.js --dry-run` verified `0` forbidden raw text fields and `0` PII filenames (`modifiedCount: 0`).
- **Commands/checks:** `npm run lint` (`75/75`), `npm test` (`23/23` unit, `3627.51 ms`), `npm run test:integration` (`9/9` across 8 isolated MongoDB suites, `3830.28 ms`), `node scripts/verifyConsolidatedDb.js` (`exit 0`), `node scripts/migratePrivacyAudit.js` (`DRY_RUN`, `exit 0`), `npm --prefix client run lint` (`0` errors), `npm --prefix client run build` (`8.09s`, `✓ 2811 modules`, main chunk `214.65 kB`), `npm audit` (`found 0 vulnerabilities`), `npm --prefix client audit` (`found 0 vulnerabilities`).
- **Manual/approval gates remaining:** Owner approval for `node scripts/migratePrivacyAudit.js --apply`, optional cleanup of pre-existing local `uploads/` PDFs, interactive Chrome UI walkthrough (`P1-01`/`P3-04`), and cloud deployment credentials (`P4-01`).
- **Next task:** Review final verification results on `ui-redesign`, preview live app in browser, approve privacy flag backfill if desired, and commit reviewed changes.

### 2026-12-27 — Consent-Gated Groq LLM Restoration & Sanitization Pipeline (`ADR-021`)
- **Status:** `PARTIAL` (sanitization, Groq API client, 8-category validation, anti-hallucination guardrails, live Groq `openai/gpt-oss-20b` API/model check, unit/integration suites, DB verification, and frontend Vite build verified; interactive Chrome preview, `--apply` DB flag backfill, and `uploads/` cleanup await owner review/approval)
- **Changed files:** `utils/resumeSanitizer.js` (new), `client/src/components/CoachingFeedbackSection.jsx` (new), `utils/{aiFeedback,localCoachingEngine,logger,pdfReportGenerator}.js`, `models/Resume.js`, `repositories/resumeRepository.js`, `services/analysisService.js`, `controllers/analyzeController.js`, `scripts/migratePrivacyAudit.js`, `client/src/{pages/Analyze.jsx,pages/History.jsx,pages/Landing.jsx,components/ScoreBreakdownCard.jsx}`, `.env.example`, `render.yaml`, `tests/{aiFeedback.test.js,analyzeDegraded.integration.test.js,phase4DocsAndOpenApi.test.js,privacyAndFunctionalFlow.integration.test.js,reliabilityAndConcurrency.test.js}`, `docs/{ARCHITECTURE.md,DEMO_SCRIPT.md,DEPLOYMENT.md,TECHNICAL_DOCS.md,openapi.json}`, `README.md`, `DECISIONS.md` (`ADR-021`), `ROADMAP.md`, `PROJECT_STATE.md`.
- **Database operations:** Zero writes to live owner `ai-resume-analyzer` DB; all integration tests executed strictly against isolated `ai-resume-analyzer-test-*` databases; read-only `verifyConsolidatedDb.js` and `migratePrivacyAudit.js --dry-run` verified cleanly (`351` roles, `110` resumes, `0` forbidden text fields).
- **Commands/checks:** Verified in post-edit run (`npm run lint`, `npm test`, `npm run test:integration`, `node scripts/verifyConsolidatedDb.js`, `node scripts/migratePrivacyAudit.js`, `npm --prefix client run lint`, `npm --prefix client run build`, live Groq `/v1/models` + scrubbed 8-category chat completion on `openai/gpt-oss-20b`).
- **Manual/approval gates remaining:** Interactive browser UI check (`npm start` + `npm --prefix client run dev`), optional owner approval for `node scripts/migratePrivacyAudit.js --apply --confirm-privacy-migration`, optional cleanup of pre-existing local `uploads/`, and `P4-01` deploy authorization.
- **Next task:** Preview live app in Chrome, test opt-in vs declined consent UX interactively, and stage/commit reviewed changes on `ui-redesign`.

After future approved tasks, append dated entries recording: date/task ID, status (`VERIFIED`, `PARTIAL`, `REPORTED`, `PENDING`, `BLOCKED`, `UNKNOWN`), changed files, DB operations, commands/tests with exact results, manual checks remaining, new issues, and next task.
