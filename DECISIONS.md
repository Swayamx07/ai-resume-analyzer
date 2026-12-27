# Architecture Decision Log — Resume Analyzer

> Record accepted decisions and material proposals here. Do not turn a proposal into an accepted decision without explicit user approval. Add new entries rather than silently rewriting history.

## ADR-001 — Keep ATS numerical scoring deterministic

- **Status:** ACCEPTED (reported implementation)
- **Context:** LLM-generated numerical scores are difficult to reproduce and explain. Skill matching needs predictable behavior and testable edge cases.
- **Decision:** Calculate the numeric skill-match score with deterministic code. Gemini may generate narrative explanations and career feedback, but must not determine or override the numeric score.
- **Consequences:** Scoring logic requires strong curated requirements, canonical skill names, transparent denominators and regression tests.

## ADR-002 — Use Google Gemini as the current development LLM provider *(Superseded by ADR-018)*

- **Status:** SUPERSEDED by `ADR-018` (2026-12-20); previously active during Phases 1–4 development
- **Context:** The previous Groq model/key path failed; a Gemini API smoke test succeeded with `gemini-3.6-flash`.
- **Decision:** The backend uses the Google Gen AI SDK (`@google/genai`) with environment configuration `GEMINI_API_KEY` and `GEMINI_MODEL`.
- **Consequences / caveats:** Free-tier quotas and availability can change. The free tier is not an uptime guarantee or a production privacy guarantee. Re-check current provider terms, quotas, retention/data-use settings and budget before accepting real customer data. Never expose the key in frontend code or logs.

## ADR-003 — Use the supplied CSV as the job-role source dataset

- **Status:** ACCEPTED
- **Context:** The user supplied `IT_Job_Roles_Skills.csv` with job titles, descriptions, skills and certifications.
- **Decision:** Use this dataset as the source for the current job-role catalogue unless the user explicitly approves another source.
- **Consequences:** Preserve source row provenance. Do not invent requirements. Certifications remain separate from technical skill scoring. The CSV does not define a separate optional-skills column, so optional skills remain empty unless the dataset is formally extended.

## ADR-004 — Consolidate to one selectable role per normalized title

- **Status:** ACCEPTED and REPORTED IMPLEMENTED
- **Context:** Capitalization variants and repeated titles created confusing duplicate dropdown options. Some rows with the same normalized title contained different skill lists.
- **Decision:** Create one canonical selectable role per normalized title; combine the unique skills from its source rows; preserve source rows/titles/descriptions for provenance; do not merge genuinely different role titles or explicitly different seniority levels merely because they look similar.
- **Reported implementation:** 493 CSV rows became 351 consolidated JobRole records; examples include one Full Stack Developer with source rows `[101, 275]` and 15 unique skill entries.
- **Consequences:** The consolidated requirements represent a dataset-derived role profile, not necessarily every employer's vacancy. Actual job-description-based analysis remains a planned feature.

## ADR-005 — Preserve verified aliases, reject broad category auto-matching

- **Status:** ACCEPTED and REPORTED IMPLEMENTED
- **Context:** The extractor emits canonical display names while older role data used alternate spellings; broad category inference previously inflated scores.
- **Decision:** Use a shared skill resolver for verified aliases (for example, `NodeJS` → `Node.js`, `Express` → `Express.js`, `HTML5` → `HTML`, `CSS3` → `CSS`, `REST APIs` → `REST API`). Do not automatically equate related but distinct technologies or mark generic categories as matched based on loose implication.
- **Consequences:** Generic requirements require data review and cannot silently inflate ATS scores.

## ADR-006 — Use S2 concrete-only scoring denominator with explicit partial status

- **Status:** ACCEPTED and REPORTED IMPLEMENTED
- **Context:** Some CSV rows contain generic/unverifiable phrases. Counting them in the denominator penalizes candidates for requirements the system cannot evaluate; auto-matching them creates false confidence.
- **Decision:** Calculate verified skill coverage over concrete, verifiable requirements only. Preserve generic requirements and report their count. If there are no verifiable requirements, return a review-needed status rather than a percentage. If some requirements are excluded, label the result as a verified-skills/partial evaluation rather than an unqualified ATS score.
- **Consequences:** A 100% result means 100% of the verifiable skill set matched, not that a candidate meets every aspect of a vacancy. This limitation must be visible in the UI and documentation.

## ADR-007 — Keep certifications separate from ATS skill scoring

- **Status:** ACCEPTED and REPORTED IMPLEMENTED
- **Decision:** CSV certifications are stored separately and are not silently converted into optional skills or scored as technical skill requirements.
- **Reason:** The source dataset has a Certifications column but no explicit optional-skills column.

## ADR-008 — Preserve historical analysis and role provenance

- **Status:** ACCEPTED and REPORTED IMPLEMENTED
- **Decision:** Keep historical `Resume.role`, scores, detected/missing skills, AI feedback and timestamps. Add role identity/provenance fields to historical records without silently recalculating old analysis results.
- **Reported implementation:** 99 historical Resume documents were backfilled with consolidated role provenance; the user clarified that these 99 records are their own analysis history, not 99 customers.
- **Caveat:** Where old records stored only a title, mapping to a consolidated role is inferred; it does not prove which exact source CSV row was originally selected.

## ADR-009 — Require backups, idempotency and explicit approval for database migrations

- **Status:** ACCEPTED
- **Decision:** Before destructive or data-changing migrations, verify backups, record pre/post counts, inspect references, provide rollback steps and obtain explicit approval. Prefer additive/idempotent upserts. Test reruns for duplicate creation.
- **Reported migration evidence:** Prior consolidation report describes pre-migration backups, preserved 351 JobRole IDs, a second idempotent import, and unchanged Resume/User/SavedJob counts. Rollback execution itself has not been reported as tested.

## ADR-010 — Use workspace-level agent governance files

- **Status:** ACCEPTED
- **Decision:** Maintain `AGENTS.md` as persistent repository rules, `PROJECT_STATE.md` as the current evidence-labelled snapshot, `ROADMAP.md` as the task plan, and this file as the decision log. Reusable procedures live as Agent Skills under `.agents/skills/`.
- **Reason:** Reduce repeated prompting and context drift while keeping current state, plan, rules and architectural rationale distinct.

## ADR-011 — Isolate PDF temp uploads in OS temp storage and unlink pre-LLM

- **Status:** ACCEPTED and VERIFIED (`P1-03`)
- **Context:** Keeping temporary uploaded resumes inside workspace `uploads/` during 30s+ LLM requests risked disk accumulation and accidental exposure.
- **Decision:** Store Multer temp uploads in an isolated OS temp directory (`os.tmpdir()/ai-resume-analyzer-uploads`, configurable via `UPLOAD_TEMP_DIR`) with purely cryptographic filenames, enforce byte-0 `%PDF-x.y` headers, 20-page / 5 MB / 200k-char / 10s-timeout limits, and await `safeUnlink` immediately after text extraction before calling Gemini.
- **Consequences:** Temp PDFs exist on disk only for milliseconds during extraction and never reside in web-served paths.

## ADR-012 — Use Node built-in `node:test` with isolated test DBs and mocked Gemini

- **Status:** ACCEPTED and VERIFIED (`P1-02`–`P1-07`)
- **Context:** The owner's live `ai-resume-analyzer` MongoDB holds 99 personal `Resume` records and free-tier Gemini calls must avoid unnecessary quota spend.
- **Decision:** Use Node's native `node:test` + `node:assert` runner (`npm test` / `npm run test:integration`) without adding third-party test frameworks, running integration suites strictly against isolated `ai-resume-analyzer-test-*` databases and mocked Gemini clients.
- **Consequences:** Zero extra dependencies, zero owner-data risk, and zero API spend during CI/regression runs.

## ADR-013 — Modular monolith layers and zero-dependency API protection

- **Status:** ACCEPTED and VERIFIED (`P2-01`, `P2-04`, `P2-06`)
- **Context:** Keeping business logic inside `index.js` prevented unit/integration reuse and left endpoints unprotected against payload/rate abuse and missing observability.
- **Decision:** Separate `routes/`, `controllers/`, `services/`, and `repositories/` inside a modular monolith while adding `helmet()`, strict CORS, `256kb` body limits, in-memory sliding-window rate limiting (`middleware/rateLimit.js`), `X-Request-Id` context, redacting JSON logging (`utils/logger.js`), and `/api/health` + `/api/ready`.
- **Consequences:** Preserves all existing endpoints/contracts while enabling independent layer testing and clean CI execution; multi-instance deployments would later swap the in-memory rate store for Redis if horizontally scaled.

## ADR-014 — Compound MongoDB indexes justified by explain plans

- **Status:** ACCEPTED and VERIFIED (`P2-05`)
- **Context:** History, recommendations, and saved-job queries filter by `user` and sort by `createdAt: -1` (or look up `{ user, link }`).
- **Decision:** Add compound indexes `{ user: 1, createdAt: -1 }` on `Resume` and `{ user: 1, createdAt: -1 }` + `{ user: 1, link: 1 }` on `SavedJob`, plus optional `?page=&limit=` pagination that preserves unpaginated array compatibility when omitted.
- **Consequences:** Verified `IXSCAN` plans (`totalDocsExamined === nReturned`) with minimal write overhead on low-frequency saves.

## ADR-015 — Keep synchronous `/api/analyze` pipeline rather than adding Redis/BullMQ now

- **Status:** ACCEPTED and VERIFIED (`P3-03`)
- **Context:** `P3-03` requires measuring synchronous pipeline latency and concurrency before introducing background infrastructure (`"Do not add Redis/BullMQ solely as a portfolio decoration"`).
- **Decision:** Keep synchronous request processing for PDF extraction + skill extraction + Option S2 scoring + Gemini feedback + MongoDB persistence, guarded by bounded Gemini timeouts (`25s` request / `45s` total), instant pre-Gemini PDF temp unlinking (`ADR-011`), and graceful degraded-mode persistence. Defer Redis/BullMQ until multi-user/high-concurrency queue needs arise in deployed hosting.
- **Measured Evidence:** `scripts/benchmarkSyncPipeline.js` (isolated `ai-resume-analyzer-bench` DB, mocked 0ms AI): local PDF + skill + Option S2 + MongoDB pipeline completes in `30.5 ms` min / `56 ms` avg / `219.8 ms` max across 10 sequential requests and `128.6 ms` total across 5 concurrent requests; total end-to-end RTT (`33,941 ms` measured live) is dominated almost exclusively by external Gemini generation, and `redis-server` is not installed locally (`Get-Command redis-server` exit `1`).
- **Consequences:** Zero extra Redis/worker operational complexity, zero polling latency for fast deterministic failures, and zero silent data loss when Gemini times out; documented upgrade path to BullMQ/Redis for horizontal production scale.

## ADR-016 — Zero-dependency pure-JS PDF 1.4 export and deterministic JD parser

- **Status:** ACCEPTED and VERIFIED (`P3-01`, `P3-05`)
- **Context:** Custom vacancy analysis (`P3-01`) and downloadable ATS PDF reports (`P3-05`) require predictable parsing and per-user document generation without bloating dependencies or running headless Chromium.
- **Decision:** Implement `utils/jdAnalyzer.js` over the shared canonical `skillResolver` (strictly distinguishing required vs preferred skills without inventing absent requirements) and implement `utils/pdfReportGenerator.js` as a zero-dependency multi-page PDF 1.4 buffer generator streamed on demand by owner-scoped `GET /api/resumes/:id/report` (`Content-Disposition: attachment`).
- **Consequences:** Zero orphaned report temp files on disk (pure in-memory `Buffer` streamed directly after ownership verification), zero native binary dependencies, and strict consistency between JD evaluation, Option S2 role evaluation, and recommendations.

## ADR-017 — Zero-dependency OpenAPI 3.0.3 endpoint and free-tier static+API split deployment

- **Status:** ACCEPTED for documentation & deployment configuration (`P4-01`, `P4-03`, `P4-05`); live external deploy **BLOCKED** pending cloud provider/billing authorization
- **Context:** Providing live API documentation and deployment configuration must avoid unnecessary heavy packages, external CDN script CSP risks under `helmet()`, and paid hosting tiers (`Part 9`).
- **Decision:** Maintain canonical schema in `docs/openapi.json` served via `routes/docsRoutes.js` (`GET /api/docs/openapi.json` and zero-CDN semantic HTML `GET /api/docs`), and prepare split free-tier deployment templates (`render.yaml` for Express backend with ephemeral temp cleanup + health check, `client/vercel.json` for Vite SPA rewrites, and `docs/DEPLOYMENT.md` for MongoDB Atlas M0 + CORS configuration).
- **Consequences:** OpenAPI specification stays validated by automated unit tests (`tests/phase4DocsAndOpenApi.test.js`), works completely offline/under strict CSP, and incurs zero external cost while live publishing awaits explicit cloud credentials.

## ADR-018 — Switch AI qualitative feedback provider from Gemini to Groq *(Superseded by ADR-020)*

- **Status:** SUPERSEDED by `ADR-020` (2026-12-27); previously used during initial post-Gemini transition
- **Context:** User requested switching from `GEMINI_API_KEY` (`@google/genai`) to Groq for qualitative resume feedback (`GROQ_API_KEY` / `GROQ_MODEL`).
- **Decision:** Replace the `@google/genai` client in `utils/aiFeedback.js` with a zero-dependency Groq Chat Completions client over native Node `fetch` targeting `https://api.groq.com/openai/v1/chat/completions` (`GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b`, `response_format: { type: "json_object" }`), strip any `<think>` reasoning wrappers before parsing JSON, remove `@google/genai`, scrub `gsk_` secrets in both `aiFeedback.js` and `utils/logger.js`, rename metrics cleanly to `ai` in `utils/metrics.js`, and replace `test-gemini.mjs` with `test-groq.mjs`.
- **Consequences:** Zero external AI SDK dependency bloat (`npm ci` lockfile kept synced), identical downstream contract (`summary`, `strengths`, `missingSkills`, `suggestions`, `careerAdvice`), deterministic Option S2 scores untouched, and `response_format: { type: "json_object" }` guarantees valid JSON across Groq models while `parseAndValidateFeedback()` enforces strict field presence. Free-tier rate limits (`429`) remain fail-fast and require no paid plan.

## ADR-019 — Add No-JD General Readiness Audit, Live Market Consensus Fallback, and Composite Scoring

- **Status:** ACCEPTED and VERIFIED (2026-12-21)
- **Context:** Pure Option S2 keyword match scores (`matchScore`) hit `100%` on tiny 2–4 skill CSV roles even when a resume lacked an Experience section or quantified metrics, while `155 / 351` `NEEDS_REVIEW` CSV roles returned zero numeric score and No-JD uploads were unsupported.
- **Decision:**
  1. Introduce `utils/resumeQualityScorer.js` (`calculateResumeReadiness` across Structure & Contact `25`, Quantifiable Impact `25`, Tech Depth & Proof `30`, and Weighted Role Fit `20`) supporting a dedicated `general_audit` mode when no JD/role is provided.
  2. Harden `utils/resumeSectionAnalyzer.js` (word boundaries eliminating `"international"`/`"internet"` false positives on `"intern"`) and `utils/skillExtractor.js` (canonicalizing `HTML5`->`HTML`, `CSS3`->`CSS`, guarding bare `"ui"`, `"ux"`, `"cn"`, `"ai"`, `"ml"`, `"api"`).
  3. Add `utils/liveMarketRoles.js` (6h TTL-cached consensus extractor across Adzuna / Remotive / Arbeitnow `description` payloads, skipped cleanly in offline tests unless `fetcher` is injected) so `NEEDS_REVIEW` roles or free-text market titles evaluate against real live postings without static CSV bloat.
  4. Preserve existing `matchScore` Option S2 API contracts (`ADR-006`) while surfacing `compositeScore` (`computeCompositeAtsScore`) and confidence-weighted ordering in `utils/recommendJobs.js` (stopping trivial `2/2` roles from outranking `11/12` full-stack matches).
- **Consequences:** Candidates always receive an explainable, realistic numeric score even with zero JD or review-flagged roles, existing regression contracts and historical records remain untouched, and false positives on prose/tiny roles are eliminated.

## ADR-020 — Enforce Privacy-First Local Coaching, Remove External AI Calls & Separate Scoring Dimensions *(Coaching policy updated by ADR-021)*

- **Status:** ACCEPTED and VERIFIED (2026-12-27; external AI policy superseded cleanly by `ADR-021`, while derived-only persistence, 3-tier skills, and 4-dimension scoring remain preserved)
- **Context:** Sending candidate resume text to external free-tier LLM APIs (`api.groq.com`) creates PII/privacy exposure, quota failures (`429`/`503`), and retry duplication bugs. Meanwhile, conflating skill checklist percentages with overall resume quality and misusing labels such as `"verified skills"` or `"Live benchmark"` on unverified CSV roles or keyword matches misled users.
- **Decision:**
  1. **Zero External AI Transmission & Derived-Only Persistence:** Permanently disable external Groq calls in `utils/aiFeedback.js` and `services/analysisService.js`, replacing them with deterministic local rule-based coaching in `utils/localCoachingEngine.js`. Temp PDFs remain isolated in `os.tmpdir()` and are deleted immediately post-extraction; `Resume` schema strips prohibited raw-text/PII properties and records `privacyGuarantee` flags while a guarded `scripts/migratePrivacyAudit.js` supports dry-run legacy auditing.
  2. **3-Tier Skill Classification (`utils/skillClassification.js`):** Separate `Detected Skills`, `Evidence-Backed Skills` (supported in project/experience context with strict word boundaries for `C`/`R`/`Go`), and `Independently Verified Skills` (`[]` unless an external assessment/credential validator exists).
  3. **Separated 4-Dimension Scoring & Month-Year Experience Extraction:** Report `Role Match Score`, `Resume Quality Score`, `Evidence Strength Score`, and `General Career Readiness Score` separately alongside transparent `scoreExplanation` factors, an independent-assessment disclaimer, and month-year/internship/non-overlapping span extraction in `utils/resumeSectionAnalyzer.js`.
  4. **Honest Role Availability & Re-Coaching In-Place:** Sort catalog roles alphabetically in `repositories/jobRoleRepository.js` with `"Skills available"`, `"Partial role data"`, and `"Benchmark unavailable"` states (removing `"Live benchmark"` and `"verified"` labels cleanly), surface `"Live market data"` / `"No live data"` with retrieval timestamps in `liveMarketRoles.js` & `jobService.js` (with 30-min cache + strict `http`/`https` link validation), replace duplicate-uploading Retry AI with idempotent `POST /api/resumes/:id/refresh-coaching`, and code-split the React/Vite SPA under a strict CSP header.
- **Consequences:** Resumes stay strictly local and private, scores are 100% deterministic and explainable with zero external AI spend, legacy 99/110 DB history stays intact pending explicit owner migration approval, and Vite's main initial bundle drops by >75% cleanly under strict CSP.

## ADR-021 — Restore Consent-Gated Groq LLM Coaching on PII-Scrubbed Context Without Compromising Derived-Only Privacy

- **Status:** ACCEPTED and VERIFIED (2026-12-27, extends `ADR-020`)
- **Context:** While local deterministic coaching protects raw resumes cleanly, owners wanted personalized qualitative feedback powered by Groq AI (`GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-20b`) without reverting `ADR-020` gains (zero PDF/raw-text persistence, deterministic 4-dimension ATS scores, 3-tier skill evidence, honest role benchmarks, CSP/bundle split).
- **Decision:**
  1. **Consent Gate & Honest Disclosure:** External Groq calls occur **only** when `aiConsent` is explicitly true. Users declining consent receive identical deterministic ATS scores plus 8-category local coaching (`utils/localCoachingEngine.js`). UI explicitly states scrubbed third-party processing is **not anonymous**.
  2. **Dedicated Multi-Layer Sanitizer (`utils/resumeSanitizer.js`):** Discards header/contact blocks completely; strips emails, phones, URLs/social handles, street addresses, demographics, dates, institutions, and employer names using structural + contextual checks; extracts header name/phone/email tokens and executes `verifySanitizedPayloadSafety(...)` across the serialized payload; blocks outbound calls (`SANITIZATION_BLOCKED`) whenever identifiers remain.
  3. **Groq 8-Category Schema & Anti-Hallucination Guardrails (`utils/aiFeedback.js`):** Validates structured JSON containing `summary`, `strengths`, `weaknesses`, `projectImprovements`, `experienceImprovements`, `atsImprovements`, `suggestions`, and `careerAdvice`; strips HTML/XSS; removes hallucinated skills from `strengths` not present in `detectedSkills`; clarifies keyword-padding notes; flags conflicting score percentages (`validationFlags`); enforces timeouts (`25s`/`45s`), bounded retries, secret redaction, and safe automatic local fallback.
  4. **In-Place Retry & Derived-Only DB Persistence (`models/Resume.js`, `services/analysisService.js`):** Store only coaching outputs and telemetry metadata (`aiConsentGiven`, `aiProvider`, `aiModel`, `aiGeneratedAt`, `aiProcessingStatus`, `aiStatusDetail`) alongside derived metrics (`pre("validate")` also strips raw prompts/sanitized documents). `POST /api/resumes/:id/refresh-coaching` regenerates Groq feedback in-place using persisted derived context only—never re-uploading PDFs or creating duplicate records.
- **Consequences:** Restores rich, personalized Groq feedback cleanly over HTTPS with live-verified model `openai/gpt-oss-20b`, preserves full `ADR-020` deterministic scoring and derived-only privacy boundaries, and keeps free-tier outages transparent via automatic local fallback.

## Open decisions

1. **Legacy DB Privacy Metadata Migration:** `scripts/migratePrivacyAudit.js` ran in `--dry-run` (`0` forbidden raw text fields found across `110` resumes; `110` missing `privacyGuarantee` additive metadata). Execution with `--apply --confirm-privacy-migration` awaits explicit owner approval after fresh backup.
2. **Actual job-description evaluation model:** ACCEPTED (`ADR-016`, `utils/jdAnalyzer.js`, `P3-01`).
3. **Background processing:** DECIDED — keep synchronous bounded pipeline until live multi-tenant load requires Redis/BullMQ (`ADR-015`, `P3-03`).
4. **Production hosting and storage:** TEMPLATES PREPARED (`render.yaml`, `client/vercel.json`, `docs/DEPLOYMENT.md`); LIVE PUBLISH BLOCKED pending explicit owner cloud account provisioning & authorization (`P4-01`).
5. **Data-review policy for generic CSV requirements:** OPEN beyond Phase 1 Priority audit (`docs/ROLE_DATA_AUDIT.md`). Do not invent missing skills; record provenance for any approved enrichment.
