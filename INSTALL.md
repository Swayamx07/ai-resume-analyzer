# Install this governance pack into the Resume Analyzer repository

## Included files

- `AGENTS.md` — always-on Antigravity workspace rules.
- `PROJECT_STATE.md` — evidence-labelled current state.
- `ROADMAP.md` — four phases and 28 tasks.
- `DECISIONS.md` — architecture decision log.
- `.agents/skills/project-task/SKILL.md` — repeatable task execution procedure.
- `.agents/skills/task-verification/SKILL.md` — independent verification procedure.

## Installation

Copy the contents of this pack into the root of:

`D:\Resume Analyzer\ai-resume-analyzer`

The result should include:

```text
ai-resume-analyzer/
├── AGENTS.md
├── PROJECT_STATE.md
├── ROADMAP.md
├── DECISIONS.md
└── .agents/
    └── skills/
        ├── project-task/
        │   └── SKILL.md
        └── task-verification/
            └── SKILL.md
```

If any of these files already exist, inspect and merge them; do not overwrite valuable existing rules or documentation blindly.

## After copying

1. Open the repository root in Antigravity.
2. Start a fresh agent conversation so workspace instructions and skills are discovered.
3. Ask the agent to verify that `AGENTS.md` is loaded and both skills are discoverable.
4. Ask it to compare `PROJECT_STATE.md` against the live Git branch, working tree, package manifests, current source files and latest test results. It should report discrepancies before changing anything.
5. Run `git status --short` and review the new documentation files.
6. Commit the documentation only after review.

Suggested Git commands:

```bash
git status --short
git add AGENTS.md PROJECT_STATE.md ROADMAP.md DECISIONS.md .agents/skills/project-task/SKILL.md .agents/skills/task-verification/SKILL.md
git diff --cached --check
git diff --cached --stat
# Review staged content, then commit:
git commit -m "docs: add project governance and roadmap"
```

## Important

This pack was authored from conversation context and Antigravity reports supplied by the user. The pack itself has not inspected the live local repository or database. It labels historical claims as REPORTED where appropriate. Antigravity must verify the actual environment before relying on them.
