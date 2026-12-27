# Live Demonstration Script — Privacy-First & Consent-Gated Groq ATS Resume Analyzer

> **Privacy Rule:** Use a synthetic account (`demo-candidate@example.com`) and synthetic resumes. Original PDFs and raw text are never persisted in MongoDB. Groq coaching runs strictly with explicit user consent on scrubbed, identifier-free summaries.

---

## Target Duration: 4–5 Minutes

### Scene 1 — Registration & Clean Dashboard (0:00 – 0:30)
1. Register at `/register` (`client/src/pages/Register.jsx`) and sign in at `/login`.
2. Show the clean workspace overview at `/dashboard` (Light Porcelain Studio theme with lazy-loaded views).

### Scene 2 — Role Catalogue, Consent Control & Data Availability (0:30 – 1:15)
1. Open `/analyze` (`client/src/pages/Analyze.jsx`) highlighting the **Consent Required for Groq AI** disclosure checkbox:
   - Point out that leaving it unchecked runs deterministic scores + local coaching with zero third-party AI requests.
   - Check consent when demonstrating Groq's 8-category personalized coaching, explaining what direct identifiers are stripped cleanly before outbound requests.
2. Search the alphabetically sorted `351`-role catalog (`Full Stack Developer` vs `Back End Developer` showing `Benchmark unavailable`).

### Scene 3 — Separated Scoring, 3-Tier Skills, Groq 8-Category Coaching & Retry (1:15 – 2:45)
1. Upload a synthetic PDF targeting **Full Stack Developer** with consent enabled.
2. Walk through `<ScoreBreakdownCard>`:
   - Show the 4 separated deterministic scores: **Role Match Score**, **Resume Quality Score**, **Evidence Strength**, and **General Career Readiness**.
   - Show **Skill Evidence Classification**: **Evidence-Backed Skills** vs **Listed-Only Skills** vs **Independently Verified Skills (0 — requires external check)**.
3. Walk through `<CoachingFeedbackSection>`:
   - Point out the **`Groq AI Coaching · openai/gpt-oss-20b`** status pill + generation timestamp + explicit disclaimer (or amber fallback banner + **Retry Groq AI Feedback** if simulating unavailable AI).
   - Walk through **Overall Assessment**, **Technical Strengths**, **Weaknesses**, **Project Improvements**, **Experience Communication**, **ATS Improvements**, **Actionable Recommendations**, and **Career Guidance**.
4. Click **Use Local Only** or **Retry Groq AI Feedback** (`POST /api/resumes/:id/refresh-coaching`) to show in-place updates with zero duplicate history rows, then **Download PDF Report** (`GET /api/resumes/:id/report`).

### Scene 4 — General Audit, Live Market Role & Custom JD (2:45 – 3:45)
1. Switch through **General Audit (No JD)**, **Live Market Role** (`Live market data` vs `No live data`), and **Custom Job Description** (separating Required vs Preferred qualifications cleanly).

### Scene 5 — Recommendations, Live Job Listings & Paginated History (3:45 – 4:45)
1. Open `/jobs` (`client/src/pages/Jobs.jsx`) to filter recommendations and refresh HTTP/HTTPS-validated live listings.
2. Open `/history` (`client/src/pages/History.jsx`), inspect paginated history, open any record modal (including 8-card coaching + retry), and compare two snapshots cleanly.
