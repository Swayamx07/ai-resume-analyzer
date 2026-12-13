---
name: project-task
description: Start and execute one approved Resume Analyzer roadmap task with evidence-based context, scoped planning, implementation, testing, and project-state updates. Use whenever beginning a roadmap item or a multi-file engineering task in this repository.
---

# Project Task Skill

## Purpose

Run one bounded engineering task without losing project context or making unsupported assumptions.

## Required reading

Read `AGENTS.md`, `PROJECT_STATE.md`, `ROADMAP.md`, and relevant `DECISIONS.md` entries. Then inspect the live Git state and the actual files involved.

## Step A — Establish reality

Run or inspect:

- `git status --short --branch`
- Relevant package manifests and available scripts
- Relevant routes, controllers, services, models, middleware, tests and config
- Current test output where the task depends on it
- Database state only when necessary and with the correct environment verified

Compare the live repository to `PROJECT_STATE.md`. Report mismatches. Do not silently edit docs to hide them.

## Step B — Define the task

Return:

1. Roadmap task ID and objective.
2. Current observed behavior.
3. Evidence and reproduction steps.
4. Root cause or explicit unknowns.
5. Files to inspect/change.
6. Risks and dependencies.
7. Acceptance criteria.
8. Test plan.

If the task is unclear or touches shared architecture/data, perform a read-only audit and request approval before implementation.

## Step C — Implement narrowly

- Change only the approved scope.
- Preserve existing behavior and API contracts unless the task authorizes a change.
- Do not introduce unnecessary dependencies.
- Do not use mocks in production code.
- Add tests for the defect and likely regression cases.
- For data changes, follow the migration/backup approval rules in `AGENTS.md`.

## Step D — Verify

Run targeted tests first, then applicable regression tests, lint and build. Distinguish unit, integration, route-level, browser and full end-to-end tests. Report skipped tests.

Inspect `git diff --check`, `git diff --stat`, and `git status --short`.

## Step E — Update project records

Update:

- `PROJECT_STATE.md` with actual changed files, test commands/results, outstanding risks and next task.
- `ROADMAP.md` with status only if acceptance criteria are met; use `IN_REVIEW` or `PARTIAL` if any required verification remains.
- `DECISIONS.md` only for durable architecture decisions, with status and rationale.

Do not mark completion based solely on implementation or a successful build.

## Final response format

- **Task/status**
- **What changed** (file list)
- **Why this approach**
- **Tests run** (exact command and pass/fail/skip counts)
- **Manual checks** (done/pending)
- **Risks/remaining issues**
- **Next roadmap task**
