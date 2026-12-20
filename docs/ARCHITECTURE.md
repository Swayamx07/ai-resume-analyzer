# System Architecture — AI Resume Analyzer

> Reflects the verified production-hardened modular monolith implementation (`ADR-013`, `ADR-015`).

## 1. High-Level System Architecture & Trust Boundaries

```mermaid
flowchart TB
    Browser["React 19 + Vite 7 SPA (Vercel Static / Local Vite)"]

    subgraph ExpressAPI["Express 5 Modular Monolith (Render Free Web Service / Node.js)"]
        Edge["Security & Observability Edge: Helmet + Strict CORS + X-Request-Id + 256kb JSON Cap + Rate Limiters"]
        Routes["Routes Layer: authRoutes, jobRoutes, recommendationRoutes, jobFetcher, savedJobs, resumeRoutes, healthRoutes, docsRoutes"]
        Controllers["Controllers Layer: authController, analyzeController, jobController, savedJobController"]
        Services["Services Layer: analysisService, comparisonService, jobService, savedJobService"]
        Domain["Deterministic Domain Engine: pdfParser, skillExtractor, skillResolver, calculateScore S2, jdAnalyzer, recommendJobs, pdfReportGenerator"]
        Repos["Repositories Layer: jobRoleRepository, resumeRepository, savedJobRepository"]
        ErrorMW["Centralized errorMiddleware + Redacting JSON Logger + Metrics"]
    end

    TempDisk["OS Temp Directory (os.tmpdir()/ai-resume-analyzer-uploads, random filenames, safeUnlink pre-LLM)"]
    MongoDB["MongoDB / Atlas M0: users, jobroles (351 consolidated), resumes (indexed user+createdAt), savedjobs (indexed user+createdAt, user+link)"]
    Groq["Groq Chat Completions API via Node fetch (openai/gpt-oss-120b, 25s timeout, 45s cap, bounded retries)"]
    Adzuna["Adzuna India Jobs REST API (authenticated server-side query)"]

    Browser -->|"HTTPS + Bearer JWT"| Edge
    Edge --> Routes
    Routes -->|"Multer PDF filter (5MB max)"| TempDisk
    Routes --> Controllers
    Controllers --> Services
    Services --> Domain
    Services --> Repos
    Repos --> MongoDB
    Domain -->|"pdf-parse extraction then immediate unlink"| TempDisk
    Services -->|"Degraded fallback preserved if AI fails"| Groq
    Services --> Adzuna
    Controllers --> ErrorMW
```

---

## 2. End-to-End `/api/analyze` Request Sequence

This sequence enforces `ADR-001` (deterministic scoring), `ADR-011` (temp PDF deletion before external AI calls), and `ADR-015` (synchronous bounded execution):

```mermaid
sequenceDiagram
    participant U as User Browser
    participant MW as Auth + RateLimit + Multer
    participant C as analyzeController
    participant S as analysisService
    participant PDF as pdfParser & OS Temp
    participant ENG as Skill/Option S2/JD Engine
    participant AI as Groq Chat Completions (fetch)
    participant DB as MongoDB Repositories

    U->>MW: POST /api/analyze (Bearer JWT, PDF, Role or Job Description)
    MW->>MW: Verify JWT ObjectId, 15m/30 req limit, .pdf ext & MIME, random temp file
    MW->>C: req.user + req.file
    C->>S: analyzeUploadedResume(userId, file, roleParams)
    S->>DB: Resolve consolidated JobRole (if role_template mode)
    alt Role invalid or missing
        S->>PDF: safeUnlink(req.file.path)
        S-->>C: 400 / 404 before heavy parsing
    end
    S->>PDF: Check byte-0 %PDF-x.y, <= 20 pages, <= 200k chars, 10s parse timeout
    PDF-->>S: Extracted text (or 400 PdfValidationError)
    S->>PDF: await safeUnlink(req.file.path) immediately before AI call
    S->>ENG: skillExtractor + jdAnalyzer / role match + Option S2 score + recommendJobs
    S->>AI: generateFeedback(summary/skills/role, 25s timeout, 45s total cap)
    alt Groq 200 valid JSON
        AI-->>S: summary, strengths, missingSkills, suggestions, careerAdvice
    else Groq 429 / 503 / 504 / invalid JSON
        AI-->>S: Safe redacted error (score untouched)
        S->>S: Set aiFeedback = null, aiError = { code, status, message }
    end
    S->>DB: Save Resume doc scoped to req.user
    DB-->>C: Persisted Resume analysis + scoreBreakdown
    C-->>U: 200 JSON (or 200 degraded AI banner with retry option)
```

---

## 3. Why Synchronous Execution Over Redis/BullMQ (`ADR-015`)

Local benchmarks (`scripts/benchmarkSyncPipeline.js`, mocked 0ms AI on isolated MongoDB) measured PDF extraction + deterministic skill normalization + Option S2 scoring + MongoDB write at **`56 ms` average** (`128.6 ms` for 5 concurrent uploads; re-verified at `24.4 ms` avg / `42.9 ms` concurrent). Network RTT to external free-tier LLM endpoints dominates end-to-end latency. Bounding AI requests with an `AbortController` (`25s` single timeout / `45s` total cap) while immediately deleting temp PDFs avoids Redis/worker operational complexity for the current free-tier single-instance footprint.
