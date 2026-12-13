require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const upload = require("./config/multer");

const connectDB = require("./config/db");
const extractTextFromPDF = require("./utils/pdfParser");
const extractSkillsFromText = require("./utils/skillExtractor");
const calculateScore = require("./utils/calculateScore");
const generateFeedback = require("./utils/aiFeedback");
const analyzeSections = require("./utils/resumeSectionAnalyzer");
const recommendJobs = require("./utils/recommendJobs");
const axios = require("axios");


const mongoose = require("mongoose");
const Resume = require("./models/Resume");
const JobRole = require("./models/JobRole");
const protect = require("./middleware/authMiddleware");
const { normalizeTitleForGrouping } = require("./utils/jobRoleNormalizer");

const authRoutes = require("./routes/authRoutes");
const jobRoutes = require("./routes/jobRoutes");
const recommendationRoutes = require("./routes/recommendationRoutes");
const jobFetcher = require("./routes/jobFetcher");
const savedJobsRoutes = require("./routes/savedJobs");

const app = express();
const PORT = process.env.PORT || 5000;

const devOrigins = ["http://localhost:5173", "http://localhost:4173"];
const productionOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
const allowedOrigins =
    process.env.NODE_ENV === "production" ? productionOrigins : devOrigins;

if (process.env.NODE_ENV !== "test" && require.main === module) {
    connectDB();
}

app.use(
    cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.includes(origin)) {
                callback(null, true);
                return;
            }

            callback(new Error("Not allowed by CORS"));
        },
        credentials: true,
    })
);
app.use(express.json());

app.use("/api/saved-jobs", savedJobsRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/jobs", jobFetcher);
app.use("/api/recommendations", recommendationRoutes);

app.get("/api/test", (req, res) => {
    res.send("TEST WORKING");
});

app.get("/api/test-analyze", (req, res) => {
    res.send("Analyze route file is active");
});


async function safeUnlink(filePath) {
    if (!filePath || typeof filePath !== "string") return;
    const resolvedUploadDir = path.resolve(upload.uploadDir);
    const resolvedTarget = path.resolve(filePath);
    if (!resolvedTarget.startsWith(resolvedUploadDir + path.sep)) {
        return;
    }
    try {
        await fs.promises.unlink(resolvedTarget);
    } catch (err) {
        if (err && err.code !== "ENOENT") {
            console.error("Temp file cleanup failed:", err.message);
        }
    }
}

app.post(
    "/api/analyze",
    protect,
    (req, res, next) => {
        upload.single("resume")(req, res, (err) => {
            if (err instanceof multer.MulterError) {
                if (err.code === "LIMIT_FILE_SIZE") {
                    return res.status(413).json({ message: "File size exceeds 5MB limit" });
                }
                return res.status(400).json({ message: err.message });
            } else if (err) {
                return res.status(400).json({ message: err.message });
            }
            next();
        });
    },
    async (req, res) => {
        const tempFilePath = req.file?.path;
        try {
            const { role, roleId, roleKey } = req.body || {};

            if (!req.file || !tempFilePath) {
                return res.status(400).json({ message: "No resume file uploaded" });
            }

            let selectedRole = null;
            let roleResolutionMethod = "";
            let legacyRoleInferred = false;

            if (roleId && mongoose.Types.ObjectId.isValid(roleId)) {
                selectedRole = await JobRole.findById(roleId);
                if (selectedRole) {
                    roleResolutionMethod = "direct_id";
                }
            }

            if (!selectedRole && roleKey && typeof roleKey === "string") {
                selectedRole = await JobRole.findOne({ roleKey: roleKey.trim() });
                if (selectedRole) {
                    roleResolutionMethod = "direct_key";
                }
            }

            if (!selectedRole && role && typeof role === "string") {
                const trimmedRole = role.trim();
                const normalizedLookup = normalizeTitleForGrouping(trimmedRole);
                selectedRole = await JobRole.findOne({
                    $or: [
                        { normalizedTitle: normalizedLookup },
                        { displayTitle: trimmedRole },
                        { title: trimmedRole },
                        { sourceTitles: trimmedRole }
                    ]
                });
                if (selectedRole) {
                    roleResolutionMethod = "inferred_from_legacy_title";
                    legacyRoleInferred = true;
                }
            }

            if (!selectedRole) {
                return res.status(404).json({ message: "Role not found in database" });
            }

            const resolvedRoleTitle = selectedRole.displayTitle || selectedRole.title;
            const resumeText = await extractTextFromPDF(tempFilePath);
            // Delete temp PDF immediately after text extraction rather than waiting for Gemini/DB
            await safeUnlink(tempFilePath);
            const resumeSkills = extractSkillsFromText(resumeText);

            const result = calculateScore(resumeSkills, selectedRole);

            const sectionAnalysis = analyzeSections(resumeText);
            let recommendedJobs = [];
            try {
                recommendedJobs = await recommendJobs(resumeSkills);
            } catch (err) {
                console.log("Recommend jobs error:", err.message);
            }

            let aiFeedback = null;
            let aiError = null;
            try {
                aiFeedback = await generateFeedback(resumeText, resolvedRoleTitle);
            } catch (error) {
                const status = error.status || 500;
                const code = error.code || "AI_FEEDBACK_FAILED";
                const message = error.message || "AI feedback generation failed";
                const retryable = Boolean(error.retryable);
                console.error(`AI ERROR [${status} / ${code}]:`, message);
                aiError = { status, code, message, retryable };
            }

            const userId = req.user && (req.user._id || req.user);
            if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
                return res.status(401).json({ message: "Authentication required" });
            }
            const roleSourceRows = Array.isArray(selectedRole.sourceRows) ? selectedRole.sourceRows : [];
            const saved = await Resume.create({
                user: userId,
                fileName: upload.sanitizeOriginalFilename(req.file.originalname),
                detectedSkills: resumeSkills,
                matchScore: result.matchScore,
                scoreDisplay: result.scoreDisplay,
                evaluationStatus: result.evaluationStatus,
                verifiableSkillCount: result.verifiableSkillCount,
                totalRequirementsCount: result.totalRequirementsCount,
                unverifiableCount: result.unverifiableCount,
                needsDataReview: result.needsDataReview,
                canReliablyEvaluate: result.canReliablyEvaluate,
                unverifiableRequirements: result.unverifiableRequirements,
                role: resolvedRoleTitle,
                roleId: selectedRole._id,
                roleKey: selectedRole.roleKey || "",
                roleSourceRows,
                roleResolutionMethod,
                legacyRoleInferred,
                missingSkills: result.missingSkills,
                ...(aiFeedback ? { aiFeedback } : {}),
                structureScore: sectionAnalysis.structureScore,
                sectionDetails: sectionAnalysis.sections,
                recommendedJobs
            });
            res.json({
                _id: saved._id,
                matchScore: result.matchScore,
                scoreDisplay: result.scoreDisplay,
                evaluationStatus: result.evaluationStatus,
                verifiableSkillCount: result.verifiableSkillCount,
                matchedVerifiableCount: result.matchedVerifiableCount,
                totalRequirementsCount: result.totalRequirementsCount,
                unverifiableCount: result.unverifiableCount,
                needsDataReview: result.needsDataReview,
                canReliablyEvaluate: result.canReliablyEvaluate,
                unverifiableRequirements: result.unverifiableRequirements,
                role: resolvedRoleTitle,
                roleId: selectedRole._id,
                roleKey: selectedRole.roleKey || "",
                roleSourceRows,
                roleResolutionMethod,
                legacyRoleInferred,
                certifications: Array.isArray(selectedRole.certifications) ? selectedRole.certifications : [],
                detectedSkills: resumeSkills,
                missingSkills: result.missingSkills,
                aiFeedback,
                ...(aiError ? { aiError } : {}),
                structureScore: sectionAnalysis.structureScore,
                sectionDetails: sectionAnalysis.sections,
                recommendedJobs
            });
        } catch (error) {
            console.log("ANALYZE ERROR:", error.message || error);
            const isClientError = error instanceof extractTextFromPDF.PdfValidationError ||
                (error.message && (
                    error.message.includes("PDF") ||
                    error.message.includes("signature") ||
                    error.message.includes("Corrupt")
                ));
            res.status(isClientError ? 400 : 500).json({
                message: isClientError ? error.message : "Resume analysis failed"
            });
        } finally {
            await safeUnlink(tempFilePath);
        }
    }
);


app.get("/api/resumes", protect, async (req, res) => {
    try {
        const userId = req.user && (req.user._id || req.user);
        if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const resumes = await Resume.find({ user: userId }).sort({
            createdAt: -1,
        });

        res.json(resumes);
    } catch (err) {
        console.error("Fetch resumes error:", err.message);
        res.status(500).json({ message: "Failed to fetch resumes" });
    }
});

app.get("/api/resumes/:id", protect, async (req, res) => {
    try {
        const userId = req.user && (req.user._id || req.user);
        if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid resume ID format" });
        }
        const resume = await Resume.findOne({ _id: id, user: userId });
        if (!resume) {
            return res.status(404).json({ message: "Resume analysis not found or unauthorized" });
        }
        return res.json(resume);
    } catch (err) {
        console.error("Fetch resume detail error:", err.message);
        return res.status(500).json({ message: "Failed to fetch resume analysis" });
    }
});

app.get("/api/protected", protect, (req, res) => {
    res.json({ message: "Protected data accessed", user: req.user });
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`🚀 Server running on port ${PORT}`);
    });
}

module.exports = app;
