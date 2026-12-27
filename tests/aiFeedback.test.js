const test = require("node:test");
const assert = require("node:assert");

const generateFeedback = require("../utils/aiFeedback");
const { AiServiceError, sanitizeErrorMessage, parseAndValidateFeedback } = generateFeedback;

test("P1-06: validates missing config/input and redacts Groq secrets on 401/403/429 without retrying", async () => {
    const prevKey = process.env.GROQ_API_KEY;
    const prevModel = process.env.GROQ_MODEL;

    try {
        delete process.env.GROQ_API_KEY;
        process.env.GROQ_MODEL = "openai/gpt-oss-120b";
        await assert.rejects(
            () => generateFeedback("Valid resume text", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "GROQ_API_KEY_MISSING"
        );

        process.env.GROQ_API_KEY = "gsk_TestFakeKey1234567890123456";
        delete process.env.GROQ_MODEL;
        await assert.rejects(
            () => generateFeedback("Valid resume text", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "GROQ_MODEL_MISSING"
        );

        process.env.GROQ_MODEL = "openai/gpt-oss-120b";
        await assert.rejects(
            () => generateFeedback("   ", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "INVALID_RESUME_TEXT"
        );

        // Secret redaction
        const sanitized = sanitizeErrorMessage(
            "Request failed with gsk_FakeSecretKey123456789012 and Bearer mySecretToken123"
        );
        assert(!sanitized.includes("gsk_FakeSecretKey"));
        assert(!sanitized.includes("mySecretToken123"));
        assert(sanitized.includes("[REDACTED]"));

        // 429 rate-limit must fail fast (1 call only, never waste quota retrying)
        let calls429 = 0;
        const mock429 = {
            chat: {
                completions: {
                    create: async () => {
                        calls429++;
                        const err = new Error("429 rate_limit_exceeded quota exceeded");
                        err.status = 429;
                        throw err;
                    }
                }
            }
        };
        await assert.rejects(
            () => generateFeedback("Resume text", "Full Stack Developer", { client: mock429, retryDelayMs: 5 }),
            (err) => err instanceof AiServiceError && err.status === 429 && err.code === "GROQ_RATE_LIMITED" && !err.retryable
        );
        assert.strictEqual(calls429, 1);

        // 404 model unavailable fails fast
        let calls404 = 0;
        const mock404 = {
            chat: {
                completions: {
                    create: async () => {
                        calls404++;
                        const err = new Error("404 model_not_found");
                        err.status = 404;
                        throw err;
                    }
                }
            }
        };
        await assert.rejects(
            () => generateFeedback("Resume text", "Full Stack Developer", { client: mock404, retryDelayMs: 5 }),
            (err) => err instanceof AiServiceError && err.code === "GROQ_MODEL_UNAVAILABLE" && !err.retryable
        );
        assert.strictEqual(calls404, 1);
    } finally {
        if (prevKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GROQ_MODEL;
        else process.env.GROQ_MODEL = prevModel;
    }
});

test("P1-06: retries transient 503 up to bound, verifies fetch adapter, and enforces deterministic timeout", async () => {
    const prevKey = process.env.GROQ_API_KEY;
    const prevModel = process.env.GROQ_MODEL;
    process.env.GROQ_API_KEY = "gsk_UnitTestFakeKey1234567890";
    process.env.GROQ_MODEL = "openai/gpt-oss-120b";

    try {
        // 503 succeeds on 3rd attempt via default fetch path
        let attempts = 0;
        let capturedPayload = null;
        const mockFetch = async (url, reqInit) => {
            attempts++;
            assert.strictEqual(url, "https://api.groq.com/openai/v1/chat/completions");
            assert.strictEqual(reqInit.headers.Authorization, "Bearer gsk_UnitTestFakeKey1234567890");
            capturedPayload = JSON.parse(reqInit.body);
            if (attempts < 3) {
                return {
                    ok: false,
                    status: 503,
                    text: async () => JSON.stringify({ error: { message: "Service unavailable" } })
                };
            }
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({
                    choices: [{
                        finish_reason: "stop",
                        message: {
                            content: JSON.stringify({
                                summary: "Strong backend engineer.",
                                strengths: ["Node.js", "MongoDB"],
                                missingSkills: ["Docker"],
                                suggestions: ["Quantify impact"],
                                careerAdvice: "Build production projects."
                            })
                        }
                    }]
                })
            };
        };

        const out = await generateFeedback("Resume text", "Full Stack Developer", {
            fetcher: mockFetch,
            max503Retries: 2,
            retryDelayMs: 5
        });
        assert.strictEqual(attempts, 3);
        assert.strictEqual(capturedPayload.model, "openai/gpt-oss-120b");
        assert.deepStrictEqual(capturedPayload.response_format, { type: "json_object" });
        assert.strictEqual(out.summary, "Strong backend engineer.");

        // Strips <think> reasoning tags safely before JSON parsing
        const fromThinkBlock = parseAndValidateFeedback(
            "<think>Evaluating skills {" + "\"ignored\":true}</think>\n" +
            JSON.stringify({
                summary: "Solid profile.",
                strengths: ["TypeScript"],
                missingSkills: [],
                suggestions: ["Add metrics"],
                careerAdvice: "Keep building."
            }),
            "stop"
        );
        assert.strictEqual(fromThinkBlock.summary, "Solid profile.");

        // Hanging promise triggers GROQ_TIMEOUT cleanly without waiting indefinitely
        const mockHanging = {
            chat: {
                completions: {
                    create: (_payload, { signal }) => new Promise((_, reject) => {
                        signal.addEventListener("abort", () => {
                            const err = new Error("Aborted");
                            err.name = "AbortError";
                            reject(err);
                        });
                    })
                }
            }
        };
        await assert.rejects(
            () => generateFeedback("Resume text", "Full Stack Developer", {
                client: mockHanging,
                timeoutMs: 40,
                totalDeadlineMs: 120,
                max503Retries: 1,
                retryDelayMs: 5
            }),
            (err) => err instanceof AiServiceError && err.status === 504 && err.code === "GROQ_TIMEOUT"
        );

        // Rejects content-filtered or incomplete JSON without fake fallback
        assert.throws(
            () => parseAndValidateFeedback("{\"summary\":\"ok\"}", "stop"),
            (err) => err instanceof AiServiceError && err.code === "GROQ_INCOMPLETE_RESPONSE"
        );
        assert.throws(
            () => parseAndValidateFeedback("{}", "content_filter"),
            (err) => err instanceof AiServiceError && err.code === "GROQ_CONTENT_BLOCKED"
        );

        // Prompt includes structured deterministic audit findings when analysisContext is passed
        let sentMessages = null;
        const mockWithAudit = {
            chat: {
                completions: {
                    create: async (payload) => {
                        sentMessages = payload.messages;
                        return {
                            choices: [{
                                finish_reason: "stop",
                                message: {
                                    content: JSON.stringify({
                                        summary: "Aligned summary.",
                                        strengths: ["Node.js"],
                                        missingSkills: ["Docker", "PostgreSQL"],
                                        suggestions: ["Containerize an API using Docker."],
                                        careerAdvice: "Close the database and container gaps."
                                    })
                                }
                            }]
                        };
                    }
                }
            }
        };
        const aligned = await generateFeedback("Resume text with Node.js", "Backend Developer", {
            client: mockWithAudit,
            analysisContext: {
                analysisMode: "job_description",
                evaluationStatus: "COMPLETE_EVALUATION",
                matchScore: 67,
                compositeScore: 71,
                matchedSkills: ["Node.js"],
                missingSkills: ["Docker", "PostgreSQL"],
                missingSections: ["experience"],
                readinessImprovements: ["Add measurable impact metrics."]
            }
        });
        assert.strictEqual(aligned.summary, "Aligned summary.");
        const userMsg = sentMessages.find((m) => m.role === "user").content;
        assert(userMsg.includes("<deterministic_audit>"));
        assert(userMsg.includes("Missing Verified Skills / Gaps: Docker, PostgreSQL"));
        assert(userMsg.includes("Missing Resume Sections: experience"));
        assert(userMsg.includes("Verified Match Score: 67%"));
    } finally {
        if (prevKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GROQ_MODEL;
        else process.env.GROQ_MODEL = prevModel;
    }
});
