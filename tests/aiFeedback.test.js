const test = require("node:test");
const assert = require("node:assert");

const generateFeedback = require("../utils/aiFeedback");
const { AiServiceError, sanitizeErrorMessage, parseAndValidateFeedback } = generateFeedback;

test("P1-06: validates missing config/input and redacts secrets on 401/403/429 without retrying", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;

    try {
        delete process.env.GEMINI_API_KEY;
        process.env.GEMINI_MODEL = "gemini-3.6-flash";
        await assert.rejects(
            () => generateFeedback("Valid resume text", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "GEMINI_API_KEY_MISSING"
        );

        process.env.GEMINI_API_KEY = "AIzaTestFakeKey1234567890123456";
        delete process.env.GEMINI_MODEL;
        await assert.rejects(
            () => generateFeedback("Valid resume text", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "GEMINI_MODEL_MISSING"
        );

        process.env.GEMINI_MODEL = "gemini-3.6-flash";
        await assert.rejects(
            () => generateFeedback("   ", "Backend Developer"),
            (err) => err instanceof AiServiceError && err.code === "INVALID_RESUME_TEXT"
        );

        // Secret redaction
        const sanitized = sanitizeErrorMessage(
            "Request to https://generativelanguage.googleapis.com?key=AIzaFakeSecretKey123456789012 failed Bearer mySecretToken123"
        );
        assert(!sanitized.includes("AIzaFakeSecretKey"));
        assert(!sanitized.includes("mySecretToken123"));
        assert(sanitized.includes("[REDACTED]"));

        // 429 rate-limit must fail fast (1 call only, never waste quota retrying)
        let calls429 = 0;
        const mock429 = {
            models: {
                generateContent: async () => {
                    calls429++;
                    const err = new Error("429 RESOURCE_EXHAUSTED quota exceeded");
                    err.status = 429;
                    throw err;
                }
            }
        };
        await assert.rejects(
            () => generateFeedback("Resume text", "Full Stack Developer", { client: mock429, retryDelayMs: 5 }),
            (err) => err instanceof AiServiceError && err.status === 429 && err.code === "GEMINI_RATE_LIMITED" && !err.retryable
        );
        assert.strictEqual(calls429, 1);

        // 404 model unavailable fails fast
        let calls404 = 0;
        const mock404 = {
            models: {
                generateContent: async () => {
                    calls404++;
                    const err = new Error("404 NOT_FOUND model missing");
                    err.status = 404;
                    throw err;
                }
            }
        };
        await assert.rejects(
            () => generateFeedback("Resume text", "Full Stack Developer", { client: mock404, retryDelayMs: 5 }),
            (err) => err instanceof AiServiceError && err.code === "GEMINI_MODEL_UNAVAILABLE" && !err.retryable
        );
        assert.strictEqual(calls404, 1);
    } finally {
        if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = prevModel;
    }
});

test("P1-06: retries transient 503 up to bound and enforces deterministic request timeout on hanging calls", async () => {
    const prevModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_MODEL = "gemini-3.6-flash";

    try {
        // 503 succeeds on 3rd attempt
        let attempts = 0;
        const mock503ThenOk = {
            models: {
                generateContent: async () => {
                    attempts++;
                    if (attempts < 3) {
                        const err = new Error("503 UNAVAILABLE");
                        err.status = 503;
                        throw err;
                    }
                    return {
                        candidates: [{ finishReason: "STOP" }],
                        text: JSON.stringify({
                            summary: "Strong backend engineer.",
                            strengths: ["Node.js", "MongoDB"],
                            missingSkills: ["Docker"],
                            suggestions: ["Quantify impact"],
                            careerAdvice: "Build production projects."
                        })
                    };
                }
            }
        };
        const out = await generateFeedback("Resume text", "Full Stack Developer", {
            client: mock503ThenOk,
            max503Retries: 2,
            retryDelayMs: 5
        });
        assert.strictEqual(attempts, 3);
        assert.strictEqual(out.summary, "Strong backend engineer.");

        // Hanging promise triggers GEMINI_TIMEOUT cleanly without waiting indefinitely
        const mockHanging = {
            models: {
                generateContent: ({ config }) => new Promise((_, reject) => {
                    config.abortSignal.addEventListener("abort", () => {
                        const err = new Error("Aborted");
                        err.name = "AbortError";
                        reject(err);
                    });
                })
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
            (err) => err instanceof AiServiceError && err.status === 504 && err.code === "GEMINI_TIMEOUT"
        );

        // Rejects safety-blocked or incomplete JSON without fake fallback
        assert.throws(
            () => parseAndValidateFeedback("{\"summary\":\"ok\"}", "STOP"),
            (err) => err instanceof AiServiceError && err.code === "GEMINI_INCOMPLETE_RESPONSE"
        );
        assert.throws(
            () => parseAndValidateFeedback("{}", "SAFETY"),
            (err) => err instanceof AiServiceError && err.code === "GEMINI_CONTENT_BLOCKED"
        );
    } finally {
        if (prevModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = prevModel;
    }
});
