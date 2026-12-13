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

function inspectJobRoleReferences({ jobRoles, resumes, savedJobs, users, consolidatedRecords }) {
    const existingRoleIds = new Set(jobRoles.map((r) => String(r._id)));
    const consolidatedByNorm = new Map(
        consolidatedRecords.map((r) => [r.normalizedTitle, r])
    );

    // Determine which existing _id would be preserved per consolidated group
    const keptIds = new Set();
    const groupsByNorm = new Map();
    for (const r of jobRoles) {
        const norm = normalizeTitleForGrouping(r.title || r.displayTitle || r.sourceTitle || r.normalizedTitle || "");
        if (!groupsByNorm.has(norm)) {
            groupsByNorm.set(norm, []);
        }
        groupsByNorm.get(norm).push(r);
    }

    for (const record of consolidatedRecords) {
        const candidates = groupsByNorm.get(record.normalizedTitle) || [];
        if (candidates.length === 0) continue;
        const primaryCsvRow = record.sourceRows[0];
        const keeper =
            candidates.find((c) => c.roleKey === record.roleKey) ||
            candidates.find((c) => c.csvRow === primaryCsvRow) ||
            candidates.find((c) => c.title === record.displayTitle) ||
            candidates[0];
        keptIds.add(String(keeper._id));
    }

    const obsoleteIds = new Set(
        [...existingRoleIds].filter((id) => !keptIds.has(id))
    );

    let resumeRoleIdCount = 0;
    let resumeRoleIdObsoleteCount = 0;
    let recommendedJobSnapshotIdCount = 0;
    let recommendedJobMatchingExistingRoleId = 0;
    let recommendedJobReferencingObsoleteId = 0;
    const distinctLegacyTitles = new Map();
    const unmappedLegacyTitles = new Set();

    for (const resDoc of resumes) {
        const legacyTitle = String(resDoc.role || "").trim();
        distinctLegacyTitles.set(legacyTitle, (distinctLegacyTitles.get(legacyTitle) || 0) + 1);
        if (legacyTitle && !consolidatedByNorm.has(normalizeTitleForGrouping(legacyTitle))) {
            unmappedLegacyTitles.add(legacyTitle);
        }

        if (resDoc.roleId) {
            resumeRoleIdCount += 1;
            if (obsoleteIds.has(String(resDoc.roleId))) {
                resumeRoleIdObsoleteCount += 1;
            }
        }

        if (Array.isArray(resDoc.recommendedJobs)) {
            for (const rec of resDoc.recommendedJobs) {
                if (rec && rec._id) {
                    recommendedJobSnapshotIdCount += 1;
                    const recId = String(rec._id);
                    if (existingRoleIds.has(recId)) {
                        recommendedJobMatchingExistingRoleId += 1;
                    }
                    if (obsoleteIds.has(recId)) {
                        recommendedJobReferencingObsoleteId += 1;
                    }
                }
            }
        }
    }

    let savedJobRoleRefCount = 0;
    for (const sj of savedJobs) {
        if (sj.jobRole || sj.roleId || sj.jobRoleId) {
            savedJobRoleRefCount += 1;
        }
    }

    let userRoleRefCount = 0;
    for (const u of users) {
        if (u.jobRole || u.roleId || u.jobRoleId) {
            userRoleRefCount += 1;
        }
    }

    return {
        existingJobRoleCount: jobRoles.length,
        targetConsolidatedCount: consolidatedRecords.length,
        preservedExistingIdCount: keptIds.size,
        obsoleteDuplicateIdCount: obsoleteIds.size,
        resumesWithRoleId: resumeRoleIdCount,
        resumesWithObsoleteRoleId: resumeRoleIdObsoleteCount,
        recommendedJobSnapshotIdCount,
        recommendedJobMatchingExistingRoleId,
        recommendedJobReferencingObsoleteId,
        savedJobRoleRefCount,
        userRoleRefCount,
        distinctLegacyResumeRoleCount: distinctLegacyTitles.size,
        unmappedLegacyResumeRoles: [...unmappedLegacyTitles],
        distinctLegacyResumeRoleBreakdown: Object.fromEntries(distinctLegacyTitles)
    };
}

async function backupBeforeConsolidation() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not set in environment.");
    }

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        if (!fs.existsSync(BACKUP_DIR)) {
            fs.mkdirSync(BACKUP_DIR, { recursive: true });
        }

        const collections = await mongoose.connection.db.listCollections().toArray();
        const collectionNames = collections.map((c) => c.name).sort();

        const [jobRoles, resumes, users, savedJobs] = await Promise.all([
            JobRole.collection.find({}).sort({ _id: 1 }).toArray(),
            Resume.collection.find({}).sort({ _id: 1 }).toArray(),
            User.collection.find({}, { projection: { _id: 1, jobRole: 1, roleId: 1, jobRoleId: 1 } }).toArray(),
            SavedJob.collection.find({}, { projection: { _id: 1, jobRole: 1, roleId: 1, jobRoleId: 1 } }).toArray()
        ]);

        const csvRows = await csv().fromFile(path.join(__dirname, "../IT_Job_Roles_Skills.csv"));
        const { records: consolidatedRecords, audit: csvAudit } = consolidateCsvJobRoles(csvRows);

        const refAudit = inspectJobRoleReferences({
            jobRoles,
            resumes,
            savedJobs,
            users,
            consolidatedRecords
        });

        const timestamp = new Date().toISOString();

        const jobRolesPayload = {
            createdAt: timestamp,
            purpose: "pre-consolidation-backup",
            collectionsSnapshot: {
                collections: collectionNames,
                jobRoles: jobRoles.length,
                resumes: resumes.length,
                users: users.length,
                savedJobs: savedJobs.length
            },
            referenceAudit: refAudit,
            csvAudit,
            jobRoleCount: jobRoles.length,
            jobRoles
        };

        const resumesPayload = {
            createdAt: timestamp,
            purpose: "pre-consolidation-backup",
            resumeCount: resumes.length,
            resumes
        };

        fs.writeFileSync(JOBROLES_BACKUP_FILE, JSON.stringify(jobRolesPayload, null, 2), "utf8");
        fs.writeFileSync(RESUMES_BACKUP_FILE, JSON.stringify(resumesPayload, null, 2), "utf8");

        // Read back and verify written backups
        const verifiedJobRoles = JSON.parse(fs.readFileSync(JOBROLES_BACKUP_FILE, "utf8"));
        const verifiedResumes = JSON.parse(fs.readFileSync(RESUMES_BACKUP_FILE, "utf8"));

        assert(Array.isArray(verifiedJobRoles.jobRoles), "JobRole backup array invalid");
        assert.strictEqual(verifiedJobRoles.jobRoles.length, jobRoles.length, "JobRole backup count mismatch");
        assert.strictEqual(verifiedJobRoles.jobRoleCount, jobRoles.length, "JobRole metadata count mismatch");
        if (jobRoles.length > 0) {
            assert.strictEqual(String(verifiedJobRoles.jobRoles[0]._id), String(jobRoles[0]._id), "First JobRole _id mismatch");
            assert.strictEqual(String(verifiedJobRoles.jobRoles[jobRoles.length - 1]._id), String(jobRoles[jobRoles.length - 1]._id), "Last JobRole _id mismatch");
        }

        assert(Array.isArray(verifiedResumes.resumes), "Resume backup array invalid");
        assert.strictEqual(verifiedResumes.resumes.length, resumes.length, "Resume backup count mismatch");
        assert.strictEqual(verifiedResumes.resumeCount, resumes.length, "Resume metadata count mismatch");
        if (resumes.length > 0) {
            assert.strictEqual(String(verifiedResumes.resumes[0]._id), String(resumes[0]._id), "First Resume _id mismatch");
            assert.strictEqual(String(verifiedResumes.resumes[resumes.length - 1]._id), String(resumes[resumes.length - 1]._id), "Last Resume _id mismatch");
        }

        const result = {
            collections: collectionNames,
            jobRoleBackupPath: JOBROLES_BACKUP_FILE,
            resumeBackupPath: RESUMES_BACKUP_FILE,
            counts: {
                jobRoles: jobRoles.length,
                resumes: resumes.length,
                users: users.length,
                savedJobs: savedJobs.length
            },
            referenceAudit: refAudit,
            csvAudit
        };

        console.log("PRE-CONSOLIDATION BACKUP & REFERENCE INSPECTION COMPLETE:");
        console.log(JSON.stringify(result, null, 2));
        return result;
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    backupBeforeConsolidation().catch((err) => {
        console.error("Backup failed:", err);
        process.exit(1);
    });
}

module.exports = backupBeforeConsolidation;
