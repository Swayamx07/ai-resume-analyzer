# Job Role Data Quality Audit (`P1-04`)

- **Audit Date:** 2026-12-13
- **Source Dataset:** `IT_Job_Roles_Skills.csv` (`493` rows -> `351` consolidated `JobRole` records)
- **Live DB Status:** Preserved intact (`351` roles, `316` `needsDataReview: true`, `155` `canReliablyEvaluate: false`) without fabricating skills or altering historical resume analyses.

## 1. Priority Role Audit (CSV Source of Truth)

| Priority Role | `roleKey` | CSV Rows | Verifiable / Total | Unverifiable / Generic Requirements | Status & P1-04 Findings |
|---|---|---|---:|---|---|
| **Back End Developer** | `back-end-developer` | `[366]` | `0 / 4` | `server-side programming`, `databases`, `api development`, `frameworks` | **`NEEDS_REVIEW`** (`canReliablyEvaluate: false`). CSV provides only generic category phrases; preserved without inventing skills. |
| **Front End Developer** | `front-end-developer` | `[99, 274]` | `10 / 11` | `ui/ux design` | **`PARTIAL_EVALUATION`**. All 10 concrete skills (`javascript`, `html`, `css`, `react`, `angular`, `vue.js`, `node.js`, `typescript`, `sass`, `responsive design`) extractable & scored. |
| **Full Stack Developer** | `full-stack-developer` | `[101, 275]` | `12 / 15` | `devops`, `back-end technologies`, `database management` | **`PARTIAL_EVALUATION`**. All 12 concrete skills extractable & scored. |
| **Java Developer** | `java-developer` | `[120, 294]` | `11 / 14` | `cloud computing`, `software development`, `object-oriented programming` | **`PARTIAL_EVALUATION`**. Added missing CSV extractor entries for `Maven`, `JUnit`, and `J2EE` in `data/skillsMap.js`. |
| **Python Developer** | `python-developer` | `[162, 379]` | `8 / 14` | `data structures`, `algorithms`, `cloud computing`, `web frameworks (django, flask)`, `data analysis`, `scripting` | **`PARTIAL_EVALUATION`**. Concrete `django`/`flask` already scored separately; parenthetical phrase preserved in `unverifiableRequirements`. |
| **Data Analyst** | `data-analyst` | `[72, 249]` | `8 / 14` | `data visualization`, `data mining`, `data cleansing`, `data modeling`, `data analysis`, `statistical analysis` | **`PARTIAL_EVALUATION`**. Added missing CSV concrete skills `ETL` and `Statistics`, plus spaced `"power bi"` extractor key in `data/skillsMap.js`. |
| **Data Scientist** | `data-scientist` | `[75, 253]` | `9 / 14` | `data visualization`, `cloud computing`, `statistical analysis`, `data mining`, `programming` | **`PARTIAL_EVALUATION`**. Added missing CSV concrete skills `Hadoop`, `Spark`, `Statistics`, `Data Science`, and `Data Wrangling`, plus spaced `"machine learning"` key in `data/skillsMap.js`. |
| **DevOps Engineer** | `devops-engineer` | `[18, 80, 257]` | `11 / 15` | `automation`, `networking`, `scripting`, `cloud computing` | **`PARTIAL_EVALUATION`**. Added missing CSV concrete skill `Ansible` (`CloudFormation` / `ARM Templates` and spaced `"google cloud"` also added). |
| **Machine Learning Engineer** | `machine-learning-engineer` | `[25, 134, 302]` | `9 / 13` | `data analysis`, `algorithms`, `machine learning algorithms`, `model deployment` | **`PARTIAL_EVALUATION`**. Added verified alias `Natural Language Processing` -> `NLP`, `Computer Vision` / `Data Science`, and spaced `"machine learning"` / `"deep learning"` extractor keys. |

## 2. Breakdown of `155` `canReliablyEvaluate: false` Roles

- **3 zero-verifiable-skill roles:** `Back End Developer`, `Cloud/Software Developer`, `Coder` — all CSV skills are generic categories; properly gated behind `"Requirements need review"`.
- **152 non-extractable concrete-phrase roles:** Primarily non-software/management/creative/hardware/governance roles (e.g., `2d Artist/Animator`, `3d Artist/Animator`, `Animation Director`, `Chief Information Officer`, `Chief Technology Officer`, `CNC Programmer`, `Computer Forensic Analyst`, `UX Designer`) plus specialized infrastructure roles whose CSV phrases (`team leadership`, `project management`, `budgeting`, `security protocols`, `system administration`) are outside deterministic tech-keyword scoring. Preserved `canReliablyEvaluate: false` and `needsDataReview: true` per Option S2 policy.
- **Exception repaired without DB mutation:** `API Developer` (`restful services` -> `REST API`) and `SEO Consultant` (`search engine optimization` -> `SEO`) now resolve cleanly via `utils/skillResolver.js` at score time (`calculateScore.js`).

## 3. Deferred Catalogue Refresh Candidates (Requires Approved DB Re-Import)

Three synonym pairs in `IT_Job_Roles_Skills.csv` co-occur inside existing stored `JobRole.requiredSkills` arrays in MongoDB (`ci/cd pipelines` <-> `ci/cd` across 9 DevOps/CI roles, `google cloud platform` <-> `google cloud` on `gcp-devops-engineer`, and `oracle database` <-> `oracle db` on `oracle-developer`). Adding them to `skillResolver.js` requires an approved `node scripts/importCSV.js` run to deduplicate the stored arrays so `scripts/verifyConsolidatedDb.js` canonical-uniqueness checks remain satisfied. Left separate per `AGENTS.md` §4.
