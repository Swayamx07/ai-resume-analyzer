# Live Demonstration Script — AI Resume Analyzer

> **Privacy & Data Rule:** Always run demonstrations using a disposable test account (`demo-candidate@example.com`) and synthetic PDF resumes (such as `synthetic-fullstack-resume.pdf`). Never expose real personal resumes, `.env` secrets, or Gemini API keys during screen recording.

---

## Target Duration: 4–5 Minutes

### Scene 1 — Registration & Authentication (0:00 – 0:30)
1. Open the app at `/register` (`client/src/pages/Register.jsx`) and register a synthetic account (`Demo Candidate`, `demo-candidate@example.com`, 12+ character password).
2. Log in at `/login` (`client/src/pages/Login.jsx`) and note the dashboard KPIs at `/`: empty state shows `0` resumes, `—` verified score, and clean empty-state prompts rather than placeholder fake metrics.

### Scene 2 — Consolidated Role Catalogue & Option S2 Provenance (0:30 – 1:15)
1. Navigate to `/analyze` (`client/src/pages/Analyze.jsx`).
2. Highlight the searchable consolidated catalogue (`351` unique roles derived from `493` CSV rows in `IT_Job_Roles_Skills.csv`).
3. Search for **`Full Stack Developer`** (note badge: `12 verified skills`) vs **`Back End Developer`** (note badge: `Needs review` — demonstrating transparent flagging where CSV data lacks concrete keywords rather than inventing requirements).

### Scene 3 — PDF Upload, Explainable ATS Breakdown & AI Feedback (1:15 – 2:30)
1. Upload a synthetic Full Stack Developer resume PDF (`<= 5 MB`, `<= 20 pages`) targeting **Full Stack Developer**.
2. Click **Run ATS & AI Analysis**.
3. Walk through `<ScoreBreakdownCard>`:
   - Show the **Partial Evaluation (`Verified Skills Only`)** badge and CSV provenance (`Role key: full-stack-developer`, CSV rows `101, 275`).
   - Show the explicit Option S2 denominator formula (`matched / verifiable`) and **Unverifiable Generic Requirements** section separated cleanly from technical scoring.
   - Show matched vs missing concrete skills, resume structure score (`sectionDetails`), and Gemini coaching cards (`AI Summary`, `Career Advice`, `AI Highlighted Strengths`, `Actionable Suggestions`).
4. Click **Download PDF Report** (`GET /api/resumes/:id/report`) and open the downloaded multi-section PDF report.

### Scene 4 — Custom Job Description Analysis (2:30 – 3:15)
1. Switch the mode tab on `/analyze` to **Custom Job Description**.
2. Paste a real engineering vacancy excerpt containing required skills (`Node.js, TypeScript, PostgreSQL, Docker`), preferred skills (`Kubernetes, GraphQL`), experience (`3+ years`), and education (`Bachelor's degree in Computer Science`).
3. Run analysis and show:
   - Required vs Optional/Preferred skill separation in `<ScoreBreakdownCard>`.
   - **Extracted Vacancy Criteria** showing `Experience Requirements`, `Education Requirements`, and `Important Keywords` parsed strictly from the pasted JD without fabricating unmentioned technologies.

### Scene 5 — Filtered Job Recommendations & Saved Jobs (3:15 – 3:50)
1. Open `/jobs` (`client/src/pages/Jobs.jsx`).
2. On **Recommended Roles**, filter by `Skill: Node.js` or `Evaluation Status: Complete Evaluation Only` and show the explainable `matchReason` on each role card.
3. Briefly show **Live Market Search** (if `ADZUNA_ID`/`ADZUNA_KEY` configured) and **Saved Jobs** delete/bookmark management.

### Scene 6 — Immutable History & Version Comparison (3:50 – 4:30)
1. Open `/history` (`client/src/pages/History.jsx`).
2. Highlight `Match Score Trend` (filtering out `NEEDS_REVIEW` entries cleanly) and the saved analyses table with **Breakdown** modal inspection and per-row **PDF** export.
3. Under **Compare Two Analyses**, select an older baseline and a newer target analysis, click **Compare Versions**, and highlight:
   - `ATS Score Change`, `Newly Acquired Skills`, `Resolved Skill Gaps`, `Remaining Gaps`, and cross-role warning when comparing two distinct job titles.
   - Explain why historical records remain immutable (`ADR-008`): legacy scores are never silently rewritten when scoring logic improves.

### Scene 7 — Honest Known Limitations Closeout (4:30 – 5:00)
State clearly during walkthrough Q&A:
- Free-tier Gemini latency (~15–35s) is bounded by a `25s` timeout (`45s` cap); if Gemini throttles (`429`) or times out (`504`), the deterministic ATS score still saves and the UI renders a Retry banner (`P1-06`).
- Role catalogue quality varies where `IT_Job_Roles_Skills.csv` rows have generic phrases; `155` roles carry `NEEDS_REVIEW` until audited (`docs/ROLE_DATA_AUDIT.md`).
- API docs are live at `/api/docs` and `/api/docs/openapi.json`; deployment templates are ready (`render.yaml`, `client/vercel.json`) while live public hosting requires cloud provider authorization (`P4-01`).
