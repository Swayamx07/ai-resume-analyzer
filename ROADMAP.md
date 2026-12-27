# Production Readiness Roadmap — Resume Analyzer

> The 28 tasks below are the agreed development plan. Statuses reflect verified inspection against the live repository and MongoDB (last synced `2026-12-27`). A task is not complete merely because code has been generated.

## Status & Evidence Legend

Roadmap tasks use workflow statuses qualified by `AGENTS.md` §2 evidence levels (`VERIFIED`, `REPORTED`, `PARTIAL`, `PENDING`, `PROPOSED`, `BLOCKED`, `UNKNOWN`):

- `DONE-REPORTED` — implementation and tests reported complete; re-verify before relying on them.
- `IN_REVIEW` — implementation and automated checks `VERIFIED` or `REPORTED`, but required manual/end-to-end validation remains `PENDING`.
- `PARTIAL` — partial implementation or partial checks `VERIFIED` in the repository, while remaining acceptance criteria are `PENDING`.
- `NOT_STARTED` — target feature/fix work is `PENDING` without implementation on that scope.
- `BLOCKED` — cannot proceed until a named blocker is resolved.

## Phase 1 — Make the product trustworthy (P0)

**Goal:** Correctness, privacy, security and reliability.

| ID | Task | Status | Evidence & Remaining Acceptance Criteria |
|---|---|---|---|
| P1-01 | Consolidate role catalogue inconsistencies without losing source requirements | `IN_REVIEW` | **VERIFIED** (2026-12-13): 493 CSV rows → 351 unique `roleKey` `JobRole` docs; live HTTP `POST /api/analyze` + `gemini-3.6-flash` + isolated MongoDB persistence verified (`58% (Verified skills only)`, `sourceRows: [101, 275]`); 99 owner `Resume` records preserved intact. **BLOCKED (browser):** interactive Chrome walkthrough could not connect (`DevToolsActivePort` not found; user must enable `chrome://inspect/#remote-debugging`). |
| P1-02 | Audit and fix ownership authorization on every private API | `VERIFIED` | **VERIFIED** (2026-12-13): hardened `controllers/authController.js` (`try/catch`, email/password/NoSQL validation), `middleware/authMiddleware.js` (`ObjectId.isValid`), `routes/savedJobs.js` (`http/https` + string guards), `routes/jobFetcher.js` (encoded `axios` params + redacted logging), `routes/recommendationRoutes.js` (`protect` + `userId` scoping), `index.js` (`GET /api/resumes/:id`). `tests/authOwnership.integration.test.js` passes with two disposable users against real MongoDB. |
| P1-03 | Harden PDF upload validation and temporary-file cleanup | `VERIFIED` | **VERIFIED** (2026-12-13): isolated `os.tmpdir()` storage (`config/multer.js`), pure random filenames, null-byte/path-separator rejection, strict byte-0 `%PDF-x.y` header check, `20`-page / `5 MB` (`413`) / `200k` char / `10s` parse-timeout caps, blank-page rejection (`utils/pdfParser.js`), immediate `safeUnlink` pre-Gemini + awaited `finally` cleanup (`index.js`). `tests/pdfUploadSecurity.test.js` passes (`2/2`). |
| P1-04 | Resolve data-review issues in important job roles | `VERIFIED` | **VERIFIED** (2026-12-13): full audit of 351 roles & 9 priority roles documented in `docs/ROLE_DATA_AUDIT.md`; added missing CSV concrete skills (`Maven`, `JUnit`, `J2EE`, `Ansible`, `ETL`, `Hadoop`, `Spark`, `Statistics`, `Power BI`, `Machine Learning`, `Deep Learning`, `Google Cloud`, `Natural Language Processing` -> `NLP`) with zero DB collisions; `Back End Developer` review flags preserved (`tests/roleDataQuality.test.js`, `scripts/verifyConsolidatedDb.js`). |
| P1-05 | Fix recommendation engine normalization | `VERIFIED` | **VERIFIED** (`ADR-020`): `utils/recommendJobs.js` delegates directly to `calculateScore` + `skillResolver` (Option S2), excluding `NEEDS_REVIEW` roles, fixing the catalog `location` filter bug, and enforcing `http:`/`https:` URL validation (`tests/recommendJobs.test.js`). |
| P1-06 | Consent-gated Groq LLM coaching, PII sanitization, timeouts & safe local fallback | `VERIFIED` | **VERIFIED** (`ADR-021`): `utils/resumeSanitizer.js` strips direct PII before opt-in Groq Chat Completions (`GROQ_API_KEY`, `GROQ_MODEL`); `utils/aiFeedback.js` validates the 8-category JSON schema, guards against unsupported claims, enforces `25s`/`45s` timeouts & retries, and degrades cleanly to `utils/localCoachingEngine.js`; `POST /api/resumes/:id/refresh-coaching` retries in-place without duplicates (`tests/aiFeedback.test.js`, `tests/analyzeDegraded.integration.test.js`, `tests/privacyAndFunctionalFlow.integration.test.js`). |
| P1-07 | Resolve existing ESLint issues & bundle bloat | `VERIFIED` | **VERIFIED** (`ADR-020`): fixed `App.jsx`, `DashboardLayout.jsx`, and `History.jsx` lint rules, removed unused dependencies (`chart.js`, `react-chartjs-2`, `tailwind-merge`), lazy-split client routes/charts (`client/` ESLint `0` errors + `vite build` clean). |

### P1-01 closeout & verified baseline (2026-12-13)

- **VERIFIED** in live MongoDB: **351** `JobRole` documents (**316** `needsDataReview: true`, **155** `canReliablyEvaluate: false`), **99** `Resume` documents (**99** with non-empty `roleKey` provenance), **5** `User` documents, **10** `SavedJob` documents.
- **VERIFIED** by execution: `scripts/verifyConsolidatedDb.js`, live Express `jobRoutes` test, `test_consolidated_migration.js`, `verify_p0.js` (6/6), `verify_p1.js` (8/8), `test_fixes.js` (10/10), `test_api_flows.js`, `test_gemini_migration.js` (7/7 offline passed, 1 live skipped), and `client` `vite build`.
- **PENDING closeout:** Manual browser verification and full live PDF upload → `/api/analyze` → live Gemini → MongoDB flow. Do not mark `P1-01` complete until this live end-to-end browser test passes, and do not repeat the database migration unless a new, approved migration is needed.

## Phase 2 — Make the backend stronger (P1)

**Goal:** Maintainability, automated quality gates and operational reliability.

| ID | Task | Status | Acceptance criteria |
|---|---|---|---|
| P2-01 | Separate controllers, services and repository responsibilities | `VERIFIED` | **VERIFIED** (2026-12-13): `repositories/`, `services/`, `controllers/`, and thin `routes/` separated with `index.js` factory (`createApp`); all existing API contracts preserved and covered by integration tests. |
| P2-02 | Add permanent unit and integration tests | `VERIFIED` | **VERIFIED** (2026-12-13): `npm test` (`10/10` unit) and `npm run test:integration` (`7/7` isolated MongoDB suites) cover auth, BOLA/IDOR, PDF upload security, Option S2, recommendations, Gemini retries/timeouts/degradation, rate limits, indexes, and concurrency. |
| P2-03 | Add GitHub Actions CI pipeline | `VERIFIED` | **VERIFIED** (2026-12-13): `.github/workflows/ci.yml` configured with `mongo:7` service, backend/frontend lint, unit & integration tests, and Vite build (zero secrets in workflow; all CI steps verified locally). |
| P2-04 | Implement rate limiting and request validation | `VERIFIED` | **VERIFIED** (2026-12-13): `helmet()`, strict CORS, `256kb` JSON limits, `middleware/rateLimit.js` (`auth`, `analyze`, `api` 429 + `Retry-After`), and `middleware/errorMiddleware.js` (`tests/apiProtectionAndHealth.test.js`). |
| P2-05 | Add database indexes based on measured query patterns | `VERIFIED` | **VERIFIED** (2026-12-13): compound indexes on `Resume` (`{ user: 1, createdAt: -1 }`) and `SavedJob` (`{ user: 1, createdAt: -1 }`, `{ user: 1, link: 1 }`) verified with `IXSCAN` explain plans plus backward-compatible pagination (`tests/mongoOptimization.test.js`). |
| P2-06 | Add structured logging and health endpoints | `VERIFIED` | **VERIFIED** (2026-12-13): `utils/logger.js` redacting JSON logger, `X-Request-Id`, `utils/metrics.js` PDF/Gemini/DB latency & error counters, `GET /api/health` and `GET /api/ready` (`tests/apiProtectionAndHealth.test.js`). |
| P2-07 | Test concurrent resume uploads and AI failures | `VERIFIED` | **VERIFIED** (2026-12-13): 8-way concurrent mixed valid/malformed/spoofed uploads, duplicate requests, Gemini `429`/`503`/timeout partial degradation, and MongoDB disconnect recovery verified (`tests/reliabilityAndConcurrency.test.js`). |

## Phase 3 — Make it a better product (P2)

**Goal:** Improve user value, transparency, responsiveness and product experience.

| ID | Task | Status | Acceptance criteria |
|---|---|---|---|
| P3-01 | Add actual job-description-based analysis | `VERIFIED` | **VERIFIED** (2026-12-13): `utils/jdAnalyzer.js` extracts required vs preferred skills, experience, education, keywords, and unverifiable phrases without fabricating; integrated into `POST /api/analyze` (`analysisMode: "job_description"`, `Resume.targetDescription`/`jdDetails`), `Analyze.jsx`, `tests/jdAndExplainableScore.test.js`, and `tests/phase3Flows.integration.test.js`. |
| P3-02 | Show explainable ATS score breakdown | `VERIFIED` | **VERIFIED** (2026-12-13): Option S2 matched/missing required & optional skills, verifiable denominator, formula explanation (`scoreFormulaExplanation` / `scoreBreakdown`), and honest partial/needs-review labels rendered via `ScoreBreakdownCard.jsx` in `Analyze.jsx` and `History.jsx` (`tests/jdAndExplainableScore.test.js`). |
| P3-03 | Add asynchronous analysis jobs if latency requires it | `VERIFIED` | **VERIFIED** (2026-12-13): benchmarked synchronous pipeline in `scripts/benchmarkSyncPipeline.js` (`56 ms` avg local / `128.6 ms` for 5 concurrent vs `33,941 ms` live Gemini wait; `redis-server` absent locally); documented `ADR-015` keeping bounded synchronous pipeline rather than overengineering BullMQ/Redis now. |
| P3-04 | Build polished responsive Dashboard and Analyze pages | `VERIFIED` | **VERIFIED** (2026-12-13): cohesive Dark Precision Studio redesign across `index.css`, `DashboardLayout.jsx`, `DashboardHome.jsx`, `Analyze.jsx`, `ScoreBreakdownCard.jsx`, `Jobs.jsx`, `JobCard.jsx`, `History.jsx`, `ResumeHistoryTable.jsx`, `ScoreTrendChart.jsx`, `Login.jsx`, and `Register.jsx`; `client` ESLint (`0` errors) and Vite production build (`25.00s`) pass. Interactive Chrome walkthrough remains `BLOCKED` alongside `P1-01` (`DevToolsActivePort` missing). |
| P3-05 | Add downloadable PDF analysis reports | `VERIFIED` | **VERIFIED** (2026-12-13): zero-dependency pure-JS PDF 1.4 generator (`utils/pdfReportGenerator.js`) streamed in-memory via owner-scoped `GET /api/resumes/:id/report` (no leftover temp files) with download controls in `ScoreBreakdownCard.jsx` & `ResumeHistoryTable.jsx` (`tests/jdAndExplainableScore.test.js`, `tests/phase3Flows.integration.test.js` cross-user `404`). |
| P3-06 | Improve job recommendations | `VERIFIED` | **VERIFIED** (2026-12-13): shared `skillResolver` + Option S2 filtering (`evaluationStatus`, `minScore`, `role`, `skill`, `experience`, `location`) and explainable `matchReason` implemented in `utils/recommendJobs.js`, `controllers/jobController.js`, and 3-tab `Jobs.jsx` (`Recommended Roles`, `Live Market Search`, `Saved Jobs`) (`tests/phase3Flows.integration.test.js`). |
| P3-07 | Add analysis history comparison | `VERIFIED` | **VERIFIED** (2026-12-13): owner-scoped `GET /api/resumes/compare?baseId=&targetId=` (`services/comparisonService.js`) computes score delta, structure delta, newly acquired skills, resolved gaps, and cross-role warning without altering historical scores, integrated into `History.jsx` (`tests/phase3Flows.integration.test.js`). |

## Phase 4 — Make it interview-ready (P3)

**Goal:** Demonstrable, documented and operationally credible project.

| ID | Task | Status | Acceptance criteria |
|---|---|---|---|
| P4-01 | Deploy complete application | `BLOCKED` | **PARTIAL / BLOCKED** (2026-12-13): Free-tier deployment templates (`render.yaml`, `client/vercel.json`, `.env.example` `CORS_ORIGIN`), health probes (`/api/health`, `/api/ready`), and runbook + rollback instructions (`docs/DEPLOYMENT.md`) are **VERIFIED** (`tests/phase4DocsAndOpenApi.test.js`). Live external cloud publish is **BLOCKED** awaiting MongoDB Atlas M0 setup, Render/Vercel provider credentials, and explicit owner authorization (zero external spend/accounts created). |
| P4-02 | Create architecture diagram | `VERIFIED` | **VERIFIED** (2026-12-13): `docs/ARCHITECTURE.md` documents the verified modular monolith trust boundaries, `/api/analyze` sequence diagram (including immediate pre-LLM PDF unlink & degraded fallback), and synchronous benchmark rationale (`ADR-015`). |
| P4-03 | Write API documentation with Swagger/OpenAPI | `VERIFIED` | **VERIFIED** (2026-12-13): Complete OpenAPI 3.0.3 spec in `docs/openapi.json` served dynamically at `GET /api/docs/openapi.json` and `GET /api/docs` (`routes/docsRoutes.js`), covering auth, errors, parameters, and schemas for all live endpoints (`tests/phase4DocsAndOpenApi.test.js`). |
| P4-04 | Document database design and API flows | `VERIFIED` | **VERIFIED** (2026-12-13): `docs/TECHNICAL_DOCS.md` documents collections, compound `IXSCAN` indexes, BOLA/IDOR ownership model, PDF upload/unlink lifecycle, Option S2/JD/recommendation formulas, Gemini retry/degradation handling, structured logging, and CI. |
| P4-05 | Document technical decisions and trade-offs | `VERIFIED` | **VERIFIED** (2026-12-27): `DECISIONS.md` records `ADR-001` through `ADR-021` covering Option S2, catalogue consolidation, isolated `os.tmpdir()` uploads, `node:test`, modular monolith + API protection, `IXSCAN` indexes, synchronous vs BullMQ benchmark (`ADR-015`), pure-JS PDF export (`ADR-016`), OpenAPI/split deployment (`ADR-017`), Groq history (`ADR-018`), readiness/live market consensus (`ADR-019`), privacy-first separation (`ADR-020`), and consent-gated Groq coaching with PII sanitization (`ADR-021`). |
| P4-06 | Create demonstration video | `PARTIAL` | **PARTIAL** (2026-12-13): Complete synthetic walkthrough script prepared in `docs/DEMO_SCRIPT.md` covering registration through history comparison and honest limitations. Live Chrome UI recording awaits host `DevToolsActivePort` / manual browser launch alongside `P1-01`. |
| P4-07 | Write detailed project README | `VERIFIED` | **VERIFIED** (2026-12-13): `README.md` documents project overview, verified Phase 1–4 features, stack versions, architecture, local setup, env vars (`CORS_ORIGIN`, `UPLOAD_TEMP_DIR`, `VITE_API_URL`), OpenAPI docs, `node --test` / integration / lint / build commands, GitHub CI, deployment runbook, and honest limitations (noting pending browser screenshots). |

## Work order and status summary

1. **Phase 1 (`P1-01`–`P1-07`):** `P1-02`–`P1-07` `VERIFIED` (`40ce019`); `P1-01` HTTP/MongoDB/Gemini E2E `VERIFIED`, interactive Chrome walkthrough `BLOCKED` on host `DevToolsActivePort` (`IN_REVIEW`).
2. **Phase 2 (`P2-01`–`P2-07`):** `P2-01`–`P2-07` `VERIFIED` (`5a9ac4e`).
3. **Phase 3 (`P3-01`–`P3-07`):** `P3-01`–`P3-07` `VERIFIED` (`6463bdd`; UI browser capture inherits host Chrome `DevToolsActivePort` blocker).
4. **Phase 4 (`P4-01`–`P4-07`):** `P4-02`, `P4-03`, `P4-04`, `P4-05`, `P4-07` `VERIFIED`; `P4-01` live cloud publish `BLOCKED` on provider credentials/authorization (templates/runbook `VERIFIED`); `P4-06` demo script `VERIFIED`, video recording `PARTIAL` awaiting browser capture.

## Task completion policy

A task may be marked `DONE-REPORTED` only when its acceptance criteria and required tests have evidence. If manual verification, live-provider checks, security tests or production validation remain, use `IN_REVIEW` or `PARTIAL` and name the gap.
