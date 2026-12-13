const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
const csv = require("csvtojson");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const User = require("../models/User");
const SavedJob = require("../models/SavedJob");
const {
    consolidateCsvJobRoles,
    normalizeTitleForGrouping
} = require("../utils/jobRoleNormalizer");

const BACKUP_DIR = path.join(__dirname, "../backups");
const JOBROLES_BACKUP_FILE = path.join(BACKUP_DIR, "jobroles-pre-consolidation-backup.json");
const RESUMES_BACKUP_FILE = path.join(BACKUP_DIR, "resumes-pre-consolidation-backup.json");

function verifyPreConsolidationBackups() {
    if (!fs.existsSync(JOBROLES_BACKUP_FILE)) {
        throw new Error(`Aborted migration: missing JobRole backup at ${JOBROLES_BACKUP_FILE}`);
    }
    if (!fs.existsSync(RESUMES_BACKUP_FILE)) {
        throw new Error(`Aborted migration: missing Resume backup at ${RESUMES_BACKUP_FILE}`);
    }

    const jobRoleBackup = JSON.parse(fs.readFileSync(JOBROLES_BACKUP_FILE, "utf8"));
    const resumeBackup = JSON.parse(fs.readFileSync(RESUMES_BACKUP_FILE, "utf8"));

    assert(Array.isArray(jobRoleBackup.jobRoles) && jobRoleBackup.jobRoles.length > 0, "Invalid JobRole backup");
    assert.strictEqual(jobRoleBackup.jobRoleCount, jobRoleBackup.jobRoles.length, "JobRole backup count mismatch");
    assert(Array.isArray(resumeBackup.resumes), "Invalid Resume backup");
    assert.strictEqual(resumeBackup.resumeCount, resumeBackup.resumes.length, "Resume backup count mismatch");

    return {
        jobRoleBackupCount: jobRoleBackup.jobRoles.length,
        resumeBackupCount: resumeBackup.resumes.length
    };
}

function selectKeeperDoc(candidates, record, referencedIdSet) {
    if (!candidates || candidates.length === 0) return null;
    const primaryCsvRow = record.sourceRows[0];

    return (
        candidates.find((c) => c.roleKey === record.roleKey) ||
        candidates.find((c) => referencedIdSet.has(String(c._id))) ||
        candidates.find((c) => c.csvRow === primaryCsvRow) ||
        candidates.find((c) => c.title === record.displayTitle) ||
        candidates.slice().sort((a, b) => (a.csvRow || 999999) - (b.csvRow || 999999))[0]
    );
}

async function importConsolidatedJobRoles() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not set in environment.");
    }

    const backupSummary = verifyPreConsolidationBackups();

    const csvPath = path.join(__dirname, "../IT_Job_Roles_Skills.csv");
    const csvRows = await csv().fromFile(csvPath);
    const { records, audit } = consolidateCsvJobRoles(csvRows);

    assert.strictEqual(records.length, 351, `Expected 351 consolidated roles, got ${records.length}`);

    const uniqueKeys = new Set(records.map((r) => r.roleKey));
    const uniqueNorms = new Set(records.map((r) => r.normalizedTitle));
    assert.strictEqual(uniqueKeys.size, records.length, "Duplicate roleKey detected in consolidated output");
    assert.strictEqual(uniqueNorms.size, records.length, "Duplicate normalizedTitle detected in consolidated output");

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        const [beforeJobRoles, beforeResumes, beforeUsers, beforeSavedJobs] = await Promise.all([
            JobRole.collection.find({}).toArray(),
            Resume.collection.find({}, { projection: { _id: 1, roleId: 1, recommendedJobs: 1 } }).toArray(),
            User.countDocuments(),
            SavedJob.countDocuments()
        ]);

        // Track any JobRole _id referenced in Resume docs so we prioritize keeping referenced _ids
        const referencedIdSet = new Set();
        for (const r of beforeResumes) {
            if (r.roleId) referencedIdSet.add(String(r.roleId));
            if (Array.isArray(r.recommendedJobs)) {
                for (const rec of r.recommendedJobs) {
                    if (rec && rec._id) referencedIdSet.add(String(rec._id));
                }
            }
        }

        // Group existing JobRole records by roleKey and normalizedTitle
        const existingByRoleKey = new Map();
        const existingByNorm = new Map();
        for (const doc of beforeJobRoles) {
            if (doc.roleKey) {
                existingByRoleKey.set(doc.roleKey, doc);
            }
            const norm = normalizeTitleForGrouping(doc.title || doc.displayTitle || doc.sourceTitle || doc.normalizedTitle || "");
            if (norm) {
                if (!existingByNorm.has(norm)) existingByNorm.set(norm, []);
                existingByNorm.get(norm).push(doc);
            }
        }

        const retainedIds = [];
        let preservedExistingIds = 0;
        let insertedNew = 0;
        let updatedInPlace = 0;

        for (const record of records) {
            const existingByKey = existingByRoleKey.get(record.roleKey);
            const normCandidates = existingByNorm.get(record.normalizedTitle) || [];
            const keeper = existingByKey || selectKeeperDoc(normCandidates, record, referencedIdSet);

            const consolidatedFields = {
                roleKey: record.roleKey,
                title: record.displayTitle,
                displayTitle: record.displayTitle,
                normalizedTitle: record.normalizedTitle,
                sourceRows: record.sourceRows,
                sourceTitles: record.sourceTitles,
                sourceDescriptions: record.sourceDescriptions,
                requiredSkills: record.requiredSkills,
                mergedRequiredSkills: record.mergedRequiredSkills,
                optionalSkills: [],
                certifications: record.certifications,
                verifiableSkillCount: record.verifiableSkillCount,
                unverifiableRequirements: record.unverifiableRequirements,
                needsDataReview: record.needsDataReview,
                canReliablyEvaluate: record.canReliablyEvaluate,
                description: record.description
            };

            if (keeper) {
                await JobRole.updateOne(
                    { _id: keeper._id },
                    {
                        $set: consolidatedFields,
                        $unset: { csvRow: "", sourceTitle: "" }
                    }
                );
                retainedIds.push(keeper._id);
                preservedExistingIds += 1;
                updatedInPlace += 1;
            } else {
                const upserted = await JobRole.findOneAndUpdate(
                    { roleKey: record.roleKey },
                    { $set: consolidatedFields },
                    { upsert: true, new: true, setDefaultsOnInsert: true }
                );
                retainedIds.push(upserted._id);
                insertedNew += 1;
            }
        }

        // Remove obsolete pre-consolidation duplicate rows ONLY after all 351 upserts succeed
        const deleteResult = await JobRole.deleteMany({
            _id: { $nin: retainedIds }
        });

        // Synchronize indexes (creates unique roleKey_1, drops legacy indexes not in schema)
        await JobRole.syncIndexes();

        const [afterJobRoles, afterResumes, afterUsers, afterSavedJobs] = await Promise.all([
            JobRole.countDocuments(),
            Resume.countDocuments(),
            User.countDocuments(),
            SavedJob.countDocuments()
        ]);

        assert.strictEqual(afterJobRoles, records.length, `Expected ${records.length} JobRoles after import, got ${afterJobRoles}`);
        assert.strictEqual(afterResumes, beforeResumes.length, "Resume document count changed during JobRole migration!");
        assert.strictEqual(afterUsers, beforeUsers, "User document count changed during JobRole migration!");
        assert.strictEqual(afterSavedJobs, beforeSavedJobs, "SavedJob document count changed during JobRole migration!");

        const summary = {
            backupVerified: backupSummary,
            csvAudit: audit,
            existingBefore: beforeJobRoles.length,
            consolidatedTargetCount: records.length,
            preservedExistingIds,
            updatedInPlace,
            insertedNew,
            deletedObsoleteDuplicates: deleteResult.deletedCount,
            finalCounts: {
                jobRoles: afterJobRoles,
                resumes: afterResumes,
                users: afterUsers,
                savedJobs: afterSavedJobs
            }
        };

        console.log("CONSOLIDATED JOB ROLE IMPORT COMPLETE:");
        console.log(JSON.stringify(summary, null, 2));
        return summary;
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    importConsolidatedJobRoles().catch((err) => {
        console.error("Consolidated import failed:", err);
        process.exit(1);
    });
}

module.exports = importConsolidatedJobRoles;
