require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const mongoose = require("mongoose");
const JobRole = require("../models/JobRole");
const Resume = require("../models/Resume");
const User = require("../models/User");
const SavedJob = require("../models/SavedJob");
const calculateScore = require("../utils/calculateScore");
const extractTextFromPDF = require("../utils/pdfParser");
const extractSkillsFromText = require("../utils/skillExtractor");

async function main() {
    console.log("=== POST-IMPORT MONGODB CLEAN SYNC VERIFICATION ===\n");

    const backupFile = path.join(__dirname, "../backups/jobroles-backup.json");
    assert(fs.existsSync(backupFile), "Backup file must exist");
    const backup = JSON.parse(fs.readFileSync(backupFile, "utf8"));

    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
    try {
        // 1. Verify document counts across ALL collections
        const jobRoleCount = await JobRole.countDocuments();
        const resumeCount = await Resume.countDocuments();
        const userCount = await User.countDocuments();
        const savedJobCount = await SavedJob.countDocuments();

        console.log("1. MongoDB Document Counts:");
        console.log(`   JobRole: ${jobRoleCount} (expected 486, previously ${backup.collectionsSnapshot.jobRoleCount})`);
        console.log(`   Resume:  ${resumeCount} (unchanged from ${backup.collectionsSnapshot.resumeCount})`);
        console.log(`   User:    ${userCount} (unchanged from ${backup.collectionsSnapshot.userCount})`);
        console.log(`   SavedJob:${savedJobCount} (unchanged from ${backup.collectionsSnapshot.savedJobCount})`);

        assert.strictEqual(jobRoleCount, 486, "Expected exactly 486 JobRole documents");
        assert.strictEqual(resumeCount, backup.collectionsSnapshot.resumeCount, "Resume count must be untouched");
        assert.strictEqual(userCount, backup.collectionsSnapshot.userCount, "User count must be untouched");
        assert.strictEqual(savedJobCount, backup.collectionsSnapshot.savedJobCount, "SavedJob count must be untouched");

        // 2. Verify zero non-empty optionalSkills and verify certifications stored separately
        const allRoles = await JobRole.find({}).lean();
        const rolesWithOptional = allRoles.filter((r) => Array.isArray(r.optionalSkills) && r.optionalSkills.length > 0);
        const rolesWithCerts = allRoles.filter((r) => Array.isArray(r.certifications) && r.certifications.length > 0);
        const reviewRoles = allRoles.filter((r) => r.needsDataReview === true);
        const unevaluableRoles = allRoles.filter((r) => r.canReliablyEvaluate === false);

        console.log("\n2. Dataset Fields & Review Flag Audit:");
        console.log(`   Roles with optionalSkills > 0: ${rolesWithOptional.length} (expected 0)`);
        console.log(`   Roles with certifications:     ${rolesWithCerts.length}`);
        console.log(`   Roles flagged needsDataReview: ${reviewRoles.length}`);
        console.log(`   Roles with canReliablyEvaluate=false ("Requirements need review" in UI): ${unevaluableRoles.length}`);

        assert.strictEqual(rolesWithOptional.length, 0, "All CSV JobRoles must have optionalSkills = []");
        assert.strictEqual(rolesWithCerts.length, 486, "Certifications column must be populated separately");

        // Verify unique titles (no colliding duplicate titles remain)
        const titleSet = new Set(allRoles.map((r) => r.title));
        assert.strictEqual(titleSet.size, 486, "All 486 JobRole titles must be uniquely addressable");

        // 3. Fetch real DB records for Backend, Frontend, Full Stack, Data Analyst
        const backEnd = await JobRole.findOne({ title: "BACK END DEVELOPER" });
        const frontEnd = await JobRole.findOne({ title: "Front End Developer" });
        const frontEndUpper = await JobRole.findOne({ title: "FRONT END DEVELOPER" });
        const fullStack = await JobRole.findOne({ title: "Full Stack Developer" });
        const fullStackUpper = await JobRole.findOne({ title: "FULL STACK DEVELOPER" });
        const dataAnalyst = await JobRole.findOne({ title: "DATA ANALYST" });
        const dataAnalystVariant = await JobRole.findOne({ title: "DATA ANALYST (CSV Row 249)" });

        assert(backEnd && frontEnd && frontEndUpper && fullStack && fullStackUpper && dataAnalyst && dataAnalystVariant);

        // Verify Certifications isolation on BACK END DEVELOPER
        assert.strictEqual(backEnd.optionalSkills.length, 0);
        assert.strictEqual(backEnd.certifications.length, 2);
        assert.strictEqual(backEnd.needsDataReview, true);
        assert.strictEqual(backEnd.canReliablyEvaluate, false);
        assert.deepStrictEqual(backEnd.requiredSkills, [
            "server-side programming",
            "databases",
            "api development",
            "frameworks"
        ]);

        // Test scoring against certifications ONLY (must score 0% — certs are separate from ATS scoring)
        const certsOnlyRes = calculateScore(["AWS", "Java"], backEnd);
        assert.strictEqual(certsOnlyRes.matchScore, 0, "Certifications must not contribute to ATS score");
        const mlEng = await JobRole.findOne({ title: "Machine Learning Engineer" });
        assert.strictEqual(calculateScore(["Azure"], mlEng).matchScore, 0, "Azure cert must not give ML Engineer points");

        // 4. Test Backend, Frontend, Full Stack, Data Analyst against actual MongoDB records
        const uploadsDir = path.join(__dirname, "../uploads");
        const pdfs = fs.readdirSync(uploadsDir).filter((f) => f.toLowerCase().endsWith(".pdf")).reverse();
        let realPdfSkills = [];
        for (const f of pdfs) {
            try {
                const txt = await extractTextFromPDF(path.join(uploadsDir, f));
                if (txt && txt.length > 500) {
                    const s = extractSkillsFromText(txt);
                    if (s.length >= 25) {
                        realPdfSkills = s;
                        break;
                    }
                }
            } catch (_) {}
        }

        const frontendOnly = ["HTML5", "CSS3", "JavaScript", "React", "AngularJS", "Vue.js", "TypeScript", "Sass"];
        const backendOnly = ["NodeJS", "Express", "MongoDB", "SQL", "PostgreSQL", "Java", "Spring", "Python", "Django", "REST API", "Docker"];

        console.log("\n3. Live MongoDB Role Scoring Tests:");

        const backendScoreReal = calculateScore(realPdfSkills, backEnd);
        console.log(`   BACK END DEVELOPER (real PDF, DB csvRow=${backEnd.csvRow}): score=${backendScoreReal.matchScore}%, canReliablyEvaluate=${backendScoreReal.canReliablyEvaluate}, needsDataReview=${backendScoreReal.needsDataReview}`);
        assert.strictEqual(backendScoreReal.canReliablyEvaluate, false);
        assert.strictEqual(backendScoreReal.needsDataReview, true);
        assert.strictEqual(calculateScore(frontendOnly, backEnd).canReliablyEvaluate, false);

        const frontEndResOnBackendResume = calculateScore(backendOnly, frontEnd);
        const frontEndResOnFullMatch = calculateScore(["JavaScript", "HTML5", "CSS3", "React", "AngularJS", "Vue.js", "NodeJS", "TypeScript", "Sass", "UI/UX Design"], frontEnd);
        console.log(`   Front End Developer (backend-only): ${frontEndResOnBackendResume.matchScore}% (canReliablyEvaluate=${frontEndResOnBackendResume.canReliablyEvaluate})`);
        console.log(`   Front End Developer (full CSV match): ${frontEndResOnFullMatch.matchScore}%`);
        assert(frontEndResOnBackendResume.matchScore <= 15);
        assert.strictEqual(frontEndResOnFullMatch.matchScore, 100);
        assert.strictEqual(frontEnd.canReliablyEvaluate, true);

        const fullStackReal = calculateScore(realPdfSkills, fullStack);
        const fullStackUpperReal = calculateScore(realPdfSkills, fullStackUpper);
        console.log(`   Full Stack Developer (real PDF, csvRow=${fullStack.csvRow}): ${fullStackReal.matchScore}% (matched=${fullStackReal.matchedSkills.length}/${fullStack.requiredSkills.length})`);
        console.log(`   FULL STACK DEVELOPER (real PDF, csvRow=${fullStackUpper.csvRow}): ${fullStackUpperReal.matchScore}% (needsDataReview=${fullStackUpperReal.needsDataReview})`);
        assert.strictEqual(fullStackReal.matchScore, 62);
        assert.strictEqual(fullStackUpperReal.matchScore, 60); // html (HTML5), css, javascript match; 2 abstract missing -> 3/5 = 60%
        assert.strictEqual(fullStackUpper.needsDataReview, true);

        const analystMatch = calculateScore(["SQL", "Excel", "Data Visualization", "Power BI", "Python", "R", "Statistics", "Data Mining", "Data Cleansing", "Tableau", "ETL", "Data Modeling"], dataAnalyst);
        const analystFrontend = calculateScore(frontendOnly, dataAnalyst);
        const analystVariantReal = calculateScore(realPdfSkills, dataAnalystVariant);
        console.log(`   DATA ANALYST (Row 72, full match): ${analystMatch.matchScore}%, (frontend-only): ${analystFrontend.matchScore}%`);
        console.log(`   DATA ANALYST (CSV Row 249): req=${dataAnalystVariant.requiredSkills.length}, needsDataReview=${dataAnalystVariant.needsDataReview}, realPDF=${analystVariantReal.matchScore}%`);
        assert.strictEqual(analystMatch.matchScore, 100);
        assert.strictEqual(analystFrontend.matchScore, 0);

        console.log("\n=== POST-IMPORT MONGODB VERIFICATION COMPLETE: ALL CHECKS PASSED ===");
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((err) => {
    console.error("Post-import verification failed:", err);
    process.exit(1);
});
