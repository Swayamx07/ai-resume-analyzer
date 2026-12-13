process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-for-integration-only";

const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p102`;

// Mock Gemini feedback before requiring ../index so zero API spend occurs during integration tests
const aiFeedbackPath = path.resolve(__dirname, "../utils/aiFeedback.js");
require.cache[aiFeedbackPath] = {
    id: aiFeedbackPath,
    filename: aiFeedbackPath,
    loaded: true,
    exports: async () => ({
        summary: "Mocked AI summary for integration verification.",
        strengths: ["Node.js", "React"],
        missingSkills: ["Django"],
        suggestions: ["Add test metrics"],
        careerAdvice: "Focus on backend reliability."
    })
};

const app = require("../index");
const User = require("../models/User");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const SavedJob = require("../models/SavedJob");

function buildSyntheticPdfBuffer(textLine = "Skills: JavaScript, React, Node.js, MongoDB, Express.js, HTML5, CSS3") {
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
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "utf8"));
        pdf += obj;
    }
    const xrefStart = Buffer.byteLength(pdf, "utf8");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    return Buffer.from(pdf, "utf8");
}

let server;
let baseUrl;

test.before(async () => {
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();

    await JobRole.create({
        roleKey: "full-stack-developer",
        title: "Full Stack Developer",
        displayTitle: "Full Stack Developer",
        normalizedTitle: "full stack developer",
        sourceRows: [101, 275],
        sourceTitles: ["Full Stack Developer"],
        sourceDescriptions: ["Build web apps"],
        requiredSkills: ["javascript", "react", "node.js", "mongodb", "django", "devops"],
        mergedRequiredSkills: ["javascript", "react", "node.js", "mongodb", "django", "devops"],
        optionalSkills: [],
        certifications: [],
        verifiableSkillCount: 5,
        unverifiableRequirements: ["devops"],
        needsDataReview: true,
        canReliablyEvaluate: true
    });

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}/api`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
});

test("P1-02: Auth controller validation, JWT boundary checks, and two-user BOLA/IDOR isolation", async () => {
    // 1. Auth input validation & NoSQL injection defense
    const badReg = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "A", email: "not-an-email", password: "123" })
    });
    assert.strictEqual(badReg.status, 400);

    const injLogin = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: { $ne: "" }, password: { $ne: "" } })
    });
    assert.strictEqual(injLogin.status, 400);

    // 2. Register two disposable users (User A & User B)
    const regA = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Disposable User A", email: "UserA@Example.com", password: "PasswordA123!" })
    });
    assert.strictEqual(regA.status, 201);

    const dupA = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Disposable User A", email: "usera@example.com", password: "PasswordA123!" })
    });
    assert.strictEqual(dupA.status, 409);

    const regB = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Disposable User B", email: "userb@example.com", password: "PasswordB123!" })
    });
    assert.strictEqual(regB.status, 201);

    // Case-insensitive login & wrong password check
    const badPass = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "usera@example.com", password: "WrongPassword!" })
    });
    assert.strictEqual(badPass.status, 401);

    const loginA = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "usera@example.com", password: "PasswordA123!" })
    });
    assert.strictEqual(loginA.status, 200);
    const { token: tokenA } = await loginA.json();

    const loginB = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "userb@example.com", password: "PasswordB123!" })
    });
    assert.strictEqual(loginB.status, 200);
    const { token: tokenB } = await loginB.json();

    // 3. Unauthenticated & invalid/expired/non-ObjectId JWT checks on every private route
    const privateRoutes = [
        ["GET", "/protected"],
        ["GET", "/resumes"],
        ["GET", `/resumes/${new mongoose.Types.ObjectId()}`],
        ["POST", "/analyze"],
        ["GET", "/saved-jobs"],
        ["POST", "/saved-jobs"],
        ["DELETE", `/saved-jobs/${new mongoose.Types.ObjectId()}`],
        ["GET", "/jobs/recommend"],
        ["GET", "/recommendations"],
        ["GET", "/jobs/real"]
    ];

    for (const [method, endpoint] of privateRoutes) {
        const res = await fetch(`${baseUrl}${endpoint}`, { method });
        assert.strictEqual(res.status, 401, `Expected 401 without token on ${method} ${endpoint}`);
    }

    const nonObjectIdToken = jwt.sign({ id: "not-a-valid-objectid" }, process.env.JWT_SECRET, { expiresIn: "1h" });
    const nonOidRes = await fetch(`${baseUrl}/resumes`, {
        headers: { Authorization: `Bearer ${nonObjectIdToken}` }
    });
    assert.strictEqual(nonOidRes.status, 401, "Non-ObjectId JWT claim must return 401, not 500");

    const expiredToken = jwt.sign({ id: new mongoose.Types.ObjectId().toString() }, process.env.JWT_SECRET, { expiresIn: -10 });
    const expiredRes = await fetch(`${baseUrl}/resumes`, {
        headers: { Authorization: `Bearer ${expiredToken}` }
    });
    assert.strictEqual(expiredRes.status, 401);

    // 4. User A uploads synthetic resume & saves a job
    const form = new FormData();
    form.append("resume", new Blob([buildSyntheticPdfBuffer()], { type: "application/pdf" }), "user-a-synthetic.pdf");
    form.append("roleKey", "full-stack-developer");
    form.append("role", "Full Stack Developer");

    const analyzeA = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: form
    });
    assert.strictEqual(analyzeA.status, 200);
    const analyzeBodyA = await analyzeA.json();
    assert(analyzeBodyA._id, "Analyze response should return created resume _id");

    // Bad SavedJob payload / NoSQL injection / XSS link check
    const injSave = await fetch(`${baseUrl}/saved-jobs`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Engineer", link: { $ne: null } })
    });
    assert.strictEqual(injSave.status, 400);

    const xssSave = await fetch(`${baseUrl}/saved-jobs`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Engineer", link: "javascript:alert(1)" })
    });
    assert.strictEqual(xssSave.status, 400);

    const saveA = await fetch(`${baseUrl}/saved-jobs`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            title: "Full Stack Engineer",
            company: "Example Corp",
            location: "Remote",
            link: "https://example.com/jobs/101"
        })
    });
    assert.strictEqual(saveA.status, 201);
    const savedJobA = await saveA.json();

    // 5. Cross-user isolation: User B cannot read or delete User A's resume or saved jobs
    const listResumesB = await fetch(`${baseUrl}/resumes`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(listResumesB.status, 200);
    assert.deepStrictEqual(await listResumesB.json(), []);

    const getResumeAbyB = await fetch(`${baseUrl}/resumes/${analyzeBodyA._id}`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(getResumeAbyB.status, 404);

    const getResumeBadId = await fetch(`${baseUrl}/resumes/invalid-id-123`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(getResumeBadId.status, 400);

    const getResumeAbyA = await fetch(`${baseUrl}/resumes/${analyzeBodyA._id}`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(getResumeAbyA.status, 200);

    const listSavedB = await fetch(`${baseUrl}/saved-jobs`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(listSavedB.status, 200);
    assert.deepStrictEqual(await listSavedB.json(), []);

    const deleteSavedAbyB = await fetch(`${baseUrl}/saved-jobs/${savedJobA._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(deleteSavedAbyB.status, 404);

    const deleteSavedBadId = await fetch(`${baseUrl}/saved-jobs/not-an-oid`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(deleteSavedBadId.status, 400);

    // Confirm User A's saved job still exists after User B's delete attempt
    const listSavedA = await fetch(`${baseUrl}/saved-jobs`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    const savedJobsAfterB = await listSavedA.json();
    assert.strictEqual(savedJobsAfterB.length, 1);
    assert.strictEqual(String(savedJobsAfterB[0]._id), String(savedJobA._id));

    // User B recommendations / /api/recommendations / /api/jobs/real return empty without leaking User A's skills
    const recB = await fetch(`${baseUrl}/jobs/recommend`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(recB.status, 200);
    assert.deepStrictEqual(await recB.json(), []);

    const recRootB = await fetch(`${baseUrl}/recommendations`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(recRootB.status, 200);
    assert.deepStrictEqual(await recRootB.json(), []);

    const realJobsB = await fetch(`${baseUrl}/jobs/real`, {
        headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.strictEqual(realJobsB.status, 200);
    assert.deepStrictEqual(await realJobsB.json(), { jobs: [] });

    // User A deletes its own saved job cleanly
    const deleteSavedAbyA = await fetch(`${baseUrl}/saved-jobs/${savedJobA._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.strictEqual(deleteSavedAbyA.status, 200);
    assert.strictEqual(await SavedJob.countDocuments(), 0);
    assert.strictEqual(await Resume.countDocuments(), 1);
    assert.strictEqual(await User.countDocuments(), 2);
});
