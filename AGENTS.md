# Repository Agent Rules — Resume Analyzer

These rules apply to every AI coding session in this repository. They are constraints, not permission to perform changes.

## 1. Read the project context first

Before starting any task, read:

1. `PROJECT_STATE.md`
2. `ROADMAP.md`
3. Relevant entries in `DECISIONS.md`
4. The relevant source files, tests, schemas, and scripts

Treat the repository's current code and database as the reality to verify. These documents are a maintained summary, not proof that a feature currently works.

## 2. Evidence and truthfulness

Use these labels consistently:

- **VERIFIED** — directly checked in the current workspace or by a reproducible test in this task. Include command, result, and date.
- **REPORTED** — stated in a prior execution report but not independently rechecked in the current task.
- **PARTIAL** — some implementation or checks are verified, while required scope, security, integration, or end-to-end evidence remains pending.
- **PROPOSED** — a design or plan that has not been implemented.
- **PENDING** — work not yet completed or verified.
- **BLOCKED** — cannot proceed; state the concrete blocker.
- **UNKNOWN** — insufficient evidence. Do not guess.

Never:

- Invent test results, database counts, deployment status, security properties, or file contents.
- Claim a test passed because code was written or because a build passed.
- Describe a unit test as an end-to-end test.
- Treat a successful API-key smoke test as proof that the complete application flow works.
- Treat a score as accurate merely because it is non-zero or high.
- Quietly reconcile conflicting reports. Inspect the current source and explain the discrepancy.

When a claim cannot be verified, mark it **UNKNOWN** or **REPORTED** and say what evidence is needed.

## 3. Change-control protocol

For every task:

1. State the task ID, objective, scope, dependencies, risks, and acceptance criteria.
2. Inspect the relevant implementation before proposing edits.
3. Start with a read-only audit when the scope or current behavior is unclear.
4. Present a concise plan and affected-file list before making broad, cross-cutting, or data-changing edits.
5. Implement the smallest coherent change that meets the acceptance criteria.
6. Run targeted tests, relevant regression tests, and applicable builds/lint checks.
7. Inspect `git diff` and `git status` before declaring completion.
8. Update `PROJECT_STATE.md`, `ROADMAP.md`, and `DECISIONS.md` when their contents actually change.
9. Report changed files, commands, exact test outcomes, skipped tests, remaining risks, and the next task.

Do not mark a roadmap task complete until its acceptance criteria and evidence requirements are met. Use `IN_REVIEW` when implementation is done but manual or end-to-end verification remains.

## 4. Approval gates and destructive operations

Explicit user approval is required before:

- Deleting, truncating, or bulk-replacing database records.
- Running a migration against a live or shared database.
- Deleting or rewriting uploaded resumes, user records, saved jobs, or history.
- Running rollback scripts.
- Changing authentication, authorization, secrets, billing, or production infrastructure in a way that may lock users out or cause data loss.
- Force-pushing, rewriting Git history, or deleting branches.

Before an approved database migration:

- Identify the exact database and environment.
- Take a fresh backup of every affected collection.
- Verify backup counts and integrity.
- Inspect references before deleting or replacing documents.
- Provide a rollback plan and state whether rollback has actually been tested.
- Prefer additive, idempotent migrations.
- Verify before/after counts and sample records.

A backup file existing is not enough: verify that it is readable and contains the expected records. Never put secrets or personal resume contents in Git.

## 5. Security and privacy invariants

- Never print, paste, commit, or include API keys, JWT secrets, passwords, or `.env` contents in reports.
- Never log complete resume text or unnecessary personal data.
- Use anonymized test resumes and synthetic test accounts where possible.
- Scope private database reads, updates, and deletes to the authenticated owner.
- Treat uploaded files, filenames, PDF contents, user input, and LLM output as untrusted.
- Do not claim the app is secure without a documented audit and tests.
- Keep LLM API calls (currently Groq) on the backend; do not expose the API key to the browser.
- The current free-tier LLM quota (Groq) is a development constraint, not a production SLA or privacy guarantee. Re-check provider terms and quotas before production use.

## 6. Product and domain invariants

- `IT_Job_Roles_Skills.csv` is the source dataset for the current job-role catalogue unless the user explicitly approves a different source.
- The intended catalogue is one consolidated selectable role per normalized title, combining distinct source-row skills without silently dropping source information.
- Preserve source provenance (including source row references) for consolidated roles.
- Do not merge genuinely different job titles or seniority levels solely because they look similar.
- Verified aliases may normalize equivalent names (for example, `NodeJS` to `Node.js`); related technologies are not automatically interchangeable.
- Generic requirements must not be silently satisfied by broad category inference.
- Certifications are separate from technical skill scoring.
- The CSV does not provide a separate optional-skills column; do not invent optional skills from certifications.
- ATS scores are deterministic and explainable. The LLM (Groq) may explain results but must not invent or determine the numerical score.
- If a role has no verifiable requirements, show a review-needed status rather than a misleading percentage.
- If only some requirements are verifiable, label the score as a partial/verified-skills evaluation.
- Preserve historical resume analyses. Do not silently recalculate old scores or overwrite historical feedback.

## 7. Engineering conventions

- Preserve existing API contracts unless the task explicitly includes a versioned or backward-compatible change.
- Validate request data at API boundaries.
- Use centralized, safe error handling; do not leak secrets or internals to clients.
- Keep controllers thin and move reusable business logic into services when refactoring is justified.
- Reuse the shared skill resolver in all skill-matching features; do not reimplement inconsistent string matching.
- Add regression tests for bug fixes and edge cases.
- Avoid adding dependencies without explaining why the existing stack is insufficient.
- Do not undertake unrelated refactors during a focused task.

## 8. Git discipline

- Work on the intended feature branch; verify the branch before editing.
- Never assume the branch or working tree state from this file. Run `git status --short --branch`.
- Do not overwrite, discard, or stage unrelated user changes.
- Do not run `git reset --hard`, `git clean -fd`, or `git push --force` unless explicitly authorized for a specific recovery operation.
- Commit only reviewed, task-scoped changes.
- Keep `.env`, database backups, uploaded resumes, generated private data, and secrets out of Git.

## 9. Definition of done

A task is complete only when:

- The requested behavior is implemented.
- Acceptance criteria are met.
- Relevant automated tests pass.
- Relevant manual/API checks are performed or clearly marked pending.
- No unexplained regression is introduced.
- The diff is reviewed.
- The project documents are updated with evidence and remaining gaps.

A production-ready claim requires more than passing unit tests. Security, authorization, deployment, backups, monitoring, operational limits, and user-facing failure behavior must be independently verified.
