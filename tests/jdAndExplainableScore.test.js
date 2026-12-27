const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const { analyzeJobDescription } = require("../utils/jdAnalyzer");
const calculateScore = require("../utils/calculateScore");
const extractTextFromPDF = require("../utils/pdfParser");
const { generateResumePdfReport } = require("../utils/pdfReportGenerator");

test("P3-01: analyzeJobDescription extracts required vs preferred skills, experience, and education without fabricating", () => {
    const jd = `
Senior Backend Engineer
Requirements:
- 3+ years of experience building scalable microservices
- Bachelor's degree in Computer Science or equivalent
- Strong proficiency in Node.js, TypeScript, PostgreSQL, and Docker
- Experience with REST APIs and cloud platforms

Preferred:
- Experience with Kubernetes and Redis
    `;

    const parsed = analyzeJobDescription(jd);
    assert(parsed.requiredSkills.includes("Node.js"));
    assert(parsed.requiredSkills.includes("TypeScript"));
    assert(parsed.requiredSkills.includes("PostgreSQL"));
    assert(parsed.requiredSkills.includes("Docker"));
    assert(parsed.requiredSkills.includes("REST API"));
    // Never invent absent skills
    assert.strictEqual(parsed.requiredSkills.includes("Java"), false);
    assert.strictEqual(parsed.requiredSkills.includes("Angular"), false);

    assert(parsed.preferredSkills.includes("Kubernetes"));
    assert(parsed.preferredSkills.includes("Redis"));
    assert(parsed.unverifiableRequirements.includes("cloud platforms"));
    assert(parsed.experienceRequirements.some((line) => /3\+ years/i.test(line)));
    assert(parsed.educationRequirements.some((line) => /Bachelor/i.test(line)));

    const score = calculateScore(["Node.js", "TypeScript", "PostgreSQL", "Kubernetes"], {
        requiredSkills: [...parsed.requiredSkills, ...parsed.unverifiableRequirements],
        optionalSkills: parsed.preferredSkills
    });
    assert.strictEqual(score.evaluationStatus, "PARTIAL_EVALUATION");
    assert(score.formulaExplanation.includes("verifiable required skill"));
    assert.deepStrictEqual(score.matchedOptionalSkills, ["Kubernetes"]);
    assert.deepStrictEqual(score.missingOptionalSkills, ["Redis"]);

    // Boilerplate company intro & benefits should not pollute requiredSkills; vacancyFit checks experience/education
    const noisyJd = `
About Our Company:
We have 50 years of retail heritage using Go, Kafka, and Ruby internally.

Requirements:
- 4+ years of backend software development experience
- Bachelor's degree in Computer Science
- Strong knowledge of Node.js and PostgreSQL with System Design

Benefits:
- Competitive pay and AWS learning stipends
    `;
    const noisyParsed = analyzeJobDescription(noisyJd);
    assert.strictEqual(noisyParsed.requiredSkills.includes("Go"), false, "About Us stack must not become required skill");
    assert.strictEqual(noisyParsed.requiredSkills.includes("Kafka"), false);
    assert.strictEqual(noisyParsed.requiredSkills.includes("AWS"), false, "Benefits line must not become required skill");
    assert(noisyParsed.requiredSkills.includes("Node.js"));
    assert(noisyParsed.importantKeywords.includes("System Design"));
    assert.strictEqual(noisyParsed.minExperienceYears, 4);
    assert.strictEqual(noisyParsed.requiredEducationLevel, "Bachelor's / B.Tech");

    const { evaluateVacancyFit } = require("../utils/jdAnalyzer");
    const analyzeSections = require("../utils/resumeSectionAnalyzer");
    const juniorSections = analyzeSections(
        "Experience:\nBackend Intern (2024 - 2025)\nEducation: B.Tech in Computer Science"
    );
    const fit = evaluateVacancyFit({ jdDetails: noisyParsed, sectionAnalysis: juniorSections });
    assert.strictEqual(fit.experience.status, "gap");
    assert.strictEqual(fit.education.status, "met");
});

test("P3-05 unit: generateResumePdfReport emits valid multi-section PDF readable by pdf-parse", async () => {
    const buffer = generateResumePdfReport({
        fileName: "alex-resume.pdf",
        role: "Full Stack Developer",
        analysisMode: "role_template",
        roleKey: "full-stack-developer",
        roleSourceRows: [101, 275],
        matchScore: 75,
        scoreDisplay: "75% (Verified skills only)",
        evaluationStatus: "PARTIAL_EVALUATION",
        scoreFormulaExplanation: "9 of 12 verifiable required skill(s) matched (75%; 3 unverifiable requirement(s) excluded).",
        structureScore: 100,
        detectedSkills: ["JavaScript", "React", "Node.js"],
        matchedSkills: ["javascript", "react", "node.js"],
        missingSkills: ["django", "python"],
        unverifiableRequirements: ["devops", "back-end technologies"],
        aiFeedback: {
            summary: "Strong full-stack foundation.",
            strengths: ["React UI", "Node.js APIs"],
            suggestions: ["Add Python/Django projects"],
            careerAdvice: "Target backend depth."
        },
        recommendedJobs: [
            { title: "Full Stack Developer", matchPercentage: 75, scoreDisplay: "75% (Verified skills only)" }
        ],
        createdAt: new Date("2026-12-13T10:00:00Z")
    });

    assert(buffer.subarray(0, 8).toString("ascii").startsWith("%PDF-1.4"));
    const tmpFile = path.join(os.tmpdir(), `report-check-${process.pid}.pdf`);
    fs.writeFileSync(tmpFile, buffer);
    try {
        const extracted = await extractTextFromPDF(tmpFile);
        assert(extracted.includes("ATS Resume Analysis Report"));
        assert(extracted.includes("Full Stack Developer"));
        assert(extracted.includes("75% (Verified skills only)"));
        assert(extracted.includes("Evaluation Limitation"));
        assert(extracted.includes("Strong full-stack foundation."));
    } finally {
        fs.unlinkSync(tmpFile);
    }
});
