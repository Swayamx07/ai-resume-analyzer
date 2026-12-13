---
name: task-verification
description: Independently verify a Resume Analyzer change before marking a roadmap task complete. Use after implementation, before a commit, or when reviewing an Antigravity execution report.
---

# Task Verification Skill

## Purpose

Act as an independent reviewer. Do not trust the implementation agent's summary without checking the repository and evidence.

## Required reading

Read `AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, and the relevant decision records. Inspect the actual diff and tests.

## Verification checklist

### 1. Scope and diff

- Confirm the current branch and working tree.
- List every changed, added, and deleted file.
- Check for unrelated changes, secrets, local backups, generated files and personal data.
- Run `git diff --check`.

### 2. Behavior

- Trace the changed behavior from the relevant API/UI entry point to persistence or output.
- Verify success and failure paths.
- Test edge cases, invalid inputs, authorization boundaries and regressions as applicable.
- Do not infer behavior from source code alone when an executable test is required.

### 3. Test evidence

For each test, record:

- Exact command
- Environment (unit/mock DB/live DB/browser/provider)
- Result and pass/fail/skip counts
- Any setup assumptions

Do not describe mock database tests as live MongoDB tests. Do not describe a frontend build as proof of browser functionality. Do not describe an API key smoke test as proof of full user flow.

### 4. Database safety

If the change touches persisted data:

- Verify target database/collection.
- Verify backup and counts.
- Verify references and immutable historical fields.
- Check idempotency with a second run where appropriate.
- Check rollback procedure; do not run rollback without approval.

### 5. Security and privacy

- Check ownership scoping for private records.
- Check secrets and personal information are not logged or committed.
- Check uploaded files and LLM outputs are treated as untrusted.
- Avoid using the user's personal historical resume records for destructive or synthetic security tests.

### 6. Completion decision

Choose exactly one:

- `PASS — VERIFIED`: acceptance criteria and required checks passed.
- `PASS WITH GAPS — IN_REVIEW`: implementation passes available checks but manual/E2E/security/production validation remains.
- `FAIL — NOT COMPLETE`: a required test failed or behavior is incorrect.
- `BLOCKED`: verification could not proceed; state the blocker.

Only then update `PROJECT_STATE.md` and `ROADMAP.md`. Include exact evidence and remaining work. Never invent successful results.
