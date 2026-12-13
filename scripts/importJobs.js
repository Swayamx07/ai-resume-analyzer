/**
 * LEGACY SCRIPT — DEPRECATED & GUARDED (`P1-07`).
 * Use `scripts/backupBeforeConsolidation.js` + `scripts/importCSV.js` instead.
 * Destructive `JobRole.deleteMany()` will not execute unless invoked directly
 * with `--confirm-legacy-overwrite` and an explicit verified backup.
 */
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");

async function importData(argv = process.argv) {
    if (!argv.includes("--confirm-legacy-overwrite")) {
        throw new Error(
            "Aborted: scripts/importJobs.js is deprecated and destructive (deleteMany). " +
            "Use scripts/importCSV.js instead, or pass --confirm-legacy-overwrite explicitly."
        );
    }

    const jobsPath = path.join(__dirname, "../jobs.json");
    if (!fs.existsSync(jobsPath)) {
        throw new Error(`Aborted: legacy jobs.json not found at ${jobsPath}`);
    }
    const jobs = JSON.parse(fs.readFileSync(jobsPath, "utf8"));

    await mongoose.connect(process.env.MONGO_URI);
    try {
        await JobRole.deleteMany();
        await JobRole.insertMany(jobs);
        console.log("Legacy job roles imported successfully");
    } finally {
        await mongoose.disconnect();
    }
}

if (require.main === module) {
    importData().catch((err) => {
        console.error(err.message);
        process.exit(1);
    });
}

module.exports = importData;
