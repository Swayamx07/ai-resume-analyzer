process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-degraded-mode";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const mongoose = require("mongoose");

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-degraded-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = TEST_UPLOAD_DIR;
const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p106`;

// Stub utils/aiFeedback.js to simulate a failing 503 Groq outage
const realAi = require("../utils/aiFeedback");
const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
const failingStub = async () => {
    throw new realAi.AiServiceError(
        "Groq service temporarily unavailable (503 Service Unavailable) after 2 retries.",
        { status: 503, code: "GROQ_UNAVAILABLE", retryable: true }
    );
};
Object.assign(failingStub, realAi);
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: failingStub
};

const app = require("../index");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");

function buildSyntheticPdf() {
    const streamBody = "BT\n/F1 11 Tf\n50 750 Td\n(Skills: JavaScript, React, Node.js, MongoDB) Tj\nET";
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
let token;

test.before(async () => {
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();

    await JobRole.create({
        roleKey: "full-stack-developer",
        title: "Full Stack Developer",
        displayTitle: "Full Stack Developer",
        normalizedTitle: "full stack developer",
        sourceRows: [101, 275],
        requiredSkills: ["javascript", "react", "node.js", "mongodb", "python", "devops"],
        mergedRequiredSkills: ["javascript", "react", "node.js", "mongodb", "python", "devops"],
        optionalSkills: [],
        certifications: [],
        verifiableSkillCount: 5,
        unverifiableRequirements: ["devops"],
        needsDataReview: true,
        canReliablyEvaluate: true
    });

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Degraded Tester", email: "degraded@example.com", password: "Password123!" })
    });
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "degraded@example.com", password: "Password123!" })
    });
    token = (await loginRes.json()).token;
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
    fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

test("P1-06 integration: POST /api/analyze degrades gracefully to local fallback coaching on Groq outage and guards legacy scripts", async () => {
    const form = new FormData();
    form.append("resume", new Blob([buildSyntheticPdf()], { type: "application/pdf" }), "degraded.pdf");
    form.append("roleKey", "full-stack-developer");
    form.append("aiConsent", "true");

    const res = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.matchScore, 80); // 4/5 concrete skills matched (python missing, devops excluded)
    assert.strictEqual(body.evaluationStatus, "PARTIAL_EVALUATION");
    assert.deepStrictEqual(body.missingSkills, ["python"]);
    assert.strictEqual(body.aiProcessingStatus, "local_fallback_error");
    assert.strictEqual(body.aiProvider, "local");
    assert.strictEqual(body.aiFeedback?.generatedBy, "deterministic_local");
    assert(body.aiFeedback?.summary);
    assert(Array.isArray(body.aiFeedback?.weaknesses) && body.aiFeedback.weaknesses.length > 0);
    assert.strictEqual(body.aiError.status, 503);
    assert.strictEqual(body.aiError.code, "GROQ_UNAVAILABLE");
    assert.strictEqual(body.aiError.retryable, true);

    const saved = await Resume.findById(body._id).lean();
    assert(saved);
    assert.strictEqual(saved.matchScore, 80);
    assert.strictEqual(saved.aiProcessingStatus, "local_fallback_error");
    assert.strictEqual(saved.aiFeedback?.generatedBy, "deterministic_local");

    // Confirm legacy destructive scripts refuse unguarded invocation
    const importJobs = require("../scripts/importJobs");
    await assert.rejects(() => importJobs([]), /deprecated and destructive/i);
    const convertJobs = require("../scripts/convertJobs");
    assert.throws(() => convertJobs([]), /deprecated/i);
});
