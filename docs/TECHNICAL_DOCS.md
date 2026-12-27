# Technical Documentation — Privacy-First & Consent-Gated Groq ATS Resume Analyzer

## 1. Backend Modular Monolith Architecture (`P2-01`)

The Express 5 backend (`index.js` exporting `createApp(options)`) separates routes, controllers, services, domain utilities, and repositories:

| Directory | Responsibility | Key Files |
|---|---|---|
| `routes/` | HTTP endpoints, rate limiters, Multer upload guards | `authRoutes.js`, `resumeRoutes.js`, `jobRoutes.js`, `recommendationRoutes.js`, `jobFetcher.js`, `savedJobs.js`, `healthRoutes.js`, `docsRoutes.js` |
| `controllers/` | Boundary validation (`ObjectId`, query params, consent), HTTP responses | `authController.js`, `analyzeController.js`, `jobController.js`, `savedJobController.js` |
| `services/` | Multi-step business workflows & fallback orchestration | `analysisService.js`, `comparisonService.js`, `jobService.js`, `savedJobService.js` |
| `repositories/` | Mongoose queries, projections, pagination, alphabetical role availability | `jobRoleRepository.js`, `resumeRepository.js`, `savedJobRepository.js` |
| `models/` | Mongoose schemas & measured `IXSCAN` compound indexes | `User.js`, `JobRole.js`, `Resume.js`, `SavedJob.js` |
| `middleware/` | JWT verification, sliding-window rate limits, request ID, error sanitization | `authMiddleware.js`, `rateLimit.js`, `requestContext.js`, `errorMiddleware.js` |
| `utils/` | Privacy sanitization, Groq client + local fallback, PDF parsing/export, scoring, redacting logger | `pdfParser.js`, `skillExtractor.js`, `skillResolver.js`, `skillClassification.js`, `resumeSectionAnalyzer.js`, `resumeQualityScorer.js`, `calculateScore.js`, `jdAnalyzer.js`, `resumeSanitizer.js`, `aiFeedback.js`, `localCoachingEngine.js`, `recommendJobs.js`, `liveMarketRoles.js`, `pdfReportGenerator.js`, `logger.js`, `metrics.js` |

---

## 2. Database Design & Privacy-First Persistence (`models/`, `ADR-020`, `ADR-021`)

### Derived-Only `resumes` Collection (`models/Resume.js`)
- Compound index `{ user: 1, createdAt: -1 }` (`IXSCAN`-verified).
- Stores derived evaluation metrics (`roleMatchScore`, `resumeQualityScore`, `evidenceStrengthScore`, `generalReadinessScore`, `compositeScore`, `detectedSkills`, `evidenceBackedSkills`, `listedOnlySkills`, `scoreExplanation`, `experienceDetails`, `sectionDetails`, `recommendedJobs`), the 8-category qualitative `aiFeedback`, plus derived AI telemetry (`aiConsentGiven`, `aiProvider`, `aiModel`, `aiGeneratedAt`, `aiProcessingStatus`, `aiStatusDetail`, `privacyGuarantee`).
- A `pre("validate")` hook explicitly strips prohibited fields (`rawText`, `resumeText`, `extractedText`, `originalPdf`, `pdfBuffer`, `email`, `phone`, `address`, `personalProfile`, `rawExcerpts`, `sanitizedResumeText`, `sanitizedDocument`, `llmPrompt`, `rawPrompt`, `fullPrompt`, `promptMessages`), while `config/multer.js` redacts email/phone tokens from uploaded filenames.
- `POST /api/resumes/:id/refresh-coaching` regenerates Groq coaching (if consented, using derived DB context only without re-uploading the PDF) or local fallback coaching **in-place** via `{ returnDocument: "after" }`, never creating duplicate documents or altering historical scores.

### Consolidated Catalogue (`models/JobRole.js`)
- `493` CSV rows in `IT_Job_Roles_Skills.csv` consolidate into `351` unique `roleKey` profiles.
- `repositories/jobRoleRepository.js` sorts roles alphabetically and evaluates concrete extractability dynamically (`"Skills available"`, `"Partial role data"`, or `"Benchmark unavailable"`).

---

## 3. Privacy & Consent Pipeline for Groq LLM Coaching (`ADR-021`)

1. **Consent Gate (`aiConsent`):** By default (`aiConsent: false`), external AI calls are skipped completely and deterministic local coaching (`local_only_no_consent`) runs cleanly. External processing is **never** claimed to be anonymous.
2. **Contextual & Structural PII Sanitizer (`utils/resumeSanitizer.js`):** When `aiConsent` is granted:
   - Discards header/contact lines unconditionally and harvests top-of-document person names, email locals, and phone sequences for post-redaction verification.
   - Redacts emails, phones, URLs/social profiles, handles, street/postal addresses, demographic declarations, dates, institutions, and employer names from experience/project descriptions.
   - Runs `verifySanitizedPayloadSafety(...)` across the serialized payload; if any identifier survives or content cannot be safely prepared, aborts external transmission (`SANITIZATION_BLOCKED`) and falls back to local coaching.
3. **Groq Client & Guardrails (`utils/aiFeedback.js`):**
   - Calls `https://api.groq.com/openai/v1/chat/completions` over native HTTPS `fetch` using server-only `GROQ_API_KEY` and `GROQ_MODEL`.
   - Enforces `25s` timeout + `45s` total deadline, bounded `503`/`504` retries with jitter, `401`/`403`/`404`/`429` fast-fail, and `gsk_`/Bearer log redaction.
   - Validates all 8 required JSON categories (`summary`, `strengths`, `weaknesses`, `projectImprovements`, `experienceImprovements`, `atsImprovements`, `suggestions`, `careerAdvice`), strips HTML/script tags, removes unsupported skill claims absent from `detectedSkills`, clarifies keyword-padding warnings, and detaches conflicting score percentages (`validationFlags`).
   - Falls back cleanly to `localCoachingEngine.js` on errors/timeouts without breaking deterministic ATS scoring.

---

## 4. Separated Deterministic ATS Dimensions & Extraction

- **Role Match Score (`utils/calculateScore.js`):** Concrete skill overlap ratio (`matchScore` / `null` when unavailable). Completely independent of Groq.
- **Resume Quality (`0–100`), Evidence Strength (`0–100`), General Career Readiness (`0–100`):** Computed deterministically via `utils/resumeQualityScorer.js` and `utils/resumeSectionAnalyzer.js` (Month-Year/`Present`/internship spans, merged non-overlapping intervals, project counts, degrees).
- **3-Tier Skill Classification (`utils/skillClassification.js`):** Separates `detectedSkills`, `evidenceBackedSkills` (strict `C`/`R`/`Go` word boundaries), `listedOnlySkills`, and `independentlyVerifiedSkills: []` (`NO_INDEPENDENT_VERIFICATION`).
- **Live Market & Job Listings (`utils/liveMarketRoles.js`, `services/jobService.js`):** Queries only non-PII role titles/skills, validates HTTP/HTTPS URLs strictly, caches live job listings for `30` minutes, and distinguishes `Live market data` vs `No live data`.
