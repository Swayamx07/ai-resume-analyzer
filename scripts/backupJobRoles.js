require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const User = require("../models/User");
const SavedJob = require("../models/SavedJob");

async function backupAndVerify() {
    const backupDir = path.join(__dirname, "../backups");
    const backupFile = path.join(backupDir, "jobroles-backup.json");

    await mongoose.connect(process.env.MONGO_URI);

    try {
        const jobRoles = await JobRole.find({}).sort({ _id: 1 }).lean();
        const resumeCount = await Resume.countDocuments();
        const userCount = await User.countDocuments();
        const savedJobCount = await SavedJob.countDocuments();

        const payload = {
            backedUpAt: new Date().toISOString(),
            collectionsSnapshot: {
                jobRoleCount: jobRoles.length,
                resumeCount,
                userCount,
                savedJobCount
            },
            jobRoles
        };

        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        fs.writeFileSync(backupFile, JSON.stringify(payload, null, 2), "utf8");

        // Verify backup readability, count equality, and IDs
        const raw = fs.readFileSync(backupFile, "utf8");
        const verified = JSON.parse(raw);

        assert(Array.isArray(verified.jobRoles), "Backup must contain jobRoles array");
        assert.strictEqual(
            verified.jobRoles.length,
            jobRoles.length,
            `Backup count mismatch: file=${verified.jobRoles.length}, db=${jobRoles.length}`
        );

        if (jobRoles.length > 0) {
            assert.strictEqual(
                String(verified.jobRoles[0]._id),
                String(jobRoles[0]._id),
                "First JobRole _id mismatch in backup"
            );
            assert.strictEqual(
                String(verified.jobRoles[verified.jobRoles.length - 1]._id),
                String(jobRoles[jobRoles.length - 1]._id),
                "Last JobRole _id mismatch in backup"
            );
        }

        const stats = fs.statSync(backupFile);
        console.log("BACKUP VERIFIED SUCCESSFULLY:");
        console.log("  File:", backupFile);
        console.log("  Size (bytes):", stats.size);
        console.log("  JobRole records backed up & verified:", verified.jobRoles.length);
        console.log("  Non-JobRole counts (untouched):", { resumeCount, userCount, savedJobCount });
    } finally {
        await mongoose.disconnect();
    }
}

backupAndVerify().catch((err) => {
    console.error("Backup verification failed:", err);
    process.exit(1);
});
