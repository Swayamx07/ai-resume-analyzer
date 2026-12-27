/**
 * SAFE PRIVACY AUDIT & LEGACY MIGRATION SCRIPT
 *
 * Inspects persisted `Resume` documents for prohibited legacy fields
 * (raw resume text, PDF bytes, emails, phones, addresses, raw text excerpts)
 * and backfills `privacyGuarantee` flags + redacted filenames cleanly while preserving
 * all historical scores, skills, and analysis metrics intact.
 *
 * Defaults strictly to READ-ONLY `--dry-run` mode.
 * Live DB writes require BOTH `--apply` AND `--confirm-privacy-migration`.
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const Resume = require("../models/Resume");

const FORBIDDEN_FIELDS = [
    "rawText",
    "resumeText",
    "extractedText",
    "originalPdf",
    "pdfBuffer",
    "email",
    "phone",
    "address",
    "personalProfile",
    "rawExcerpts",
    "sanitizedResumeText",
    "sanitizedDocument",
    "llmPrompt",
    "rawPrompt",
    "fullPrompt",
    "promptMessages"
];

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s\-()]{6,}\d)/g;

function sanitizeLabel(rawName) {
    if (typeof rawName !== "string" || !rawName.trim()) return "resume.pdf";
    return rawName
        .replace(EMAIL_RE, "redacted")
        .replace(PHONE_RE, "redacted")
        .trim()
        .slice(0, 120) || "resume.pdf";
}

async function runPrivacyAuditMigration(argv = process.argv) {
    const apply = argv.includes("--apply") && argv.includes("--confirm-privacy-migration");
    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI is not configured in environment.");
    }

    if (apply) {
        const backupFile = path.join(__dirname, "../backups/resumes-pre-consolidation-backup.json");
        if (!fs.existsSync(backupFile)) {
            throw new Error("Aborted: create a fresh MongoDB backup before applying privacy migration.");
        }
    }

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    try {
        const totalResumes = await Resume.collection.countDocuments();
        const docs = await Resume.collection.find({}).toArray();

        let docsWithForbiddenFields = 0;
        let docsWithPiiFileNames = 0;
        let docsMissingPrivacyFlag = 0;
        let modifiedCount = 0;

        for (const doc of docs) {
            const unsetPayload = {};
            for (const key of FORBIDDEN_FIELDS) {
                if (key in doc && doc[key] !== undefined) {
                    unsetPayload[key] = "";
                }
            }
            const cleanName = sanitizeLabel(doc.fileName);
            const fileNameNeedsRedaction = typeof doc.fileName === "string" && cleanName !== doc.fileName;
            const needsPrivacyFlag = !doc.privacyGuarantee || doc.privacyGuarantee.rawTextPersisted !== false;

            if (Object.keys(unsetPayload).length > 0) docsWithForbiddenFields++;
            if (fileNameNeedsRedaction) docsWithPiiFileNames++;
            if (needsPrivacyFlag) docsMissingPrivacyFlag++;

            if (apply && (Object.keys(unsetPayload).length > 0 || fileNameNeedsRedaction || needsPrivacyFlag)) {
                const updateOp = {};
                if (Object.keys(unsetPayload).length > 0) {
                    updateOp.$unset = unsetPayload;
                }
                const setPayload = {
                    privacyGuarantee: {
                        rawTextPersisted: false,
                        pdfPersisted: false,
                        externalAiSent: Boolean(doc.privacyGuarantee?.externalAiSent)
                    }
                };
                if (fileNameNeedsRedaction) {
                    setPayload.fileName = cleanName;
                }
                updateOp.$set = setPayload;
                await Resume.collection.updateOne({ _id: doc._id }, updateOp);
                modifiedCount++;
            }
        }

        const report = {
            mode: apply ? "APPLIED" : "DRY_RUN",
            totalResumes,
            docsWithForbiddenFields,
            docsWithPiiFileNames,
            docsMissingPrivacyFlag,
            modifiedCount
        };
        console.log("PRIVACY_AUDIT_MIGRATION_REPORT", report);
        return report;
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    runPrivacyAuditMigration().catch((err) => {
        console.error("Privacy audit migration failed:", err.message);
        process.exit(1);
    });
}

module.exports = { runPrivacyAuditMigration, sanitizeLabel, FORBIDDEN_FIELDS };
