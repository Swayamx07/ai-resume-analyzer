const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const User = require("../models/User");
const SavedJob = require("../models/SavedJob");
const calculateScore = require("../utils/calculateScore");
const { getCanonicalKey } = require("../utils/skillResolver");

const JOBROLES_BACKUP_FILE = path.join(__dirname, "../backups/jobroles-pre-consolidation-backup.json");
const RESUMES_BACKUP_FILE = path.join(__dirname, "../backups/resumes-pre-consolidation-backup.json");

async function verifyConsolidatedDb() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not set.");
    }

    const jobRoleBackup = JSON.parse(fs.readFileSync(JOBROLES_BACKUP_FILE, "utf8"));
    const resumeBackup = JSON.parse(fs.readFileSync(RESUMES_BACKUP_FILE, "utf8"));

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        // 1. Verify exact collection counts & uniqueness
        const [roles, resumes, userCount, savedJobCount, indexes] = await Promise.all([
            JobRole.find({}).lean(),
            Resume.find({}).lean(),
            User.countDocuments(),
            SavedJob.countDocuments(),
            JobRole.collection.indexes()
        ]);

        assert.strictEqual(roles.length, 351, `Expected 351 consolidated roles, got ${roles.length}`);
        assert(
            resumes.length >= resumeBackup.resumes.length,
            `Resume count dropped below pre-consolidation baseline (${resumes.length} < ${resumeBackup.resumes.length})`
        );
        assert(
            userCount >= jobRoleBackup.collectionsSnapshot.users,
            `User count dropped below baseline (${userCount} < ${jobRoleBackup.collectionsSnapshot.users})`
        );
        assert(
            savedJobCount >= jobRoleBackup.collectionsSnapshot.savedJobs,
            `SavedJob count dropped below baseline (${savedJobCount} < ${jobRoleBackup.collectionsSnapshot.savedJobs})`
        );

        const roleKeyIndex = indexes.find((idx) => idx.key && idx.key.roleKey === 1 && idx.unique === true);
        assert(roleKeyIndex, "Unique index on JobRole.roleKey is missing!");

        const roleKeySet = new Set();
        const normTitleSet = new Set();
        const roleIdSet = new Set();
        for (const r of roles) {
            assert(r.roleKey, `Missing roleKey on ${r._id}`);
            assert(!roleKeySet.has(r.roleKey), `Duplicate roleKey: ${r.roleKey}`);
            roleKeySet.add(r.roleKey);

            assert(r.normalizedTitle, `Missing normalizedTitle on ${r.roleKey}`);
            assert(!normTitleSet.has(r.normalizedTitle), `Duplicate normalizedTitle: ${r.normalizedTitle}`);
            normTitleSet.add(r.normalizedTitle);

            roleIdSet.add(String(r._id));

            // Check no canonical duplicate skills inside requiredSkills
            const skillKeys = new Set();
            for (const s of r.requiredSkills || []) {
                const k = getCanonicalKey(s);
                assert(!skillKeys.has(k), `Duplicate canonical skill "${k}" inside role ${r.roleKey}`);
                skillKeys.add(k);
            }
            assert.deepStrictEqual(r.optionalSkills || [], [], `Expected empty optionalSkills on ${r.roleKey}`);
            assert(Array.isArray(r.sourceRows) && r.sourceRows.length >= 1, `Missing sourceRows on ${r.roleKey}`);
        }

        // 2. Verify Full Stack Developer, Front End Developer, Data Analyst, Back End Developer
        const fullStackMatches = roles.filter((r) => r.normalizedTitle === "full stack developer");
        assert.strictEqual(fullStackMatches.length, 1, "Expected exactly 1 Full Stack Developer");
        const fullStack = fullStackMatches[0];
        assert.strictEqual(fullStack.roleKey, "full-stack-developer");
        assert.strictEqual(fullStack.displayTitle, "Full Stack Developer");
        assert.deepStrictEqual(fullStack.sourceRows, [101, 275]);
        assert.strictEqual(fullStack.requiredSkills.length, 15, `Expected 15 unique skills for Full Stack Developer, got ${fullStack.requiredSkills.length}`);
        assert.strictEqual(fullStack.verifiableSkillCount, 12);
        assert.strictEqual(fullStack.unverifiableRequirements.length, 3);
        assert.strictEqual(fullStack.canReliablyEvaluate, true);
        assert.strictEqual(fullStack.needsDataReview, true);

        const frontEndMatches = roles.filter((r) => r.normalizedTitle === "front end developer");
        assert.strictEqual(frontEndMatches.length, 1, "Expected exactly 1 Front End Developer");
        const frontEnd = frontEndMatches[0];
        assert.strictEqual(frontEnd.roleKey, "front-end-developer");

        const dataAnalystMatches = roles.filter((r) => r.normalizedTitle === "data analyst");
        assert.strictEqual(dataAnalystMatches.length, 1, "Expected exactly 1 Data Analyst");
        const dataAnalyst = dataAnalystMatches[0];
        assert.strictEqual(dataAnalyst.roleKey, "data-analyst");

        const backEndMatches = roles.filter((r) => r.normalizedTitle === "back end developer");
        assert.strictEqual(backEndMatches.length, 1, "Expected exactly 1 Back End Developer");
        const backEnd = backEndMatches[0];

        // Different titles remain distinct documents
        assert.notStrictEqual(String(backEnd._id), String(fullStack._id));
        assert.notStrictEqual(String(frontEnd._id), String(fullStack._id));
        assert.notStrictEqual(String(dataAnalyst._id), String(fullStack._id));

        // 3. Option S2 Scoring checks using live MongoDB role records
        // 3a. Back End Developer (generic requirements only) must NOT auto-match concrete backend stack
        const backendResult = calculateScore(["Node.js", "Express.js", "MongoDB", "REST API"], backEnd);
        assert.strictEqual(backendResult.matchScore, null);
        assert.strictEqual(backendResult.scoreDisplay, "Requirements need review");
        assert.strictEqual(backendResult.evaluationStatus, "NEEDS_REVIEW");
        assert.strictEqual(backendResult.canReliablyEvaluate, false);
        assert.strictEqual(backendResult.matchedSkills.length, 0);

        // 3b. Full Stack Developer partial vs full verifiable score
        const fsAllConcrete = [
            "JavaScript", "HTML", "CSS", "Node.js", "React", "Angular",
            "Express.js", "MongoDB", "SQL", "Python", "Django", "CI/CD"
        ];
        const fsFullVerifiable = calculateScore(fsAllConcrete, fullStack);
        assert.strictEqual(fsFullVerifiable.matchScore, 100);
        assert.strictEqual(fsFullVerifiable.evaluationStatus, "PARTIAL_EVALUATION");
        assert.strictEqual(fsFullVerifiable.scoreDisplay, "100% (Concrete skills only)");
        assert.strictEqual(fsFullVerifiable.verifiableSkillCount, 12);
        assert.strictEqual(fsFullVerifiable.matchedVerifiableCount, 12);
        assert.strictEqual(fsFullVerifiable.unverifiableCount, 3);

        const fsPartial = calculateScore(["JavaScript", "React", "Node.js", "MongoDB"], fullStack);
        assert.strictEqual(fsPartial.matchScore, Math.round((4 / 12) * 100));
        assert.strictEqual(fsPartial.evaluationStatus, "PARTIAL_EVALUATION");
        assert.strictEqual(fsPartial.matchedVerifiableCount, 4);

        const fsZero = calculateScore([], fullStack);
        assert.strictEqual(fsZero.matchScore, 0);
        assert.strictEqual(fsZero.matchedVerifiableCount, 0);

        // Role with zero unverifiable requirements must report COMPLETE_EVALUATION
        const pythonDev = roles.find((r) => r.roleKey === "python-developer");
        assert(pythonDev, "Python Developer role missing");
        const pyZero = calculateScore(["React", "CSS"], pythonDev);
        if (pythonDev.unverifiableRequirements.length === 0) {
            assert.strictEqual(pyZero.evaluationStatus, "COMPLETE_EVALUATION");
        }
        assert.strictEqual(pyZero.matchScore, 0);

        // 4. Verify pre-consolidation legacy Resumes remain untouched + provenance backfilled accurately
        const liveResumeMap = new Map(resumes.map((r) => [String(r._id), r]));
        let verifiedResumeCount = 0;
        for (const orig of resumeBackup.resumes) {
            const doc = liveResumeMap.get(String(orig._id));
            assert(doc, `Missing preserved backup resume ${orig._id} in live DB`);
            assert.strictEqual(doc.role, orig.role, `Resume.role mutated on ${doc._id}`);
            assert.strictEqual(doc.matchScore, orig.matchScore, `Resume.matchScore mutated on ${doc._id}`);
            assert.strictEqual(
                JSON.stringify(doc.detectedSkills || []),
                JSON.stringify(orig.detectedSkills || []),
                `detectedSkills mutated on ${doc._id}`
            );
            assert.strictEqual(
                JSON.stringify(doc.missingSkills || []),
                JSON.stringify(orig.missingSkills || []),
                `missingSkills mutated on ${doc._id}`
            );
            assert.strictEqual(
                JSON.stringify(doc.aiFeedback ?? null),
                JSON.stringify(orig.aiFeedback ?? null),
                `aiFeedback mutated on ${doc._id}`
            );
            assert.strictEqual(
                doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
                orig.createdAt ? new Date(orig.createdAt).toISOString() : null,
                `createdAt mutated on ${doc._id}`
            );
            assert.strictEqual(
                doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
                orig.updatedAt ? new Date(orig.updatedAt).toISOString() : null,
                `updatedAt mutated on ${doc._id}`
            );

            assert(doc.roleId && roleIdSet.has(String(doc.roleId)), `Resume ${doc._id} roleId does not resolve to consolidated JobRole`);
            assert(doc.roleKey && roleKeySet.has(doc.roleKey), `Resume ${doc._id} invalid roleKey`);
            assert(Array.isArray(doc.roleSourceRows) && doc.roleSourceRows.length >= 1, `Resume ${doc._id} missing roleSourceRows`);
            assert.strictEqual(doc.legacyRoleInferred, true);
            assert.strictEqual(doc.roleResolutionMethod, "inferred_from_legacy_title");
            assert.strictEqual(doc.roleCsvRow, undefined, "Must not claim exact historical CSV row on inferred legacy resume");
            verifiedResumeCount += 1;
        }

        const report = {
            consolidatedRolesVerified: roles.length,
            uniqueRoleKeys: roleKeySet.size,
            uniqueNormalizedTitles: normTitleSet.size,
            fullStackSkillsCount: fullStack.requiredSkills.length,
            fullStackVerifiableCount: fullStack.verifiableSkillCount,
            fullStackUnverifiableCount: fullStack.unverifiableRequirements.length,
            fullStackSourceRows: fullStack.sourceRows,
            backendEvalStatus: backendResult.evaluationStatus,
            backendScoreDisplay: backendResult.scoreDisplay,
            fullStackVerified100Status: fsFullVerifiable.evaluationStatus,
            fullStackVerified100Display: fsFullVerifiable.scoreDisplay,
            resumesVerifiedIntactAndBackfilled: verifiedResumeCount,
            usersIntact: userCount,
            savedJobsIntact: savedJobCount
        };

        console.log("ALL CONSOLIDATED DB & S2 SCORING CHECKS PASSED:");
        console.log(JSON.stringify(report, null, 2));
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    verifyConsolidatedDb().catch((err) => {
        console.error("Verification failed:", err);
        process.exit(1);
    });
}

module.exports = verifyConsolidatedDb;
