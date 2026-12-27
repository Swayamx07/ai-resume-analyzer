process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-phase3";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const mongoose = require("mongoose");

const TEST_UPLOAD_DIR = path.join(os.tmpdir(), `ai-resume-analyzer-p3-${process.pid}`);
process.env.UPLOAD_TEMP_DIR = TEST_UPLOAD_DIR;
const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p3`;

const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: async () => ({
        summary: "Solid technical alignment.",
        strengths: ["Node.js", "PostgreSQL"],
        missingSkills: ["Docker"],
        suggestions: ["Highlight production deployment metrics"],
        careerAdvice: "Build cloud automation experience."
    })
};

const app = require("../index");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");

function buildPdf(textLine) {
    const escaped = textLine.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    const streamBody = `BT\n/F1 11 Tf\n50 750 Td\n(${escaped}) Tj\nET`;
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
            roleKey: "full-stack-developer",
            title: "Full Stack Developer",
            displayTitle: "Full Stack Developer",
            normalizedTitle: "full stack developer",
            sourceRows: [101, 275],
            requiredSkills: ["javascript", "react", "node.js", "mongodb", "docker"],
            mergedRequiredSkills: ["javascript", "react", "node.js", "mongodb", "docker"],
            optionalSkills: [],
            verifiableSkillCount: 5,
            unverifiableRequirements: [],
            needsDataReview: false,
            canReliablyEvaluate: true
        },
        {
            roleKey: "python-developer",
            title: "Python Developer",
            displayTitle: "Python Developer",
            normalizedTitle: "python developer",
            sourceRows: [162],
            requiredSkills: ["python", "django", "cloud computing"],
            mergedRequiredSkills: ["python", "django", "cloud computing"],
            optionalSkills: [],
            verifiableSkillCount: 2,
            unverifiableRequirements: ["cloud computing"],
            needsDataReview: true,
            canReliablyEvaluate: true
        }
    ]);

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    for (const [name, email] of [["User A", "p3-a@example.com"], ["User B", "p3-b@example.com"]]) {
        await fetch(`${baseUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password: "Password123!" })
        });
    }
    tokenA = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "p3-a@example.com", password: "Password123!" })
    })).json()).token;
    tokenB = (await (await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "p3-b@example.com", password: "Password123!" })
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

test("P3-01, P3-02, P3-03, P3-05, P3-06, P3-07: JD analysis, PDF report download, recommendation filters, and history comparison", async () => {
    // 1. Validate short JD rejection
    const shortForm = new FormData();
    shortForm.append("resume", new Blob([buildPdf("Skills: Node.js")], { type: "application/pdf" }), "v1.pdf");
    shortForm.append("analysisMode", "job_description");
    shortForm.append("jobDescription", "Too short");
    const badJd = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: shortForm
    });
    assert.strictEqual(badJd.status, 400);

    // 2. Role analysis #1 (v1 resume) + measure synchronous local pipeline latency (P3-03 benchmark)
    const f1 = new FormData();
    f1.append("resume", new Blob([buildPdf("Email: a@example.com\nSkills: JavaScript, React, Node.js")], { type: "application/pdf" }), "resume-v1.pdf");
    f1.append("roleKey", "full-stack-developer");
    const t0 = Date.now();
    const res1 = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: f1
    });
    const syncMs = Date.now() - t0;
    assert.strictEqual(res1.status, 200);
    const a1 = await res1.json();
    assert.strictEqual(a1.matchScore, 60);
    assert(a1.scoreBreakdown?.formulaExplanation);
    assert(syncMs < 3000, `Synchronous pipeline exceeded expected local latency (${syncMs}ms)`);

    // 3. JD analysis #2 (v2 resume with Docker & MongoDB added)
    const f2 = new FormData();
    f2.append("resume", new Blob([buildPdf("Email: a@example.com\nSkills: JavaScript, React, Node.js, MongoDB, Docker\nExperience: Intern\nEducation: B.Tech\nProjects: ATS")], { type: "application/pdf" }), "resume-v2.pdf");
    f2.append("analysisMode", "job_description");
    f2.append("role", "Acme Backend & Full Stack Role");
    f2.append("jobDescription", "Requirements: 2+ years of experience. Bachelor degree in Computer Science. Must know Node.js, React, MongoDB, Docker, Python.\nPreferred: Kubernetes.");
    const res2 = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: f2
    });
    assert.strictEqual(res2.status, 200);
    const a2 = await res2.json();
    assert.strictEqual(a2.analysisMode, "job_description");
    assert.strictEqual(a2.matchScore, 80); // 4 of 5 (python missing)
    assert(a2.jdDetails.preferredSkills.includes("Kubernetes"));
    assert(a2.targetDescription.includes("Acme") || a2.role === "Acme Backend & Full Stack Role");

    // 4. PDF report download (owner allowed, User B blocked 404)
    const reportA = await fetch(`${baseUrl}/resumes/${a2._id}/report`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(reportA.status, 200);
    assert(reportA.headers.get("content-type")?.includes("application/pdf"));
    const pdfBytes = Buffer.from(await reportA.arrayBuffer());
    assert(pdfBytes.subarray(0, 8).toString("ascii").startsWith("%PDF-1.4"));

    const reportB = await fetch(`${baseUrl}/resumes/${a2._id}/report`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(reportB.status, 404);

    // 5. History comparison (owner allowed, preserves scores, User B blocked 404)
    const cmpA = await fetch(`${baseUrl}/resumes/compare?baseId=${a1._id}&targetId=${a2._id}`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(cmpA.status, 200);
    const cmpBody = await cmpA.json();
    assert.strictEqual(cmpBody.scoreDelta, 20);
    assert(cmpBody.newlyAcquiredSkills.includes("MongoDB"));
    assert(cmpBody.newlyAcquiredSkills.includes("Docker"));
    assert(cmpBody.resolvedMissingSkills.includes("MongoDB"));
    assert(cmpBody.resolvedMissingSkills.includes("Docker"));
    // Historical scores remain untouched in DB
    const storedA1 = await Resume.findById(a1._id).lean();
    assert.strictEqual(storedA1.matchScore, 60);

    const cmpCrossUser = await fetch(`${baseUrl}/resumes/compare?baseId=${a1._id}&targetId=${a2._id}`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(cmpCrossUser.status, 404);

    // 6. Filtered recommendations (P3-06)
    const recsFiltered = await fetch(`${baseUrl}/jobs/recommend?evaluationStatus=COMPLETE_EVALUATION&minScore=50`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(recsFiltered.status, 200);
    const recs = await recsFiltered.json();
    assert.strictEqual(recs.length, 1);
    assert.strictEqual(recs[0].roleKey, "full-stack-developer");
    assert(recs[0].matchReason.includes("Matched 5/5 concrete role skills"));

    // 7. General Resume Audit (No JD & No Role) returns deterministic 0-100 score + PDF report
    const generalForm = new FormData();
    generalForm.append(
        "resume",
        new Blob(
            [buildPdf("Alex Dev | dev@example.com | github.com/alex\nTechnical Skills: JavaScript, Node.js, PostgreSQL, Docker\nExperience: Software Intern (2024 - 2025)\n- Built REST API reducing latency by 35%.\nProjects: Resume Tool\nEducation: B.Tech")],
            { type: "application/pdf" }
        ),
        "general-audit.pdf"
    );
    generalForm.append("analysisMode", "general_audit");
    const generalRes = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: generalForm
    });
    assert.strictEqual(generalRes.status, 200);
    const generalBody = await generalRes.json();
    assert.strictEqual(generalBody.analysisMode, "general_audit");
    assert(typeof generalBody.matchScore === "number" && generalBody.matchScore > 0 && generalBody.matchScore <= 100);
    assert(generalBody.readinessBreakdown && generalBody.readinessBreakdown.breakdown);
    assert.strictEqual(generalBody.compositeScore, generalBody.matchScore);
});
