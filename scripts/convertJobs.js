/**
 * LEGACY SCRIPT — DEPRECATED (`P1-07`).
 * Replaced by `scripts/importCSV.js` + `utils/jobRoleNormalizer.js`.
 * Guarded against accidental execution on module load.
 */
const fs = require("fs");

function convertLegacyJobs(argv = process.argv) {
    if (!argv.includes("--confirm-legacy-convert")) {
        throw new Error("Aborted: scripts/convertJobs.js is deprecated. Use scripts/importCSV.js instead.");
    }
    const csv = require("csv-parser");
    const results = [];
    fs.createReadStream("IT_Job_Roles_Skills.csv")
        .pipe(csv())
        .on("data", (row) => {
            const title = (row["Job Title"] || row.Job_Role || "").trim();
            const skills = (row.Skills || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
            if (title) results.push({ title, requiredSkills: skills });
        })
        .on("end", () => {
            fs.writeFileSync("jobs.json", JSON.stringify(results, null, 2));
            console.log("jobs.json created");
        });
}

if (require.main === module) {
    try {
        convertLegacyJobs();
    } catch (err) {
        console.error(err.message);
        process.exit(1);
    }
}

module.exports = convertLegacyJobs;
