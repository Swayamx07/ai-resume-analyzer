const test = require("node:test");
const assert = require("node:assert");

const recommendJobs = require("../utils/recommendJobs");
const calculateScore = require("../utils/calculateScore");

const SAMPLE_ROLES = [
    {
        _id: "role-fullstack",
        roleKey: "full-stack-developer",
        displayTitle: "Full Stack Developer",
        sourceRows: [101, 275],
        requiredSkills: ["javascript", "html", "css", "node.js", "react", "express.js", "mongodb", "devops"],
        optionalSkills: []
    },
    {
        _id: "role-backend-review",
        roleKey: "back-end-developer",
        displayTitle: "Back End Developer",
        sourceRows: [366],
        requiredSkills: ["server-side programming", "databases", "api development", "frameworks"],
        optionalSkills: []
    },
    {
        _id: "role-java",
        roleKey: "java-developer",
        displayTitle: "Java Developer",
        sourceRows: [120],
        requiredSkills: ["java", "spring boot", "postgresql"],
        optionalSkills: []
    }
];

test("P1-05: recommendJobs uses canonical skillResolver aliases and Option S2 scoring parity", async () => {
    // Candidate uses alias forms: NodeJS, Express, HTML5, CSS3, ReactJS, Mongo
    const detected = ["JS", "HTML5", "CSS3", "NodeJS", "ReactJS", "Express", "Mongo"];
    const recs = await recommendJobs(detected, 6, { roles: SAMPLE_ROLES });

    // Back End Developer (NEEDS_REVIEW) must NOT be recommended or auto-matched
    assert.strictEqual(recs.some((r) => r.roleKey === "back-end-developer"), false);
    assert.strictEqual(recs.some((r) => r.roleKey === "java-developer"), false);

    assert.strictEqual(recs.length, 1);
    const fs = recs[0];
    assert.strictEqual(fs.roleKey, "full-stack-developer");
    assert.strictEqual(fs.evaluationStatus, "PARTIAL_EVALUATION");
    assert.strictEqual(fs.verifiableSkillCount, 7); // devops excluded from denominator
    assert.strictEqual(fs.matchedVerifiableCount, 7);
    assert.strictEqual(fs.matchPercentage, 100);
    assert.strictEqual(fs.scoreDisplay, "100% (Verified skills only)");
    assert.strictEqual(fs.unverifiableCount, 1);

    // Verify 100% parity with calculateScore
    const direct = calculateScore(detected, SAMPLE_ROLES[0]);
    assert.strictEqual(fs.matchPercentage, direct.matchScore);
    assert.deepStrictEqual(fs.matchedSkills, direct.matchedSkills);
    assert.deepStrictEqual(fs.missingSkills, direct.missingSkills);
});

test("P1-05 negative cases: distinct technologies never cross-match (Java vs JS, MySQL vs PostgreSQL, Spring vs Spring Boot)", async () => {
    const detected = ["JavaScript", "MySQL", "Spring"];
    const recs = await recommendJobs(detected, 6, {
        roles: [SAMPLE_ROLES[2]] // requires java, spring boot, postgresql
    });
    assert.deepStrictEqual(recs, []);
});

test("P1-05 filters and ordering: prefers higher S2 match and COMPLETE_EVALUATION tie-breaker", async () => {
    const roles = [
        {
            _id: "r1",
            roleKey: "partial-role",
            displayTitle: "Partial Role",
            requiredSkills: ["python", "django", "cloud computing"] // 2 concrete, 1 generic -> 100% partial
        },
        {
            _id: "r2",
            roleKey: "complete-role",
            displayTitle: "Complete Role",
            requiredSkills: ["python", "django"] // 2 concrete, 0 generic -> 100% complete
        }
    ];
    const recs = await recommendJobs(["Python", "Django"], 6, { roles });
    assert.strictEqual(recs.length, 2);
    assert.strictEqual(recs[0].roleKey, "complete-role");
    assert.strictEqual(recs[1].roleKey, "partial-role");

    const filtered = await recommendJobs(["Python", "Django"], 6, { roles, filters: { role: "partial" } });
    assert.strictEqual(filtered.length, 1);
    assert.strictEqual(filtered[0].roleKey, "partial-role");
});
