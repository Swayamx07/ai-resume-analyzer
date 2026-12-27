const test = require("node:test");
const assert = require("node:assert");

const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const { resolveCanonicalSkill, getCanonicalKey } = require("../utils/skillResolver");

test("Skill extraction preserves contextual boundaries and rejects single-char false positives", () => {
    const proseOnly =
        "I want to go to the next store to rest after playing a cd and drinking chai with my postman. " +
        "International ui ux cn ai ml generic api usage. Objective-C mobile app over USB-C during R&D Series C option c grade c C-DAC course.";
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

test("Option S2 calculateScore is deterministic, monotonic, and handles NEEDS_REVIEW / PARTIAL_EVALUATION without misleading labels", () => {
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
    assert.strictEqual(four.scoreDisplay, "100% (Concrete skills only)");
    assert(!four.scoreDisplay.toLowerCase().includes("verified"));
    assert(four.matchScore >= two.matchScore && two.matchScore >= zero.matchScore);

    const reviewRole = {
        requiredSkills: ["server-side programming", "databases", "frameworks"]
    };
    const review = calculateScore(["Node.js", "PostgreSQL", "Express.js"], reviewRole);
    assert.strictEqual(review.matchScore, null);
    assert.strictEqual(review.evaluationStatus, "NEEDS_REVIEW");
    assert.strictEqual(review.scoreDisplay, "Requirements need review");
});

test("Resume section & experience extractor supports Month-Year, Year-Year, Present, internships, overlapping spans, multiple projects & degrees", () => {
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

    // Month-Year ("May 2023 - Aug 2025" = 28 mos) + overlapping internship + Present + multi-project + multi-edu
    const refDate = new Date(2026, 11, 1); // Dec 2026
    const richResume = analyzeSections(
        [
            "Email: alex@example.com | github.com/alex",
            "Experience:",
            "Software Engineer, Acme Corp (May 2023 - Aug 2025)",
            "- Engineered REST API services handling 10k req/s.",
            "Backend Developer, CloudCo (Jan 2024 – Present)", // Jan 2024..Dec 2026 overlaps May 2023..Aug 2025 -> combined span May 2023..Dec 2026 = 44 months (3.7 yrs)
            "- Scaled PostgreSQL databases by 40%.",
            "Projects:",
            "1. Distributed Queue Engine",
            "- Implemented Node.js workers with Redis.",
            "2. Telemetry Analytics Portal",
            "- Built React dashboard visualizing p95 latencies.",
            "Education:",
            "M.Tech in Computer Science, IIT Bombay (2021 - 2023)",
            "B.Tech in Information Technology, NIT Surat (2017 - 2021)"
        ].join("\n"),
        { referenceDate: refDate }
    );
    assert.strictEqual(richResume.signals.estimatedExperienceMonths, 44);
    assert.strictEqual(richResume.signals.estimatedExperienceYears, 3.7);
    assert.strictEqual(richResume.signals.projectCount, 2);
    assert.strictEqual(richResume.signals.educationEntriesCount, 2);
    assert(richResume.signals.detectedDegrees.includes("Master's / M.Tech"));
    assert(richResume.signals.detectedDegrees.includes("Bachelor's / B.Tech"));

    // Short summer internship ("May 2024 - Jul 2024" = 3 months) + year-only fallback ("2022 - 2024" = 24 months)
    const internOnly = analyzeSections(
        "Experience:\nSoftware Engineering Intern, StartupXYZ (May 2024 – Jul 2024)\nEducation:\nB.Tech CS (2021 - 2025)",
        { referenceDate: refDate }
    );
    assert.strictEqual(internOnly.signals.internshipDetected, true);
    assert.strictEqual(internOnly.signals.estimatedExperienceMonths, 3);
    assert.strictEqual(internOnly.signals.estimatedExperienceYears, 0.3);

    const yearOnly = analyzeSections("Experience:\nEngineer, Beta (2022 - 2024)\nEducation:\nB.Tech (2018 - 2022)", { referenceDate: refDate });
    assert.strictEqual(yearOnly.signals.estimatedExperienceMonths, 24);
    assert.strictEqual(yearOnly.signals.estimatedExperienceYears, 2);

    // Undated job line must NEVER invent experience years
    const undated = analyzeSections("Experience:\nSoftware Developer at DemoCorp\n- Worked on APIs\nEducation:\nB.Tech (2020 - 2024)", { referenceDate: refDate });
    assert.strictEqual(undated.signals.estimatedExperienceMonths, 0);
    assert.strictEqual(undated.signals.estimatedExperienceYears, 0);
});
