process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-concurrency-p207";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const mongoose = require("mongoose");

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-p207-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = TEST_UPLOAD_DIR;
const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p207`;

// Controlled Groq mock reacting to sanitized project highlights or role context under concurrency
const realAi = require("../utils/aiFeedback");
const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
const dynamicAiStub = async (sanitizedInput) => {
    const serialized = typeof sanitizedInput === "string" ? sanitizedInput : JSON.stringify(sanitizedInput || {});
    if (serialized.includes("SIMULATE_429")) {
        throw new realAi.AiServiceError("Groq quota exceeded (429)", { status: 429, code: "GROQ_RATE_LIMITED", retryable: false });
    }
    if (serialized.includes("SIMULATE_503")) {
        throw new realAi.AiServiceError("Groq unavailable (503)", { status: 503, code: "GROQ_UNAVAILABLE", retryable: true });
    }
    if (serialized.includes("SIMULATE_TIMEOUT")) {
        throw new realAi.AiServiceError("Groq timed out (504)", { status: 504, code: "GROQ_TIMEOUT", retryable: true });
    }
    await new Promise((r) => setTimeout(r, 25));
    return {
        summary: "Concurrent test feedback.",
        strengths: ["JavaScript", "Node.js"],
        weaknesses: ["Missing Python proof"],
        projectImprovements: ["Add throughput metrics"],
        experienceImprovements: ["Clarify API ownership"],
        atsImprovements: ["Develop Python project experience"],
        missingSkills: ["Python"],
        suggestions: ["Add tests"],
        careerAdvice: "Keep scaling.",
        generatedBy: "groq_llm",
        aiModel: "openai/gpt-oss-20b"
    };
};
Object.assign(dynamicAiStub, realAi);
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: dynamicAiStub
};

const app = require("../index");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");

function buildPdf(lines) {
    const lineList = Array.isArray(lines) ? lines : [lines];
    const ops = ["BT", "/F1 11 Tf", "50 750 Td"];
    lineList.forEach((line, idx) => {
        const escaped = String(line).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
        if (idx > 0) ops.push("0 -14 Td");
        ops.push(`(${escaped}) Tj`);
    });
    ops.push("ET");
    const streamBody = ops.join("\n");
    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
        `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, "utf8")} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const o of objects) { offsets.push(Buffer.byteLength(pdf)); pdf += o; }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 6\n0000000000 65535 f \n` + offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(pdf, "utf8");
}

let server;
let baseUrl;
let tokenA;
let tokenB;

test.before(async () => {
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();

    await JobRole.create({
        roleKey: "full-stack-developer",
        title: "Full Stack Developer",
        displayTitle: "Full Stack Developer",
        normalizedTitle: "full stack developer",
        requiredSkills: ["javascript", "react", "node.js", "mongodb", "python"],
        mergedRequiredSkills: ["javascript", "react", "node.js", "mongodb", "python"],
        optionalSkills: [],
        certifications: [],
        verifiableSkillCount: 5,
        unverifiableRequirements: [],
        needsDataReview: false,
        canReliablyEvaluate: true
    });

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    for (const [name, email] of [["User A", "conc-a@example.com"], ["User B", "conc-b@example.com"]]) {
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password: "Password123!" })
        });
    }
    tokenA = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "conc-a@example.com", password: "Password123!" })
    })).json()).token;
    tokenB = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "conc-b@example.com", password: "Password123!" })
    })).json()).token;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

test("P2-07: concurrent uploads, duplicate requests, AI 429/503/timeout partial failures, malformed PDFs, and DB disconnect", async () => {
    function sendAnalyze(jwtToken, buf, name) {
        const form = new FormData();
        form.append("resume", new Blob([buf], { type: "application/pdf" }), name);
        form.append("roleKey", "full-stack-developer");
        form.append("aiConsent", "true");
        return fetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${jwtToken}` },
            body: form
        });
    }

    const jobs = [
        sendAnalyze(tokenA, buildPdf("Skills: JavaScript, React, Node.js, MongoDB"), "a1.pdf"),
        sendAnalyze(tokenA, buildPdf("Skills: JavaScript, React, Node.js, MongoDB"), "a1-dup.pdf"),
        sendAnalyze(tokenA, buildPdf(["Skills: JavaScript, React", "Projects:", "Built SIMULATE_429 demo tool"]), "a-429.pdf"),
        sendAnalyze(tokenB, buildPdf(["Skills: Node.js, MongoDB", "Projects:", "Built SIMULATE_503 demo tool"]), "b-503.pdf"),
        sendAnalyze(tokenB, buildPdf(["Skills: Python", "Projects:", "Built SIMULATE_TIMEOUT demo tool"]), "b-timeout.pdf"),
        sendAnalyze(tokenA, Buffer.from("%PDF-1.4\ncorrupt-payload"), "a-corrupt.pdf"),
        sendAnalyze(tokenB, Buffer.from("<html>spoof</html>"), "b-spoof.pdf"),
        sendAnalyze(tokenB, buildPdf("Skills: JavaScript, React, Node.js, MongoDB, Python"), "b-100.pdf")
    ];

    const responses = await Promise.all(jobs);
    const bodies = await Promise.all(responses.map((r) => r.json()));

    // Valid & AI-degraded calls succeed with deterministic scores
    assert.strictEqual(responses[0].status, 200);
    assert.strictEqual(bodies[0].matchScore, 80);
    assert(bodies[0].aiFeedback?.summary);
    assert.strictEqual(bodies[0].aiProcessingStatus, "groq_success");

    assert.strictEqual(responses[1].status, 200);
    assert.strictEqual(bodies[1].matchScore, 80);

    assert.strictEqual(responses[2].status, 200);
    assert.strictEqual(bodies[2].matchScore, 40);
    assert.strictEqual(bodies[2].aiProcessingStatus, "local_fallback_error");
    assert.strictEqual(bodies[2].aiFeedback?.generatedBy, "deterministic_local");
    assert.strictEqual(bodies[2].aiError.code, "GROQ_RATE_LIMITED");

    assert.strictEqual(responses[3].status, 200);
    assert.strictEqual(bodies[3].matchScore, 40);
    assert.strictEqual(bodies[3].aiProcessingStatus, "local_fallback_error");
    assert.strictEqual(bodies[3].aiFeedback?.generatedBy, "deterministic_local");
    assert.strictEqual(bodies[3].aiError.code, "GROQ_UNAVAILABLE");

    assert.strictEqual(responses[4].status, 200);
    assert.strictEqual(bodies[4].matchScore, 20);
    assert.strictEqual(bodies[4].aiProcessingStatus, "local_fallback_error");
    assert.strictEqual(bodies[4].aiFeedback?.generatedBy, "deterministic_local");
    assert.strictEqual(bodies[4].aiError.code, "GROQ_TIMEOUT");

    // Malformed & spoofed PDFs reject cleanly under concurrent load
    assert.strictEqual(responses[5].status, 400);
    assert.strictEqual(responses[6].status, 400);

    assert.strictEqual(responses[7].status, 200);
    assert.strictEqual(bodies[7].matchScore, 100);

    // Zero leaked temp files after concurrent batch
    assert.deepStrictEqual(fs.readdirSync(TEST_UPLOAD_DIR), []);

    // Per-user isolation holds under concurrency (User A has 3 saved resumes, User B has 3)
    const histA = await (await fetch(`${baseUrl}/resumes`, { headers: { Authorization: `Bearer ${tokenA}` } })).json();
    const histB = await (await fetch(`${baseUrl}/resumes`, { headers: { Authorization: `Bearer ${tokenB}` } })).json();
    assert.strictEqual(histA.length, 3);
    assert.strictEqual(histB.length, 3);
    assert.strictEqual(await Resume.countDocuments(), 6);

    // Clean isolated DB before testing disconnect
    await mongoose.connection.dropDatabase();

    // Simulate MongoDB disconnection -> /api/ready returns 503, /api/health stays 200, API handles failure safely
    await mongoose.disconnect();
    const readyDown = await fetch(`${baseUrl}/ready`);
    assert.strictEqual(readyDown.status, 503);
    assert.strictEqual((await readyDown.json()).status, "not_ready");

    const healthUp = await fetch(`${baseUrl}/health`);
    assert.strictEqual(healthUp.status, 200);
});
