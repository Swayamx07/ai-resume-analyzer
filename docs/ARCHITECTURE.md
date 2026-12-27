# System Architecture — AI Resume Analyzer

> Reflects the consent-gated Groq + deterministic ATS modular monolith implementation (`ADR-013`, `ADR-015`, `ADR-020`, `ADR-021`).

## 1. High-Level System Architecture & Trust Boundaries

```mermaid
flowchart TB
    Browser["React 19 + Vite 7 Code-Split SPA (Light Studio Theme, Explicit AI Consent Control, Vercel CSP)"]

    subgraph ExpressAPI["Express 5 Modular Monolith (Render Free Web Service / Node.js)"]
        Edge["Security & Observability Edge: Helmet + Strict CORS + X-Request-Id + 256kb JSON Cap + Rate Limiters"]
        Routes["Routes Layer: authRoutes, jobRoutes, recommendationRoutes, jobFetcher, savedJobs, resumeRoutes, healthRoutes, docsRoutes"]
        Controllers["Controllers Layer: authController, analyzeController, jobController, savedJobController"]
        Services["Services Layer: analysisService, comparisonService, jobService, savedJobService"]
        Domain["Deterministic & Privacy Engine: pdfParser, skillExtractor, skillClassification, resumeSectionAnalyzer, resumeQualityScorer, calculateScore, jdAnalyzer, resumeSanitizer, aiFeedback (Groq + Guardrails), localCoachingEngine, recommendJobs, pdfReportGenerator"]
        Repos["Repositories Layer: jobRoleRepository, resumeRepository, savedJobRepository"]
        ErrorMW["Centralized errorMiddleware + Redacting JSON Logger + Metrics"]
    end

    TempDisk["OS Temp Directory (os.tmpdir()/ai-resume-analyzer-uploads, random names, deleted pre-scoring)"]
    MongoDB["MongoDB: users, jobroles (351 consolidated), resumes (derived metrics + coaching metadata only, IXSCAN indexed), savedjobs (IXSCAN indexed)"]
    Groq["Groq Chat Completions API (Consented Only — receives PII-scrubbed evaluation context via HTTPS Bearer Key)"]
    JobBoards["Optional Public Job Feeds (Adzuna India / Remotive / Arbeitnow — queries job title/skills only, never resume text or PII)"]

    Browser -->|"HTTPS + Bearer JWT + aiConsent"| Edge
    Edge --> Routes
    Routes -->|"Multer PDF filter (5MB max)"| TempDisk
    Routes --> Controllers
    Controllers --> Services
    Services --> Domain
    Services --> Repos
    Repos --> MongoDB
    Domain -->|"pdf-parse extraction then immediate unlink"| TempDisk
    Domain -->|"If aiConsent=true & sanitizer safety check passes (fallback to local on failure)"| Groq
    Services -->|"Role titles / non-PII skill tokens only"| JobBoards
    Controllers --> ErrorMW
```

---

## 2. End-to-End `/api/analyze` Request Sequence

```mermaid
sequenceDiagram
    participant U as User Browser
    participant MW as Auth + RateLimit + Multer
    participant C as analyzeController
    participant S as analysisService
    participant PDF as pdfParser & OS Temp
    participant ENG as Deterministic Scoring & Skill Classifier
    participant SAN as resumeSanitizer
    participant AI as Groq API / Local Coaching Fallback
    participant DB as MongoDB Repositories

    U->>MW: POST /api/analyze (Bearer JWT, PDF, Mode, aiConsent)
    MW->>MW: Verify JWT ObjectId, 15m/30 req limit, .pdf ext & MIME, random temp file
    MW->>C: req.user + req.file + aiConsent
    C->>S: analyzeUploadedResume(userId, file, roleParams)
    S->>PDF: Check byte-0 %PDF-x.y, <= 20 pages, <= 200k chars, 10s parse timeout
    PDF-->>S: Extracted text in RAM
    S->>PDF: await safeUnlink(req.file.path) immediately
    S->>ENG: skillExtractor + resumeSectionAnalyzer + skillClassification + 4-dimension ATS scores
    alt aiConsent == true
        S->>SAN: Scrub name, email, phone, address, links, header, dates & employers + safety verify
        alt Sanitization Safe
            S->>AI: Send ONLY scrubbed JSON context over HTTPS (25s timeout, retries, 8-field validator + anti-hallucination guard)
            AI-->>S: Validated Groq coaching (or automatic local fallback on timeout/429/503)
        else Sanitization Blocked
            S->>AI: Abort outbound request and generate local coaching fallback
        end
    else Consent Declined
        S->>AI: Skip external request completely and generate deterministic local coaching
    end
    S->>S: Clear raw resumeText and temporary highlight buffers (never persisted, cached, or logged)
    S->>DB: Save derived Resume scores, skills, AI status & coaching metadata scoped to req.user
    DB-->>C: Persisted summary + coaching
    C-->>U: 200 JSON (Deterministic Scores, 3-Tier Skills, Coaching, aiProcessingStatus)
```
