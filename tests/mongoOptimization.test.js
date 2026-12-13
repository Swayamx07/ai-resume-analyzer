process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-mongo-optimization";

const test = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");

const TEST_MONGO_BASE_URI = process.env.TEST_MONGO_BASE_URI || "mongodb://127.0.0.1:27017";
const TEST_MONGO_URI = `${TEST_MONGO_BASE_URI}/ai-resume-analyzer-test-p205`;

const app = require("../index");
const User = require("../models/User");
const Resume = require("../models/Resume");
const SavedJob = require("../models/SavedJob");

let server;
let baseUrl;
let token;
let userId;

test.before(async () => {
    await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();
    await Promise.all([Resume.syncIndexes(), SavedJob.syncIndexes()]);

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });

    await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Index Tester", email: "indexes@example.com", password: "Password123!" })
    });
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "indexes@example.com", password: "Password123!" })
    });
    const loginData = await loginRes.json();
    token = loginData.token;
    userId = new mongoose.Types.ObjectId(loginData.user.id);

    // Seed 12 synthetic resumes and 8 synthetic saved jobs + distractor user data
    const otherUser = new mongoose.Types.ObjectId();
    const resumeDocs = [];
    for (let i = 0; i < 12; i++) {
        resumeDocs.push({
            user: userId,
            fileName: `resume-${i}.pdf`,
            role: "Full Stack Developer",
            matchScore: 70 + i,
            detectedSkills: ["JavaScript", "Node.js"],
            missingSkills: ["Docker"],
            createdAt: new Date(Date.now() + i * 1000)
        });
        resumeDocs.push({
            user: otherUser,
            fileName: `other-${i}.pdf`,
            role: "Java Developer",
            matchScore: 50,
            createdAt: new Date(Date.now() + i * 1000)
        });
    }
    await Resume.insertMany(resumeDocs);

    const savedDocs = [];
    for (let i = 0; i < 8; i++) {
        savedDocs.push({
            user: userId,
            title: `Job ${i}`,
            company: "Tech Corp",
            location: "Remote",
            link: `https://example.com/job/${i}`
        });
    }
    await SavedJob.insertMany(savedDocs);
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
});

function hasStage(plan, targetStage) {
    if (!plan || typeof plan !== "object") return false;
    if (plan.stage === targetStage) return true;
    if (plan.inputStage && hasStage(plan.inputStage, targetStage)) return true;
    if (Array.isArray(plan.inputStages)) {
        return plan.inputStages.some((s) => hasStage(s, targetStage));
    }
    return false;
}

test("P2-05: explain plans use IXSCAN on user+createdAt and user+link indexes, and pagination preserves backward compatibility", async () => {
    const resumeExplain = await Resume.find({ user: userId })
        .sort({ createdAt: -1 })
        .explain("executionStats");
    const resumePlan = resumeExplain.queryPlanner.winningPlan;
    assert(hasStage(resumePlan, "IXSCAN"), `Expected IXSCAN for Resume query, got ${JSON.stringify(resumePlan)}`);
    assert.strictEqual(resumeExplain.executionStats.totalDocsExamined, 12);

    const savedExplain = await SavedJob.find({ user: userId })
        .sort({ createdAt: -1 })
        .explain("executionStats");
    const savedPlan = savedExplain.queryPlanner.winningPlan;
    assert(hasStage(savedPlan, "IXSCAN"), `Expected IXSCAN for SavedJob list query, got ${JSON.stringify(savedPlan)}`);

    const linkExplain = await SavedJob.findOne({ user: userId, link: "https://example.com/job/3" })
        .explain("executionStats");
    assert(hasStage(linkExplain.queryPlanner.winningPlan, "IXSCAN"));

    // Backward-compatible unpaginated array response
    const unpaginatedRes = await fetch(`${baseUrl}/resumes`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(unpaginatedRes.status, 200);
    const unpaginated = await unpaginatedRes.json();
    assert(Array.isArray(unpaginated));
    assert.strictEqual(unpaginated.length, 12);

    // Paginated + summary projection response
    const pagedRes = await fetch(`${baseUrl}/resumes?page=2&limit=5&summary=true`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(pagedRes.status, 200);
    const paged = await pagedRes.json();
    assert.strictEqual(paged.page, 2);
    assert.strictEqual(paged.limit, 5);
    assert.strictEqual(paged.total, 12);
    assert.strictEqual(paged.totalPages, 3);
    assert.strictEqual(paged.items.length, 5);
    assert.strictEqual(paged.items[0].recommendedJobs, undefined);

    // Paginated saved jobs
    const savedPaged = await fetch(`${baseUrl}/saved-jobs?page=1&limit=3`, {
        headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(savedPaged.status, 200);
    const savedPagedBody = await savedPaged.json();
    assert.strictEqual(savedPagedBody.total, 8);
    assert.strictEqual(savedPagedBody.items.length, 3);
});
