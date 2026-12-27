const test = require("node:test");
const assert = require("node:assert");

const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const { resolveCanonicalSkill, getCanonicalKey } = require("../utils/skillResolver");

test("Skill extraction preserves contextual boundaries and rejects false positives", () => {
    const proseOnly = "I want to go to the next store to rest after playing a cd and drinking chai with my postman. International ui ux cn ai ml generic api usage.";
    const extracted = extractSkillsFromText(proseOnly);
    assert.deepStrictEqual(extracted, []);

    const restOnly = extractSkillsFromText("Built REST API endpoints using HTML5 and CSS3.");
    assert(restOnly.includes("REST API"));
    assert(!restOnly.includes("API"), "REST API must not double-extract generic API");
    assert(restOnly.includes("HTML") && !restOnly.includes("HTML5"), "HTML5 normalizes to canonical HTML");
    assert(restOnly.includes("CSS") && !restOnly.includes("CSS3"), "CSS3 normalizes to canonical CSS");

    const realTech = "Languages: C, R, Golang, C++, C#. Web: Next.js, Node.js, REST API. DevOps: CI/CD, Operating Systems. Testing: Mocha & Chai, Postman API testing.";
    const techSkills = extractSkillsFromText(realTech);
    for (const expected of ["C", "R", "Go", "Next.js", "CI/CD", "Operating Systems", "REST API", "Chai", "Postman", "Node.js", "C++", "C#"]) {
        assert(techSkills.includes(expected), `Expected ${expected} in ${JSON.stringify(techSkills)}`);
    }
});

test("Skill resolver normalizes verified aliases without conflating distinct technologies", () => {
    assert.strictEqual(resolveCanonicalSkill("NodeJS"), "Node.js");
    assert.strictEqual(resolveCanonicalSkill("HTML5"), "HTML");
    assert.strictEqual(resolveCanonicalSkill("CSS3"), "CSS");
    assert.strictEqual(resolveCanonicalSkill("Express"), "Express.js");
    assert.strictEqual(resolveCanonicalSkill("REST APIs"), "REST API");

    assert.notStrictEqual(getCanonicalKey("MySQL"), getCanonicalKey("PostgreSQL"));
    assert.notStrictEqual(getCanonicalKey("React"), getCanonicalKey("Angular"));
    assert.notStrictEqual(getCanonicalKey("Spring"), getCanonicalKey("Spring Boot"));
    assert.notStrictEqual(getCanonicalKey("Java"), getCanonicalKey("JavaScript"));
});

test("Option S2 calculateScore is deterministic, monotonic, and handles NEEDS_REVIEW / PARTIAL_EVALUATION", () => {
    const partialRole = {
        requiredSkills: ["javascript", "react", "node.js", "mongodb", "devops"]
    };

    const zero = calculateScore([], partialRole);
    assert.strictEqual(zero.matchScore, 0);
    assert.strictEqual(zero.evaluationStatus, "PARTIAL_EVALUATION");

    const two = calculateScore(["JavaScript", "React"], partialRole);
    assert.strictEqual(two.matchScore, 50);

    const four = calculateScore(["JS", "ReactJS", "NodeJS", "Mongo"], partialRole);
    assert.strictEqual(four.matchScore, 100);
    assert.strictEqual(four.scoreDisplay, "100% (Verified skills only)");
    assert(four.matchScore >= two.matchScore && two.matchScore >= zero.matchScore);

    const reviewRole = {
        requiredSkills: ["server-side programming", "databases", "frameworks"]
    };
    const review = calculateScore(["Node.js", "PostgreSQL", "Express.js"], reviewRole);
    assert.strictEqual(review.matchScore, null);
    assert.strictEqual(review.evaluationStatus, "NEEDS_REVIEW");
    assert.strictEqual(review.scoreDisplay, "Requirements need review");
});

test("Resume section analyzer detects standard sections accurately and rejects substring false positives", () => {
    const res = analyzeSections("Email: dev@example.com\nSkills: JS\nEducation: B.Tech\nExperience: Intern\nProjects: ATS");
    assert.strictEqual(res.structureScore, 100);
    assert.deepStrictEqual(res.sections, {
        contact: true,
        skills: true,
        education: true,
        experience: true,
        projects: true
    });

    const falsePositives = analyzeSections("Worked on international internal internet projection planning.");
    assert.strictEqual(falsePositives.sections.experience, false);
    assert.strictEqual(falsePositives.sections.projects, false);
    assert.strictEqual(falsePositives.sections.contact, false);

    // Prose sentences mentioning "internship", "experience", or "projects" must not trigger fake sections
    const proseResume = analyzeSections(
        "Summary: Motivated Computer Science student looking for an internship to gain experience and build real-world projects.\n" +
        "Education: B.Tech in CS (2022 - 2026)"
    );
    assert.strictEqual(proseResume.sections.experience, false);
    assert.strictEqual(proseResume.sections.projects, false);
    assert.strictEqual(proseResume.sections.skills, false);
    assert.strictEqual(proseResume.signals.estimatedExperienceYears, 0, "Education years must not count as work experience");

    // Experience section merges overlapping spans and distinguishes proven vs listed-only skills
    const experienced = analyzeSections(
        "Experience:\n" +
        "Backend Engineer, Acme (2021 - 2024)\n" +
        "- Built Node.js microservices and PostgreSQL pipelines.\n" +
        "Contract Advisor (2022 - 2023)\n" +
        "Skills: Node.js, PostgreSQL, Docker, Kubernetes\n" +
        "Education: B.Tech 2017 - 2021"
    );
    assert.strictEqual(experienced.sections.experience, true);
    assert.strictEqual(experienced.sections.skills, true);
    assert.strictEqual(experienced.signals.estimatedExperienceYears, 3, "Overlapping 2021-2024 + 2022-2023 should merge to 3 yrs and exclude 2017-2021 degree");
});
