/**
 * STATUS: UNTESTED — This consolidation rollback script has NOT been tested on a
 * disposable or live MongoDB database. Do NOT run it against live MongoDB without
 * explicit approval, verified current backups, and prior validation on a disposable DB.
 */
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");

const BACKUP_DIR = path.join(__dirname, "../backups");
const JOBROLES_BACKUP_FILE = path.join(BACKUP_DIR, "jobroles-pre-consolidation-backup.json");
const RESUMES_BACKUP_FILE = path.join(BACKUP_DIR, "resumes-pre-consolidation-backup.json");

const { ObjectId } = mongoose.Types;

function toObjectIdIfValid(val) {
    if (val instanceof ObjectId) return val;
    if (typeof val === "string" && /^[0-9a-fA-F]{24}$/.test(val)) {
        return new ObjectId(val);
    }
    return val;
}

function hydrateJobRoleDoc(doc) {
    const copy = { ...doc };
    if (copy._id) copy._id = toObjectIdIfValid(copy._id);
    if (copy.createdAt) copy.createdAt = new Date(copy.createdAt);
    if (copy.updatedAt) copy.updatedAt = new Date(copy.updatedAt);
    return copy;
}

function hydrateResumeDoc(doc) {
    const copy = { ...doc };
    if (copy._id) copy._id = toObjectIdIfValid(copy._id);
    if (copy.user) copy.user = toObjectIdIfValid(copy.user);
    if (copy.roleId) copy.roleId = toObjectIdIfValid(copy.roleId);
    if (copy.createdAt) copy.createdAt = new Date(copy.createdAt);
    if (copy.updatedAt) copy.updatedAt = new Date(copy.updatedAt);
    if (Array.isArray(copy.recommendedJobs)) {
        copy.recommendedJobs = copy.recommendedJobs.map((rj) =>
            rj && typeof rj === "object"
                ? { ...rj, ...(rj._id ? { _id: toObjectIdIfValid(rj._id) } : {}) }
                : rj
        );
    }
    return copy;
}

async function rollbackConsolidation() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not set in environment.");
    }
    if (!fs.existsSync(JOBROLES_BACKUP_FILE) || !fs.existsSync(RESUMES_BACKUP_FILE)) {
        throw new Error("Missing pre-consolidation backup file(s); rollback aborted.");
    }

    const jobRoleBackup = JSON.parse(fs.readFileSync(JOBROLES_BACKUP_FILE, "utf8"));
    const resumeBackup = JSON.parse(fs.readFileSync(RESUMES_BACKUP_FILE, "utf8"));

    assert(Array.isArray(jobRoleBackup.jobRoles) && jobRoleBackup.jobRoles.length > 0, "Invalid JobRole backup");
    assert(Array.isArray(resumeBackup.resumes), "Invalid Resume backup");

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        // Drop unique roleKey index first so restored multi-row docs without roleKey won't conflict
        try {
            await JobRole.collection.dropIndex("roleKey_1");
        } catch (err) {
            if (err.codeName !== "IndexNotFound" && err.code !== 27) {
                throw err;
            }
        }

        const restoredJobRoles = jobRoleBackup.jobRoles.map(hydrateJobRoleDoc);
        const restoredResumes = resumeBackup.resumes.map(hydrateResumeDoc);

        await JobRole.collection.deleteMany({});
        if (restoredJobRoles.length > 0) {
            await JobRole.collection.insertMany(restoredJobRoles, { ordered: true });
        }

        await Resume.collection.deleteMany({});
        if (restoredResumes.length > 0) {
            await Resume.collection.insertMany(restoredResumes, { ordered: true });
        }

        const finalJobRoles = await JobRole.collection.countDocuments();
        const finalResumes = await Resume.collection.countDocuments();

        assert.strictEqual(finalJobRoles, jobRoleBackup.jobRoles.length, "Rolled back JobRole count mismatch");
        assert.strictEqual(finalResumes, resumeBackup.resumes.length, "Rolled back Resume count mismatch");

        const result = {
            rolledBackJobRoles: finalJobRoles,
            rolledBackResumes: finalResumes
        };
        console.log("ROLLBACK COMPLETE:");
        console.log(JSON.stringify(result, null, 2));
        return result;
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    rollbackConsolidation().catch((err) => {
        console.error("Rollback failed:", err);
        process.exit(1);
    });
}

module.exports = rollbackConsolidation;
