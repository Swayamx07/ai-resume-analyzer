# Technical Documentation — AI Resume Analyzer

## 1. Backend Modular Monolith Architecture (`P2-01`)

The Node.js / Express 5 backend (`index.js` exporting `createApp(options)` + default `app`) separates transport, business orchestration, persistence, and domain utilities:

| Directory | Responsibility | Files |
|---|---|---|
| `routes/` | HTTP paths, middleware wiring, Multer multipart guards | `authRoutes.js`, `resumeRoutes.js`, `jobRoutes.js`, `recommendationRoutes.js`, `jobFetcher.js`, `savedJobs.js`, `healthRoutes.js`, `docsRoutes.js` |
| `controllers/` | Request parsing, `ObjectId` boundary validation, HTTP status translation | `authController.js`, `analyzeController.js`, `jobController.js`, `savedJobController.js` |
| `services/` | Multi-step workflows combining domain logic, repositories, and external APIs | `analysisService.js`, `comparisonService.js`, `jobService.js`, `savedJobService.js` |
| `repositories/` | Mongoose query isolation, projections, pagination, ownership filters | `jobRoleRepository.js`, `resumeRepository.js`, `savedJobRepository.js` |
| `models/` | Mongoose schemas & measured compound indexes | `User.js`, `JobRole.js`, `Resume.js`, `SavedJob.js` |
| `middleware/` | Security, identity extraction, rate limits, request tracing, safe errors | `authMiddleware.js`, `rateLimit.js`, `requestContext.js`, `errorMiddleware.js` |
| `utils/` | Pure domain engines, PDF handling, logging, metrics | `pdfParser.js`, `skillExtractor.js`, `skillResolver.js`, `calculateScore.js`, `jdAnalyzer.js`, `recommendJobs.js`, `resumeSectionAnalyzer.js`, `pdfReportGenerator.js`, `aiFeedback.js`, `jobRoleNormalizer.js`, `logger.js`, `metrics.js` |

---

## 2. Database Design & Indexing (`models/`, `P2-05`)

### Collections

1. **`users` (`User.js`):**
   - `name` (`String`), `email` (`String`, lowercase normalized, unique index), `password` (`bcrypt` hash cost 10), `timestamps`.
2. **`jobroles` (`JobRole.js`):**
   - Consolidated from 493 rows in `IT_Job_Roles_Skills.csv` into **351** unique documents (`roleKey` unique index).
   - Fields: `roleKey`, `title`, `displayTitle`, `normalizedTitle`, `sourceRows[]`, `sourceTitles[]`, `sourceDescriptions[]`, `requiredSkills[]`, `mergedRequiredSkills[]`, `optionalSkills[]` (`[]` by default per CSV provenance), `certifications[]`, `verifiableSkillCount`, `unverifiableRequirements[]`, `needsDataReview`, `canReliablyEvaluate`, `description`, `level`, `salaryRange`.
3. **`resumes` (`Resume.js`):**
   - Compound index `{ user: 1, createdAt: -1 }` verified with MongoDB `explain("executionStats")` to produce `IXSCAN` where `totalDocsExamined === nReturned` for history and recommendation lookups (`tests/mongoOptimization.test.js`).
   - Supports both `"role_template"` (`roleId`, `roleKey`, `roleSourceRows`, `roleResolutionMethod`, `legacyRoleInferred`) and `"job_description"` (`targetDescription`, `jdExtractionVersion`, `jdDetails`).
   - Stores immutable historical metrics: `matchScore`, `scoreDisplay`, `evaluationStatus`, `verifiableSkillCount`, `matchedVerifiableCount`, `totalRequirementsCount`, `unverifiableCount`, `needsDataReview`, `canReliablyEvaluate`, `unverifiableRequirements`, `matchedSkills`, `missingSkills`, `matchedOptionalSkills`, `missingOptionalSkills`, `scoreFormulaExplanation`, `detectedSkills`, `certifications`, `aiFeedback`, `structureScore`, `sectionDetails`, `recommendedJobs`, `timestamps`.
4. **`savedjobs` (`SavedJob.js`):**
   - Compound indexes: `{ user: 1, createdAt: -1 }` and `{ user: 1, link: 1 }` for paginated list views and duplicate bookmark checks scoped by owner.

### Historical Preservation Guarantee (`ADR-008`)

`POST /api/analyze` always appends a new `Resume` document. Backfill migration (`scripts/backfillResumeRoleProvenance.js`) added role identity provenance strictly without modifying historical `matchScore`, `detectedSkills`, `missingSkills`, `aiFeedback`, or `createdAt`. Comparison (`GET /api/resumes/compare`) calculates diffs over preserved snapshots without recalculating legacy scores.

---

## 3. Resume Upload Security & Processing Pipeline (`P1-03`)

1. **Multer Isolation (`config/multer.js`):**
   - Target directory defaults to `path.join(os.tmpdir(), "ai-resume-analyzer-uploads")` (overridable via `UPLOAD_TEMP_DIR` in tests/containers), never inside static workspace folders.
   - Filenames are purely cryptographic (`${Date.now()}-${16 random bytes hex}.pdf`); raw filenames with `\0`, `/`, `\`, `.`, or `..` are rejected.
   - Limits: single file (`files: 1`), `5 MB` max (`413 LIMIT_FILE_SIZE`), `.pdf` extension + `application/pdf` / `application/x-pdf` MIME filter.
2. **Parser Validation (`utils/pdfParser.js`):**
   - Strict byte-0 signature check (`/^\x25PDF-\d\.\d/` or `/^%PDF-\d\.\d/`), blocking polyglot files where `%PDF-` is embedded after image/script headers.
   - `pdf-parse` (`PDFParse`) page metadata via `getInfo()` rejects `> 20` pages before rendering full page text.
   - Enforces `10s` extraction timeout (`Promise.race`) and `200,000` extracted character ceiling.
3. **Zero-Residue Lifecycle:**
   - `services/analysisService.js` validates role existence *before* heavy parsing if possible, unlinks temp files inside a `finally` / pre-LLM step **immediately** after text extraction (never waiting up to 45s for external AI calls), and generates PDF downloads (`utils/pdfReportGenerator.js`) purely in memory as a `Buffer`.

---

## 4. Deterministic Skill & ATS Engine (`P1-04`, `P1-05`, `P3-01`, `P3-02`, `P3-06`)

- **Extractor (`utils/skillExtractor.js`, `data/skillsMap.js`):** Contextual alias extraction ensuring distinct technologies never collide (e.g., `"Java"` vs `"JavaScript"`, `"MySQL"` vs `"PostgreSQL"`, `"Node.js"` no longer falsely matches `"JavaScript"` after boundary hardening in `P2-07`).
- **Canonical Resolver (`utils/skillResolver.js`):** Shared normalization table mapping aliases (`NodeJS` -> `Node.js`, `RESTful Services` -> `REST API`, `Natural Language Processing` -> `NLP`) while keeping broad/generic phrases flagged as unverifiable.
- **Option S2 Formula (`utils/calculateScore.js`):**
  - Verifiable coverage = `round((matchedVerifiable / verifiableRequired) * 100)`.
  - Optional skills bonus (used in JD preferred skills when defined) fills up to `25%` of the remaining headroom: `baseScore + round(((100 - baseScore) * 0.25) * (matchedOptional / verifiableOptional))`.
  - If zero verifiable required skills exist -> `evaluationStatus: "NEEDS_REVIEW"`, `matchScore: null`, `"Requirements need review"`.
  - If generic unverifiable requirements exist alongside verifiable ones -> `"PARTIAL_EVALUATION"`, `"<score>% (Verified skills only)"`.
- **Custom JD Parser (`utils/jdAnalyzer.js`):** Splits pasted job descriptions into `Required` vs `Preferred` blocks (including inline `Preferred: ...` headings), extracts verifiable skills, experience patterns (`3+ years`), education patterns (`Bachelor's`, `B.Tech`, `M.S.`), keywords, and unverifiable lines without inventing absent requirements.
- **Recommendation Engine (`utils/recommendJobs.js`):** Delegates directly to `calculateScore` + `skillResolver`, filters out `NEEDS_REVIEW` roles, supports `role`, `skill`, `minScore`, `evaluationStatus`, `experience`, and `location` filters, and computes explainable `matchReason` explanations.

---

## 5. Groq AI Integration & Resilience (`P1-06`, `P2-07`, `ADR-018`)

`utils/aiFeedback.js` calls the Groq Chat Completions API via zero-dependency native `fetch`:
- Default model: `openai/gpt-oss-120b` (`GROQ_MODEL`, using `response_format: { type: "json_object" }` and `<think>` block stripping).
- `25,000 ms` per-attempt timeout enforced with `AbortController` + `Promise.race`, nested inside a `45,000 ms` total pipeline budget.
- Up to `2` retries with exponential backoff + jitter strictly for transient `503` / `504` / timeout errors.
- Instant fail-fast (zero wasted retries) on `401`, `403`, `404` (invalid/deprecated model), `429` (rate limit/quota), or malformed JSON schema responses, redacting credentials from logs.
- On failure, `analysisService.js` persists the deterministic ATS score and returns `aiFeedback: null` alongside a safe user-facing `aiError` object so the frontend offers an explicit Retry workflow without blocking core analysis.

---

## 6. Security Model, Observability & CI (`P1-02`, `P2-03`, `P2-04`, `P2-06`)

- **Authentication & Authorization:** `authController` enforces type/length checks and normalized email lookup (`409` on duplicate). `authMiddleware.protect` verifies JWT signatures and validates `mongoose.Types.ObjectId.isValid(decoded.id)`. Every private query scopes strictly by `{ _id, user: userId }` returning `400` on malformed ObjectIds and `404` on non-owned documents (preventing BOLA/IDOR enumeration).
- **API Edge Protection:** `helmet()`, strict `CORS_ORIGIN` check in production, `256kb` JSON/urlencoded limits (`413`), sliding-window rate limiters (`120/min` global `/api`, `25/15m` `/api/auth`, `30/15m` `/api/analyze` emitting `429` + `Retry-After`), and centralized `errorHandler` sanitizing `5xx` internals.
- **Observability:** `requestContext` assigns `X-Request-Id`; `utils/logger.js` outputs single-line structured JSON while recursively redacting `password`, `token`, `authorization`, `api_key`, `gsk_...`, `jwt_secret`, `resumeText`, and `rawText`; `/api/health` and `/api/ready` expose live readiness and PDF/AI/DB latency metrics.
- **CI/CD:** `.github/workflows/ci.yml` executes `npm run lint`, `npm --prefix client run lint`, `npm test` (unit), `npm run test:integration` (against ephemeral `mongo:7`), and `npm --prefix client run build` on every push and pull request.
