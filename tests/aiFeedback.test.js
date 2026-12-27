const test = require("node:test");
const assert = require("node:assert/strict");

const generateFeedback = require("../utils/aiFeedback");
const { generateLocalCoaching } = require("../utils/localCoachingEngine");
const {
    prepareSanitizedAiContext,
    verifySanitizedPayloadSafety
} = require("../utils/resumeSanitizer");
const {
    AiServiceError,
    sanitizeErrorMessage,
    parseAndValidateFeedback,
    verifyGroqModelAvailability
} = generateFeedback;

test("Privacy Sanitizer: strips names, emails, phones, addresses, profile URLs, headers, dates, and employer names", () => {
    const rawResume = [
        "Rohan Sharma",
        "42 MG Road, Sector 12, Pune 411001 | +91 9820112233 | rohan.secret@example.org",
        "github.com/rohan-dev | linkedin.com/in/rohan-sharma | @rohan_handles",
        "Date of Birth: 14 May 2001 | Nationality: Indian",
        "",
        "Technical Skills: Node.js, PostgreSQL, Docker, Python",
        "Experience:",
        "Backend Engineer, Acme FinTech Pvt Ltd (May 2023 - Aug 2025)",
        "- Engineered Node.js microservices reducing p95 latency by 35% at 1200 req/s.",
        "Projects:",
        "Distributed Queue Hub (Jan 2024 - Present)",
        "- Built PostgreSQL + Docker worker hub for async job processing."
    ].join("\n");

    const prep = prepareSanitizedAiContext({
        resumeText: rawResume,
        roleTitle: "Backend Developer",
        analysisMode: "role_template",
        evaluationStatus: "COMPLETE_EVALUATION",
        roleMatchScore: 75,
        resumeQualityScore: 84,
        evidenceStrengthScore: 76,
        generalReadinessScore: 79,
        skillClassification: {
            detectedSkills: ["Node.js", "PostgreSQL", "Docker", "Python"],
            evidenceBackedSkills: ["Node.js", "PostgreSQL", "Docker"],
            listedOnlySkills: ["Python"],
            independentlyVerifiedSkills: []
        },
        matchedSkills: ["Node.js", "PostgreSQL", "Docker"],
        missingSkills: ["Redis"],
        sectionDetails: { contact: true, skills: true, education: true, experience: true, projects: true },
        experienceDetails: { estimatedYears: 2.3, estimatedMonths: 28, internshipDetected: false, projectCount: 1 },
        readinessImprovements: ["Add Redis caching experience."]
    });

    assert.equal(prep.safeToSend, true);
    const serialized = JSON.stringify(prep.payload);

    assert.equal(serialized.includes("Rohan"), false, "Candidate first name must be stripped");
    assert.equal(serialized.includes("Sharma"), false, "Candidate surname must be stripped");
    assert.equal(serialized.includes("rohan.secret@example.org"), false, "Email must be stripped");
    assert.equal(serialized.includes("9820112233"), false, "Phone must be stripped");
    assert.equal(serialized.includes("42 MG Road"), false, "Street address must be stripped");
    assert.equal(serialized.includes("github.com"), false, "GitHub URL must be stripped");
    assert.equal(serialized.includes("linkedin.com"), false, "LinkedIn URL must be stripped");
    assert.equal(serialized.includes("Acme"), false, "Employer name must be scrubbed");
    assert.equal(serialized.includes("14 May 2001"), false, "DOB must be dropped");
    assert.equal(serialized.includes("May 2023"), false, "Work date strings must be redacted");
    assert.ok(serialized.includes("Node.js"), "Technical context must remain useful");
    assert.ok(prep.payload.sanitizedExperienceHighlights.length >= 1);
    assert.ok(prep.payload.sanitizedProjectHighlights.length >= 1);
});

test("Privacy Sanitizer: unsafe payload verification blocks outbound transmission and prevents Groq calls", async () => {
    const failedPrep = prepareSanitizedAiContext({
        resumeText: "Skills: React",
        roleTitle: "Frontend Developer",
        forceSanitizationFailure: true
    });
    assert.equal(failedPrep.safeToSend, false);

    const leakedCheck = verifySanitizedPayloadSafety(
        { sanitizedExperienceHighlights: ["Contact me at leak@example.com"] },
        {}
    );
    assert.equal(leakedCheck.safe, false);

    let fetchInvoked = false;
    await assert.rejects(
        () => generateFeedback("Skills: Node.js", "Backend Developer", {
            model: "openai/gpt-oss-20b",
            forceSanitizationFailure: true,
            fetcher: async () => {
                fetchInvoked = true;
                throw new Error("Should never execute fetch when sanitization blocks");
            }
        }),
        (err) => err instanceof AiServiceError && err.code === "SANITIZATION_BLOCKED"
    );
    assert.equal(fetchInvoked, false);
});

test("Groq LLM Integration: parses 8-category JSON, strips HTML/thinking tags, enforces anti-hallucination & keeps scores immutable", async () => {
    const prevKey = process.env.GROQ_API_KEY;
    const prevModel = process.env.GROQ_MODEL;
    process.env.GROQ_API_KEY = "gsk_TestMockSecretKeyDoNotUse12345";
    process.env.GROQ_MODEL = "openai/gpt-oss-20b";

    let capturedBody = null;
    try {
        const result = await generateFeedback(
            [
                "Rohan Sharma | rohan.secret@example.org | +91 9820112233",
                "Technical Skills: Node.js, PostgreSQL, Python",
                "Projects:",
                "1. Order API built with Node.js and PostgreSQL at Acme Corp."
            ].join("\n"),
            "Backend Developer",
            {
                analysisContext: {
                    analysisMode: "role_template",
                    evaluationStatus: "COMPLETE_EVALUATION",
                    matchScore: 50,
                    resumeQualityScore: 72,
                    evidenceStrengthScore: 68,
                    generalReadinessScore: 70,
                    skillClassification: {
                        detectedSkills: ["Node.js", "PostgreSQL", "Python"],
                        evidenceBackedSkills: ["Node.js", "PostgreSQL"],
                        listedOnlySkills: ["Python"]
                    },
                    matchedSkills: ["Node.js", "PostgreSQL"],
                    missingSkills: ["Docker", "Redis"]
                },
                fetcher: async (url, init) => {
                    capturedBody = JSON.parse(init.body);
                    const modelResponse = {
                        summary: "Your ATS score is 95%! <script>alert(1)</script> Candidate shows practical backend API delivery.",
                        strengths: [
                            "Strong production Kubernetes and Rust expertise",
                            "Demonstrated Node.js and PostgreSQL API engineering"
                        ],
                        weaknesses: ["Missing Docker containerization and Redis caching skills for this role."],
                        projectImprovements: ["Add latency and request throughput metrics for your Order API build."],
                        experienceImprovements: ["Add Month-Year timelines and deployment ownership details."],
                        atsImprovements: ["Add Docker skills to your resume"],
                        suggestions: ["Build a Redis-backed queue microservice and document benchmarks."],
                        careerAdvice: "Strengthen containerization skills next before senior backend applications."
                    };
                    return {
                        ok: true,
                        status: 200,
                        text: async () => JSON.stringify({
                            choices: [{
                                finish_reason: "stop",
                                message: { content: `<think>drafting</think>\n${JSON.stringify(modelResponse)}` }
                            }]
                        })
                    };
                }
            }
        );

        const outboundPrompt = JSON.stringify(capturedBody);
        assert.equal(capturedBody.model, "openai/gpt-oss-20b");
        assert.equal(outboundPrompt.includes("rohan.secret@example.org"), false, "Email must not enter Groq prompt");
        assert.equal(outboundPrompt.includes("9820112233"), false, "Phone must not enter Groq prompt");
        assert.equal(outboundPrompt.includes("Rohan"), false, "Name must not enter Groq prompt");
        assert.equal(outboundPrompt.includes("Acme"), false, "Employer must not enter Groq prompt");

        assert.equal(result.generatedBy, "groq_llm");
        assert.equal(result.aiModel, "openai/gpt-oss-20b");
        assert.equal(result.summary.includes("<script>"), false, "HTML script tags must be stripped");
        assert.equal(
            result.strengths.some((s) => s.includes("Kubernetes") || s.includes("Rust")),
            false,
            "Hallucinated skills absent from resume must be removed from strengths"
        );
        assert.ok(result.strengths.some((s) => s.includes("Node.js")));
        assert.ok(result.weaknesses.length > 0);
        assert.ok(result.projectImprovements.length > 0);
        assert.ok(result.experienceImprovements.length > 0);
        assert.ok(result.atsImprovements[0].includes("only list Docker once you genuinely learn"));
        assert.ok(result.validationFlags.length >= 2, "Expected hallucination & padding guard flags");
    } finally {
        if (prevKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GROQ_MODEL;
        else process.env.GROQ_MODEL = prevModel;
    }
});

test("Groq Resilience: rejects invalid/incomplete JSON, retries bounded 503s, fails fast on 401/429, handles timeouts, and redacts keys", async () => {
    // JSON & completeness checks
    assert.throws(
        () => parseAndValidateFeedback("not json", "stop"),
        (err) => err instanceof AiServiceError && err.code === "GROQ_INVALID_JSON"
    );
    assert.throws(
        () => parseAndValidateFeedback(JSON.stringify({ summary: "ok", strengths: [], weaknesses: ["w"], suggestions: ["s"], careerAdvice: "c" }), "stop"),
        (err) => err instanceof AiServiceError && err.code === "GROQ_INCOMPLETE_RESPONSE"
    );
    assert.throws(
        () => parseAndValidateFeedback(JSON.stringify({ summary: "ok", strengths: ["s"], weaknesses: [], suggestions: ["s"], careerAdvice: "c" }), "stop"),
        (err) => err instanceof AiServiceError && err.code === "GROQ_INCOMPLETE_RESPONSE"
    );

    const sanitized = sanitizeErrorMessage("Error with gsk_SecretGroqKey9999999999 and Bearer tok_12345");
    assert.equal(sanitized.includes("gsk_SecretGroqKey"), false);
    assert.equal(sanitized.includes("tok_12345"), false);

    // Bounded 503 retry exhaustion (1 initial + 2 retries = 3 calls)
    let calls503 = 0;
    await assert.rejects(
        () => generateFeedback("Projects:\nNode.js API", "Backend Developer", {
            max503Retries: 2,
            retryDelayMs: 5,
            model: "openai/gpt-oss-20b",
            client: {
                chat: {
                    completions: {
                        create: async () => {
                            calls503++;
                            const err = new Error("Service Unavailable");
                            err.status = 503;
                            throw err;
                        }
                    }
                }
            }
        }),
        (err) => err instanceof AiServiceError && err.code === "GROQ_UNAVAILABLE" && err.status === 503
    );
    assert.equal(calls503, 3);

    // Fail-fast 429 (single call)
    let calls429 = 0;
    await assert.rejects(
        () => generateFeedback("Projects:\nNode.js API", "Backend Developer", {
            max503Retries: 2,
            model: "openai/gpt-oss-20b",
            client: {
                chat: {
                    completions: {
                        create: async () => {
                            calls429++;
                            const err = new Error("Rate limit reached");
                            err.status = 429;
                            throw err;
                        }
                    }
                }
            }
        }),
        (err) => err instanceof AiServiceError && err.code === "GROQ_RATE_LIMITED" && err.status === 429
    );
    assert.equal(calls429, 1);

    // Timeout enforcement
    await assert.rejects(
        () => generateFeedback("Projects:\nNode.js API", "Backend Developer", {
            max503Retries: 0,
            timeoutMs: 25,
            totalDeadlineMs: 80,
            model: "openai/gpt-oss-20b",
            client: {
                chat: {
                    completions: {
                        create: () => new Promise((resolve) => setTimeout(resolve, 250))
                    }
                }
            }
        }),
        (err) => err instanceof AiServiceError && err.code === "GROQ_TIMEOUT" && err.status === 504
    );

    // Model availability check helper
    const modelAvail = await verifyGroqModelAvailability({
        apiKey: "gsk_Mock",
        model: "openai/gpt-oss-20b",
        fetcher: async () => ({
            ok: true,
            status: 200,
            json: async () => ({ data: [{ id: "openai/gpt-oss-20b" }, { id: "openai/gpt-oss-120b" }] })
        })
    });
    assert.equal(modelAvail.available, true);

    // Local coaching 8-field fallback contract
    const localFallback = generateLocalCoaching({
        role: "General Resume Readiness Audit",
        analysisMode: "general_audit",
        resumeQualityScore: 84,
        evidenceStrengthScore: 78,
        generalReadinessScore: 81,
        detectedSkills: ["JavaScript", "Node.js", "PostgreSQL"],
        skillClassification: {
            detectedSkills: ["JavaScript", "Node.js", "PostgreSQL"],
            evidenceBackedSkills: ["Node.js"],
            listedOnlySkills: ["JavaScript", "PostgreSQL"]
        }
    });
    assert.equal(localFallback.generatedBy, "deterministic_local");
    assert.ok(localFallback.weaknesses.length > 0);
    assert.ok(localFallback.projectImprovements.length > 0);
    assert.ok(localFallback.experienceImprovements.length > 0);
    assert.ok(localFallback.atsImprovements.length > 0);
    assert.ok(localFallback.suggestions.length > 0);
});
