const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const { normalizeTitleForGrouping } = require("../utils/jobRoleNormalizer");

const RESUMES_BACKUP_FILE = path.join(__dirname, "../backups/resumes-pre-consolidation-backup.json");

async function backfillResumeRoleProvenance() {
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not set in environment.");
    }
    if (!fs.existsSync(RESUMES_BACKUP_FILE)) {
        throw new Error(`Aborted backfill: missing Resume backup at ${RESUMES_BACKUP_FILE}`);
    }

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        const consolidatedRoles = await JobRole.find({}).lean();
        const roleByNorm = new Map();
        const roleByKey = new Map();
        const roleByTitle = new Map();

        for (const r of consolidatedRoles) {
            if (r.roleKey) roleByKey.set(r.roleKey, r);
            if (r.normalizedTitle) roleByNorm.set(r.normalizedTitle, r);
            if (r.displayTitle) roleByTitle.set(r.displayTitle.toLowerCase(), r);
            if (r.title) roleByTitle.set(r.title.toLowerCase(), r);
            if (Array.isArray(r.sourceTitles)) {
                for (const st of r.sourceTitles) {
                    if (st) roleByTitle.set(st.toLowerCase(), r);
                }
            }
        }

        const resumes = await Resume.find({}).lean();
        let updatedCount = 0;
        let alreadyPopulatedCount = 0;
        const unresolved = [];

        for (const doc of resumes) {
            const hasProvenance = Boolean(doc.roleKey && roleByKey.has(doc.roleKey) && doc.roleId);
            if (hasProvenance) {
                alreadyPopulatedCount += 1;
                continue;
            }

            const legacyRole = typeof doc.role === "string" ? doc.role.trim() : "";
            const norm = normalizeTitleForGrouping(legacyRole);
            const matchedRole =
                roleByNorm.get(norm) ||
                roleByTitle.get(legacyRole.toLowerCase()) ||
                null;

            if (!matchedRole) {
                unresolved.push({ _id: String(doc._id), role: legacyRole });
                continue;
            }

            // Additive provenance backfill ONLY.
            // Preserve legacy role string, scores, skills, AI feedback, and original createdAt/updatedAt timestamps.
            await Resume.updateOne(
                { _id: doc._id },
                {
                    $set: {
                        roleId: matchedRole._id,
                        roleKey: matchedRole.roleKey,
                        roleSourceRows: matchedRole.sourceRows,
                        legacyRoleInferred: true,
                        roleResolutionMethod: "inferred_from_legacy_title"
                    }
                },
                { timestamps: false }
            );
            updatedCount += 1;
        }

        assert.strictEqual(unresolved.length, 0, `Unresolved legacy resumes: ${JSON.stringify(unresolved)}`);

        // Verify byte-level preservation of legacy fields against backup
        const backupData = JSON.parse(fs.readFileSync(RESUMES_BACKUP_FILE, "utf8"));
        const backupMap = new Map(backupData.resumes.map((r) => [String(r._id), r]));
        const afterResumes = await Resume.find({}).lean();

        assert.strictEqual(afterResumes.length, backupData.resumes.length, "Resume count changed during backfill!");

        for (const afterDoc of afterResumes) {
            const beforeDoc = backupMap.get(String(afterDoc._id));
            assert(beforeDoc, `Unexpected resume document ${afterDoc._id}`);
            assert.strictEqual(afterDoc.role, beforeDoc.role, `Legacy role string altered on ${afterDoc._id}`);
            assert.strictEqual(afterDoc.matchScore, beforeDoc.matchScore, `matchScore altered on ${afterDoc._id}`);
            assert.strictEqual(
                JSON.stringify(afterDoc.detectedSkills || []),
                JSON.stringify(beforeDoc.detectedSkills || []),
                `detectedSkills altered on ${afterDoc._id}`
            );
            assert.strictEqual(
                JSON.stringify(afterDoc.missingSkills || []),
                JSON.stringify(beforeDoc.missingSkills || []),
                `missingSkills altered on ${afterDoc._id}`
            );
            assert.strictEqual(
                JSON.stringify(afterDoc.aiFeedback ?? null),
                JSON.stringify(beforeDoc.aiFeedback ?? null),
                `aiFeedback altered on ${afterDoc._id}`
            );
            assert.strictEqual(
                afterDoc.createdAt ? new Date(afterDoc.createdAt).toISOString() : null,
                beforeDoc.createdAt ? new Date(beforeDoc.createdAt).toISOString() : null,
                `createdAt altered on ${afterDoc._id}`
            );
            assert.strictEqual(
                afterDoc.updatedAt ? new Date(afterDoc.updatedAt).toISOString() : null,
                beforeDoc.updatedAt ? new Date(beforeDoc.updatedAt).toISOString() : null,
                `updatedAt altered on ${afterDoc._id}`
            );
            assert(afterDoc.roleId, `Missing roleId after backfill on ${afterDoc._id}`);
            assert(afterDoc.roleKey, `Missing roleKey after backfill on ${afterDoc._id}`);
            assert(Array.isArray(afterDoc.roleSourceRows) && afterDoc.roleSourceRows.length > 0, `Missing roleSourceRows on ${afterDoc._id}`);
        }

        const summary = {
            totalResumes: resumes.length,
            updatedCount,
            alreadyPopulatedCount,
            unresolvedCount: unresolved.length,
            preservedLegacyFieldsVerified: true
        };

        console.log("HISTORICAL RESUME PROVENANCE BACKFILL COMPLETE:");
        console.log(JSON.stringify(summary, null, 2));
        return summary;
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    backfillResumeRoleProvenance().catch((err) => {
        console.error("Backfill failed:", err);
        process.exit(1);
    });
}

module.exports = backfillResumeRoleProvenance;
