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
| JWT validation | **PARTIAL** | Existing implementation in `middleware/authMiddleware.js` verified in code (`401` on missing/expired/malformed tokens + user lookup) and mocked tests (`verify_p0.js`, `test_api_flows.js`). Full live route-by-route verification remains **PENDING** (`P1-02`). |
| SavedJob ownership | **PARTIAL** | Existing implementation in `routes/savedJobs.js` scopes `POST /`, `GET /`, `DELETE /:id` by `user: userId` using `ObjectId.isValid` and `findOneAndDelete({ _id, user })`. Mock-DB IDOR test passed; live multi-user DB test remains **PENDING** (`P1-02`). |
| Resume history ownership | **PARTIAL** | Existing implementation in `index.js` (`GET /api/resumes`) and `routes/jobRoutes.js` (`GET /api/jobs/recommend`) scopes by `userId`. `routes/jobFetcher.js` passes `{ user: req.user }` inconsistently; `controllers/authController.js` lacks `try/catch` and validation; live multi-user isolation tests remain **PENDING** (`P1-02`). |
| Multi-user integration tests | **PENDING** | Existing `test_api_flows.js` uses mock DB layers; end-to-end synthetic multi-user tests against real MongoDB are **PENDING** (`P1-02`). |
| PDF upload validation | **PARTIAL** | Existing implementation in `config/multer.js` enforces `.pdf` extension, `application/pdf` / `application/x-pdf` MIME filter, `5 MB` cap, and randomized sanitized filenames; `utils/pdfParser.js` checks `%PDF-` signature within first 1024 bytes; `index.js` maps `MulterError`/`LIMIT_FILE_SIZE` to `400`. Strict offset signature checks and broader abuse/bypass tests remain **PENDING** (`P1-03`). |
| PDF cleanup and resource limits | **PARTIAL** (cleanup) / **PENDING** (limits) | `index.js` calls unawaited `fs.unlink` in `finally` (and performs `JobRole` lookup after `multer` writes temp file to disk); `pdfParser.js` destroys `PDFParse` in `finally`. Page-count limits, decompression/resource guards, awaited cleanup, and upload isolation remain **PENDING** (`P1-03`). |
| Auth validation, route hygiene & security hardening | **PARTIAL** / **PENDING** | `.gitignore` excludes `.env`, `uploads/`, and `backups/` (`0` tracked via `git ls-files`). `controllers/authController.js` lacks `try/catch` and input validation, `routes/jobFetcher.js` passes `{ user: req.user }` with unencoded query interpolation, and rate limiting (`P2-04`), redacting logs (`P2-06`), and live security/auth tests remain **PENDING**. |
| Gemini provider integration & UX | **PARTIAL** | `@google/genai` configured with `GEMINI_MODEL` (`gemini-3.6-flash` in `.env.example`); earlier smoke test `REPORTED`; 7 offline unit tests (including `401`/`403`/`429` secret redaction and bounded `503` retries) passed while live call was skipped. **Known UI gap:** `Analyze.jsx` renders blank AI cards when `aiFeedback` is `null` and does not surface `result.aiError` (`P1-06`). |
| Full live PDF upload → API → Gemini → MongoDB flow after catalogue migration | **PENDING** | Explicit E2E browser + live Gemini `/api/analyze` flow has not yet been executed after consolidation (`P1-01` manual closeout). |
| Role data review | **PARTIAL** | Audit flags surfaced in DB (**316** `needsDataReview: true`, **155** `canReliablyEvaluate: false`). Priority-role curation remains **PENDING** (`P1-04`). |
| Recommendation skill normalization | **PENDING** (bug **VERIFIED**) | `utils/recommendJobs.js` uses raw `.toLowerCase().trim()` equality over all `requiredSkills` rather than shared `utils/skillResolver.js` and Option S2 scoring (`P1-05`). |
| Frontend build & ESLint | **PARTIAL** | `client/` `npm run build` (`vite build`) passed (`12.23s`). All 4 modified files (`Analyze.jsx`, `DashboardHome.jsx`, `ResumeHistoryTable.jsx`, `ScoreTrendChart.jsx`) pass ESLint with `0` errors; full `client/` `npm run lint` fails with **5 pre-existing errors** in untouched files (`P1-07`). |
| Workspace & governance skill discovery | **VERIFIED** | Antigravity opened on repo root `d:\Resume Analyzer\ai-resume-analyzer`; `AGENTS.md` auto-loaded as workspace rule (`PARTIAL` evidence label included) and both custom skills (`.agents/skills/project-task/SKILL.md`, `.agents/skills/task-verification/SKILL.md`) plus 9 UI skills auto-discovered (verified 2026-12-13). Duplicate staging pack absent. |
| CI/CD, deployment, monitoring | **UNKNOWN** / **PENDING** | No CI workflow, production deployment pipeline, or monitoring/alerting verified in repo. |

## 3. Technology stack

**Verified against `package.json`, `client/package.json`, `.env.example`, and source code (2026-12-13):**

- Frontend: React (`^19.2.0`) + Vite (`^7.2.4`), Tailwind CSS (`^4.1.18`), Axios (`^1.13.3`).
- Backend: Node.js + Express (`^5.2.1`).
- Database: MongoDB + Mongoose (`^9.1.5`).
- Authentication: JWT (`jsonwebtoken ^9.0.3`) + `bcrypt ^6.0.0` (`middleware/authMiddleware.js`, `controllers/authController.js`).
- PDF upload & parsing: `multer ^2.0.2` (`config/multer.js`), pure-JS `pdf-parse ^2.4.5` (`utils/pdfParser.js`).
- LLM: Google Gemini Developer API via `@google/genai ^3.9.0`; `.env.example` configures `GEMINI_MODEL=gemini-3.6-flash` (note: unused legacy dependencies `@google/generative-ai`, `openai`, `node-fetch` still appear in `package.json`).
- Source job-role dataset: `IT_Job_Roles_Skills.csv`.

Never record actual API keys, secrets, or `.env` values in this file.

## 4. Repository context

**Verified Git state (2026-12-13):**

- **Active branch:** `ui-redesign...origin/ui-redesign` (Commit 1 `a8bc0f3` and Commit 2 `0b85ca8` committed locally ahead of `origin/ui-redesign` `568b4b0`; local `main` and `remotes/origin/main` also present).
- **Working tree:** Commit 1 (`a8bc0f3`, 16 application/runtime files) and Commit 2 (`0b85ca8`, 5 migration/verification/untested-rollback scripts) are committed; Commit 3 (governance docs + maintained skills) is staged/pending; excluded files (`client/package-lock.json`, `scripts/backupJobRoles.js`, `scripts/verifyCleanSync.js`, `test-gemini.mjs`, and 7 unreferenced `.agents/skills/*` directories) remain uncommitted. `git ls-files` and `git check-ignore` confirm `.env`, `uploads/`, and `backups/` remain untracked and ignored in `.gitignore` (full security/privacy audit remains **PARTIAL** / **PENDING**).
- **Root test script gap:** `package.json` `"test"` currently echoes an error; automated unit/regression verification scripts live in Antigravity scratch storage plus `scripts/verifyConsolidatedDb.js`.

**Verified project folders (`d:\Resume Analyzer\ai-resume-analyzer`):**

- `client/` — React/Vite application (`App.jsx`, `api.js`, `pages/`, `components/`).
- `config/` — `db.js` and `multer.js`.
- `controllers/` — `authController.js`.
- `data/` — `skillsMap.js`.
- `middleware/` — `authMiddleware.js`.
- `models/` — `JobRole.js`, `Resume.js`, `SavedJob.js`, `User.js`.
- `routes/` — `authRoutes.js`, `jobFetcher.js`, `jobRoutes.js`, `recommendationRoutes.js` (currently empty), `savedJobs.js`.
- `scripts/` — `importCSV.js`, `backupBeforeConsolidation.js`, `backfillResumeRoleProvenance.js`, `rollbackConsolidation.js`, `verifyConsolidatedDb.js`, plus legacy scripts (`importJobs.js`, `backupJobRoles.js`, `verifyCleanSync.js`, `convertJobs.js`).
- `utils/` — `pdfParser.js`, `skillExtractor.js`, `skillResolver.js`, `calculateScore.js`, `jobRoleNormalizer.js`, `aiFeedback.js`, `recommendJobs.js`, `resumeSectionAnalyzer.js`.
- `index.js` — Express app/server entry point.
- `.agents/skills/` — installed UI skills plus custom `project-task` and `task-verification` governance skills.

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

- Provider: Gemini Developer API via backend `@google/genai ^3.9.0`.
- Configured model env var: `GEMINI_MODEL` (`.env.example` sets `gemini-3.6-flash`; untracked `test-gemini.mjs` defaults fallback to `gemini-3.8-flash`).
- `test_gemini_migration.js` passed **7 offline tests** (config validation, `401`/`403`/`429` fast-fail + secret redaction, bounded `503` retries, incomplete JSON rejection); live Gemini test #8 was skipped (`RUN_LIVE_GEMINI=1` unset).
- Earlier standalone smoke test (`GEMINI_OK`) and sample `generateFeedback` call remain `REPORTED`; full live `POST /api/analyze` flow with Gemini remains **PENDING**.
- Free Tier quotas and privacy terms remain development constraints, not production guarantees.

## 8. Known issues / open risks (verified 2026-12-13)

1. **Deferred Git housekeeping & separate cleanup items (`PENDING`):** Workspace and skill discovery are **VERIFIED** at `d:\Resume Analyzer\ai-resume-analyzer`. Application runtime/UI changes (`a8bc0f3`) and consolidated migration scripts (`0b85ca8`) are committed; intentionally excluded files remain unstaged in the working tree for separate review (`client/package-lock.json`, legacy `scripts/backupJobRoles.js` & `scripts/verifyCleanSync.js`, `test-gemini.mjs`, and 7 unreferenced `.agents/skills/*` directories), and destructive `scripts/importJobs.js` remains deferred to a separate guard task.
2. **End-to-end live `/api/analyze` + browser closeout (`PENDING`):** Full live PDF upload → Express → Gemini → MongoDB → UI verification after consolidation has not yet been run (`P1-01` closeout).
3. **Authentication, ownership & route hygiene (`PARTIAL` / remaining work under `P1-02`):**
   - `routes/jobFetcher.js` (`GET /api/jobs/real`) queries `Resume.findOne({ user: req.user })`, interpolates unsanitized `skills` into the Adzuna URL query string (`what=${skills}`), and maps `response.data.results` without response-shape checks.
   - `controllers/authController.js` (`register`, `login`) lacks `try/catch` error handling and input/password validation.
   - `routes/recommendationRoutes.js` is mounted at `/api/recommendations` in `index.js` as an empty router.
   - Live multi-user MongoDB integration tests across all private routes do not yet exist (`test_api_flows.js` uses mock DB overrides).
4. **PDF upload hardening gaps (`PARTIAL` under `P1-03`):** `validatePdfSignature` uses `.includes("%PDF-")` anywhere within the first 1024 bytes instead of strict header offset checking; `index.js` calls unawaited `fs.unlink` in `finally` and validates role existence *after* `multer` writes to disk; PDF page-count/decompression resource caps and storage isolation are missing.
5. **Recommendation engine bug (`VERIFIED` defect, `PENDING` `P1-05`):** `utils/recommendJobs.js` uses plain `.toLowerCase().trim()` over all `role.requiredSkills` rather than shared `utils/skillResolver.js` and Option S2 rules.
6. **AI UI failure/null UX (`VERIFIED` defect, `PARTIAL` `P1-06`):** `client/src/pages/Analyze.jsx` renders empty Summary/Strengths/Missing Skills/Career Advice cards when `aiFeedback` is `null` and ignores `result.aiError`.
7. **Frontend ESLint & dead legacy components (`PARTIAL` `P1-07`):** Full `client/` `npm run lint` fails with **5 pre-existing errors** across `client/src/App.jsx`, `client/src/components/DashboardLayout.jsx`, `client/src/components/Results.jsx`, and `client/src/components/ResumeUpload.jsx`. `Results.jsx` references undefined `categorizeSkills`/`result` at top-level (module-load crash if imported), and neither `Results.jsx` nor `ResumeUpload.jsx` is mounted in `App.jsx`.
8. **Dependency, script & doc debt:**
   - `package.json` still includes unused dependencies (`@google/generative-ai`, `openai`, `node-fetch`) and placeholder `"test"` script (`echo "Error: no test specified" && exit 1`); permanent repo test runner is missing (`P2-02`).
   - `test-gemini.mjs` specifies stale fallback `"gemini-3.8-flash"`.
   - `README.md` stale `n8n` and legacy ATS-formula claims were corrected on 2026-12-13; full deployment, CI, and permanent-test sections remain **`PARTIAL`** (`P4-07`).
   - Legacy scripts `scripts/importJobs.js` (unguarded `deleteMany()`), `scripts/backupJobRoles.js`, and `scripts/verifyCleanSync.js` (expecting 486 pre-consolidation roles) remain in `scripts/`.
9. **Production readiness (`UNKNOWN` / `PENDING`):** CI/CD, production hosting, observability, restore drill (`rollbackConsolidation.js`), and concurrent load tests have not been executed.

## 9. Current development position

- **Current roadmap:** Phase 1 — Make the product trustworthy.
- **Completed & verified baseline:** `P1-01` Consolidated Job Role Catalogue & Option S2 migration (`IN_REVIEW` — code/DB/route checks verified; **PENDING** live end-to-end browser + PDF upload → `/api/analyze` → live Gemini → MongoDB closeout; do not mark complete until live E2E passes).
- **Governance & workspace readiness:** **VERIFIED** (2026-12-13) — active workspace confirmed at `d:\Resume Analyzer\ai-resume-analyzer`, `AGENTS.md` auto-loaded (with `PARTIAL` formally added to §2), and both `.agents/skills/project-task/SKILL.md` and `.agents/skills/task-verification/SKILL.md` auto-discovered. Commit 1 (`a8bc0f3`) and Commit 2 (`0b85ca8`) committed; Commit 3 (governance & maintained skills) completing.
- **Next planned task:** Close out `P1-01` live end-to-end browser verification, guard `scripts/importJobs.js` in a separate change, and begin **Phase 1 Task 2 (`P1-02`)** — full route-by-route ownership/auth audit and synthetic multi-user integration tests (never using the user's 99 personal history records).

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
  - Commit 3: `docs: add project governance, roadmap, decisions, skills, and updated README` (13 files — `AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, `DECISIONS.md`, `INSTALL.md`, `README.md`, `project-task`/`task-verification`, `skills-lock.json`, `frontend-design`, `web-design-guidelines`)
- **Database operations:** None
- **Commands/checks:** Verified active workspace `D:\Resume Analyzer\ai-resume-analyzer`, `AGENTS.md` auto-loading, custom skill discovery, `git diff --cached --check`, `git diff --cached --stat`, secret/PII scans (`0` hits), `node --check` & `require.resolve` (`102/102` resolved), and `npm --prefix client run build` (`✓ 2798 modules transformed`).
- **Manual/remaining checks:** Explain `client/package-lock.json` drift separately; guard destructive `scripts/importJobs.js` separately; fix `test-gemini.mjs` (`P1-06`); `P1-01` live end-to-end browser + `/api/analyze` + Gemini + MongoDB test (`IN_REVIEW`); security work (`P1-02` `PARTIAL`, `P1-03` `PARTIAL`, `P2-04`/`P2-06` `PENDING`).
- **Next task:** Finish `P1-01` live browser E2E closeout, guard `scripts/importJobs.js`, and start `P1-02`.

After future approved tasks, append dated entries recording: date/task ID, status (`VERIFIED`, `PARTIAL`, `REPORTED`, `PENDING`, `BLOCKED`, `UNKNOWN`), changed files, DB operations, commands/tests with exact results, manual checks remaining, new issues, and next task.
