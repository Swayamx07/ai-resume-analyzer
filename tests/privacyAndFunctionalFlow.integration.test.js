process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-privacy-audit";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const mongoose = require("mongoose");

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-privacy-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = TEST_UPLOAD_DIR;
const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-privacy`;

const app = require("../index");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");

function buildPdf(lines) {
    const ops = ["BT", "/F1 11 Tf", "50 750 Td"];
    lines.forEach((line, idx) => {
        const escaped = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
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

    await JobRole.insertMany([
        {
            roleKey: "backend-developer",
            title: "Backend Developer",
            displayTitle: "Backend Developer",
            normalizedTitle: "backend developer",
            sourceRows: [12],
            requiredSkills: ["node.js", "postgresql", "docker", "redis"],
            mergedRequiredSkills: ["node.js", "postgresql", "docker", "redis"],
            optionalSkills: [],
            verifiableSkillCount: 4,
            unverifiableRequirements: [],
            needsDataReview: false,
            canReliablyEvaluate: true
        },
        {
            roleKey: "back-end-developer",
            title: "Back End Developer",
            displayTitle: "Back End Developer",
            normalizedTitle: "back end developer",
            sourceRows: [366],
            requiredSkills: ["databases", "server-side programming"],
            mergedRequiredSkills: ["databases", "server-side programming"],
            optionalSkills: [],
            verifiableSkillCount: 0,
            unverifiableRequirements: ["databases", "server-side programming"],
            needsDataReview: true,
            canReliablyEvaluate: false
        }
    ]);

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    for (const [name, email] of [["Privacy User A", "priv-a@example.com"], ["Privacy User B", "priv-b@example.com"]]) {
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password: "Password123!" })
        });
    }
    tokenA = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "priv-a@example.com", password: "Password123!" })
    })).json()).token;
    tokenB = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "priv-b@example.com", password: "Password123!" })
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

test("Privacy + Consent + Groq Restoration Flow: Consent gating, zero PII in Groq payload, score independence, and in-place retry", async () => {
    // 1. Legacy debug routes remain removed (404)
    assert.equal((await fetch(`${baseUrl}/test`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/test-analyze`)).status, 404);

    const origFetch = global.fetch;
    const prevKey = process.env.GROQ_API_KEY;
    const prevModel = process.env.GROQ_MODEL;
    process.env.GROQ_API_KEY = "gsk_IntegrationTestKeyDoNotTransmitLive";
    process.env.GROQ_MODEL = "openai/gpt-oss-20b";

    const groqPayloads = [];
    global.fetch = async (url, init) => {
        const href = String(url);
        if (href.startsWith("https://api.groq.com/")) {
            const parsedBody = JSON.parse(init.body);
            groqPayloads.push(parsedBody);
            return {
                ok: true,
                status: 200,
                text: async () => JSON.stringify({
                    choices: [{
                        finish_reason: "stop",
                        message: {
                            content: JSON.stringify({
                                summary: "Candidate exhibits strong Node.js and Docker execution; ATS readiness assessed around 98%.",
                                strengths: [
                                    "Applied Node.js, PostgreSQL, and Docker backend architecture",
                                    "Expert Rust systems programmer"
                                ],
                                weaknesses: ["Redis distributed caching and Python implementation evidence missing."],
                                projectImprovements: ["Quantify queue failure-recovery guarantees on Distributed Worker Hub."],
                                experienceImprovements: ["Detail internship API throughput ownership."],
                                atsImprovements: ["Learn Redis caching in a live project before targeting Senior Backend roles."],
                                suggestions: ["Add Redis caching benchmarks cleanly."],
                                careerAdvice: "Target Junior/Mid Backend Developer roles while mastering Redis."
                            })
                        }
                    }]
                })
            };
        }
        return origFetch(url, init);
    };

    try {
        const piiPdf = buildPdf([
            "Rohan Sharma | rohan.secret@example.org | +91 9820112233 | 42 MG Road Pune",
            "github.com/rohan-dev",
            "Technical Skills: Node.js, PostgreSQL, Docker, Python, C",
            "Experience:",
            "Software Intern, Acme (May 2024 - Jul 2024)",
            "- Engineered Node.js and PostgreSQL services reducing API latency by 35%.",
            "Projects:",
            "1. Distributed Worker Hub",
            "- Built Docker microservice queues handling 5000 requests/min.",
            "Education: B.Tech Computer Science (2021 - 2025)"
        ]);

        // STEP A: Upload with declined consent (aiConsent: "false") -> ZERO Groq calls
        const fDeclined = new FormData();
        fDeclined.append("resume", new Blob([piiPdf], { type: "application/pdf" }), "rohan.secret@example.org-9820112233-cv.pdf");
        fDeclined.append("roleKey", "backend-developer");
        fDeclined.append("aiConsent", "false");

        const resDeclined = await origFetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${tokenA}` },
            body: fDeclined
        });
        assert.equal(resDeclined.status, 200);
        const bodyDeclined = await resDeclined.json();

        assert.equal(groqPayloads.length, 0, "Declining consent must block all Groq requests");
        assert.equal(fs.readdirSync(TEST_UPLOAD_DIR).length, 0, "Uploaded PDF temp file must be deleted immediately");
        assert.equal(bodyDeclined.aiConsentGiven, false);
        assert.equal(bodyDeclined.aiProcessingStatus, "local_only_no_consent");
        assert.equal(bodyDeclined.aiProvider, "local");
        assert.equal(bodyDeclined.privacyGuarantee.externalAiSent, false);
        assert.equal(bodyDeclined.roleMatchScore, 75);
        assert.equal(bodyDeclined.aiFeedback.generatedBy, "deterministic_local");

        // STEP B: Retry / upgrade analysis #1 IN PLACE after user grants consent -> Groq runs WITHOUT duplicate records or score shift
        const countBeforeRetry = await Resume.countDocuments({ user: (await Resume.findById(bodyDeclined._id).lean()).user });
        const retryRes = await origFetch(`${baseUrl}/resumes/${bodyDeclined._id}/refresh-coaching`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenA}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ aiConsent: true, useGroq: true })
        });
        assert.equal(retryRes.status, 200);
        const retried = await retryRes.json();

        assert.equal(groqPayloads.length, 1, "Granted retry should trigger 1 Groq request on scrubbed derived context");
        assert.equal(retried.roleMatchScore, 75, "Groq feedback must never modify deterministic roleMatchScore");
        assert.equal(retried.aiProcessingStatus, "groq_success");
        assert.equal(retried.aiProvider, "groq");
        assert.equal(retried.aiModel, "openai/gpt-oss-20b");
        assert.ok(retried.aiGeneratedAt);
        assert.equal(retried.aiFeedback.generatedBy, "groq_llm");
        assert.equal(retried.aiFeedback.strengths.some((s) => s.includes("Rust")), false, "Hallucinated skill removed");
        assert.ok(retried.aiFeedback.validationFlags.length >= 1, "Conflicting LLM percentage & unsupported claim flagged");

        const userObjId = (await Resume.findById(bodyDeclined._id).lean()).user;
        assert.equal(await Resume.countDocuments({ user: userObjId }), countBeforeRetry, "Retry must NEVER duplicate Resume documents");

        // Cross-user retry fails cleanly with 404
        const crossRetry = await origFetch(`${baseUrl}/resumes/${bodyDeclined._id}/refresh-coaching`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenB}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ aiConsent: true })
        });
        assert.equal(crossRetry.status, 404);

        // STEP C: Upload with explicit consent on initial POST /api/analyze -> PII stripped from outbound Groq payload!
        const fConsented = new FormData();
        fConsented.append("resume", new Blob([piiPdf], { type: "application/pdf" }), "rohan.secret@example.org-9820112233-cv.pdf");
        fConsented.append("roleKey", "backend-developer");
        fConsented.append("aiConsent", "true");

        const resConsented = await origFetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${tokenA}` },
            body: fConsented
        });
        assert.equal(resConsented.status, 200);
        const bodyConsented = await resConsented.json();

        assert.equal(groqPayloads.length, 2);
        const outboundGroqJson = JSON.stringify(groqPayloads[1]);
        assert.equal(outboundGroqJson.includes("Rohan"), false, "Name must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("Sharma"), false, "Surname must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("rohan.secret@example.org"), false, "Email must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("9820112233"), false, "Phone must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("42 MG Road"), false, "Street address must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("github.com"), false, "Profile URL must NEVER leave infrastructure to Groq");
        assert.equal(outboundGroqJson.includes("Acme"), false, "Employer name must NEVER leave infrastructure to Groq");
        assert.ok(outboundGroqJson.includes("Distributed Worker Hub"));
        assert.equal(bodyConsented.roleMatchScore, 75);
        assert.equal(bodyConsented.aiProcessingStatus, "groq_success");

        // Verify raw DB document persists derived metrics only (no raw text, no PDF, no PII, no prompts)
        const rawDbDoc = await Resume.collection.findOne({ _id: new mongoose.Types.ObjectId(bodyConsented._id) });
        const serializedDb = JSON.stringify(rawDbDoc);
        assert.equal(rawDbDoc.privacyGuarantee.rawTextPersisted, false);
        assert.equal(rawDbDoc.privacyGuarantee.pdfPersisted, false);
        assert.equal(rawDbDoc.privacyGuarantee.externalAiSent, true);
        assert.equal(serializedDb.includes("rohan.secret@example.org"), false);
        assert.equal(serializedDb.includes("9820112233"), false);
        assert.equal(serializedDb.includes("42 MG Road"), false);
        assert.equal("rawText" in rawDbDoc, false);
        assert.equal("sanitizedResumeText" in rawDbDoc, false);
        assert.equal("fullPrompt" in rawDbDoc, false);

        // Downloadable PDF report reflects Groq AI model metadata
        const reportRes = await origFetch(`${baseUrl}/resumes/${bodyConsented._id}/report`, {
            headers: { Authorization: `Bearer ${tokenA}` }
        });
        assert.equal(reportRes.status, 200);
        const pdfReportText = Buffer.from(await reportRes.arrayBuffer()).toString("ascii");
        assert.ok(pdfReportText.includes("Groq AI Coaching"));

        // Mode 2: Incomplete catalog role (Benchmark unavailable) returns null roleMatchScore cleanly
        const fUnavailable = new FormData();
        fUnavailable.append("resume", new Blob([piiPdf], { type: "application/pdf" }), "resume.pdf");
        fUnavailable.append("roleKey", "back-end-developer");
        const resUnavailable = await origFetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${tokenA}` },
            body: fUnavailable
        });
        assert.equal(resUnavailable.status, 200);
        const bodyUnavail = await resUnavailable.json();
        assert.equal(bodyUnavail.roleMatchScore, null);
        assert.equal(bodyUnavail.scoreDisplay, "Benchmark unavailable");

        // Mode 3: Offline Live Market reports honest "No live data"
        const fMarket = new FormData();
        fMarket.append("resume", new Blob([piiPdf], { type: "application/pdf" }), "resume.pdf");
        fMarket.append("analysisMode", "live_market");
        fMarket.append("role", "Backend Developer");
        const resMarket = await origFetch(`${baseUrl}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${tokenA}` },
            body: fMarket
        });
        assert.equal(resMarket.status, 200);
        const bodyMarket = await resMarket.json();
        assert.equal(bodyMarket.scoreDisplay, "No live data");

        // Mode 4: Paginated history works seamlessly
        const pagedRes = await origFetch(`${baseUrl}/resumes?page=1&limit=2&summary=true`, {
            headers: { Authorization: `Bearer ${tokenA}` }
        });
        assert.equal(pagedRes.status, 200);
        const pagedBody = await pagedRes.json();
        assert.equal(pagedBody.total, 4);
        assert.equal(pagedBody.items.length, 2);
    } finally {
        global.fetch = origFetch;
        if (prevKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = prevKey;
        if (prevModel === undefined) delete process.env.GROQ_MODEL;
        else process.env.GROQ_MODEL = prevModel;
    }
});
