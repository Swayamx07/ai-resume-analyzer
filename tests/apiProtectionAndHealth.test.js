process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-api-protection";

const test = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");

const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p204`;

const app = require("../index");
const logger = require("../utils/logger");

let server;
let baseUrl;

test.before(async () => {
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    const customApp = app.createApp({
        allowedOrigins: ["http://localhost:5173"],
        rateLimits: {
            api: { windowMs: 60_000, max: 50 },
            auth: { windowMs: 60_000, max: 3 },
            analyze: { windowMs: 60_000, max: 2 }
        }
    });
    await new Promise((resolve) => {
        server = customApp.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await mongoose.disconnect();
    }
});

test("P2-04 & P2-06: security headers, CORS, JSON limits, health/ready, rate limits, and log redaction", async () => {
    // 1. Health & Readiness
    const health = await fetch(`${baseUrl}/health`);
    assert.strictEqual(health.status, 200);
    assert(health.headers.get("x-request-id"), "Expected X-Request-Id header");
    assert.strictEqual(health.headers.get("x-content-type-options"), "nosniff");
    const healthBody = await health.json();
    assert.strictEqual(healthBody.status, "ok");

    const ready = await fetch(`${baseUrl}/ready`);
    assert.strictEqual(ready.status, 200);
    const readyBody = await ready.json();
    assert.strictEqual(readyBody.status, "ready");
    assert.strictEqual(readyBody.db, "connected");
    assert(typeof readyBody.metrics.requestsTotal === "number");

    // 2. CORS disallowed origin
    const badCors = await fetch(`${baseUrl}/health`, {
        headers: { Origin: "https://evil-site.example.com" }
    });
    assert.strictEqual(badCors.status, 403);
    const corsBody = await badCors.json();
    assert.strictEqual(corsBody.code, "CORS_FORBIDDEN");

    // 3. Payload size limit (> 256kb JSON) & malformed JSON
    const oversizedJson = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "a@b.com", password: "x".repeat(300_000) })
    });
    assert.strictEqual(oversizedJson.status, 413);

    const malformedJson = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad json"
    });
    assert.strictEqual(malformedJson.status, 400);

    // 4. Unknown route returns structured 404
    const notFound = await fetch(`${baseUrl}/does-not-exist`);
    assert.strictEqual(notFound.status, 404);
    assert.strictEqual((await notFound.json()).code, "NOT_FOUND");

    // 5. Rate limiter triggers 429 on auth after 3 requests
    for (let i = 0; i < 3; i++) {
        await fetch(`${baseUrl}/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "rate@example.com", password: "Password123!" })
        });
    }
    const limited = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "rate@example.com", password: "Password123!" })
    });
    assert.strictEqual(limited.status, 429);
    assert(limited.headers.get("retry-after"));
    assert.strictEqual((await limited.json()).code, "RATE_LIMIT_EXCEEDED");

    // 6. Structured log redaction strips secrets and resume text
    const redacted = logger.redactValue("", {
        password: "SecretPassword!",
        token: "jwt.secret.token",
        resumeText: "Private personal resume details",
        url: "https://api.example.com?app_key=mySecretAppKey123&key=AIzaFakeSecretKey1234567890",
        header: "Bearer gsk_FakeGroqSecretKey1234567890"
    });
    assert.strictEqual(redacted.password, "[REDACTED]");
    assert.strictEqual(redacted.token, "[REDACTED]");
    assert.strictEqual(redacted.resumeText, "[REDACTED]");
    assert(!redacted.url.includes("mySecretAppKey123"));
    assert(!redacted.url.includes("AIzaFakeSecretKey"));
    assert(!redacted.header.includes("gsk_FakeGroqSecretKey"));
});
