const fs = require("fs");
const path = require("path");
const upload = require("../config/multer");
const extractTextFromPDF = require("../utils/pdfParser");
const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const recommendJobs = require("../utils/recommendJobs");
const generateFeedback = require("../utils/aiFeedback");
const jobRoleRepository = require("../repositories/jobRoleRepository");
const resumeRepository = require("../repositories/resumeRepository");
const metrics = require("../utils/metrics");
const logger = require("../utils/logger");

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
            logger.warn("temp_file_cleanup_failed", { message: err.message });
        }
    }
}

async function analyzeUploadedResume({ userId, file, roleParams, requestId }) {
    const tempFilePath = file?.path;
    try {
        const resolved = await jobRoleRepository.resolveTargetRole(roleParams || {});
        if (!resolved) {
            return { status: 404, body: { message: "Role not found in database" } };
        }

        const { selectedRole, roleResolutionMethod, legacyRoleInferred } = resolved;
        const resolvedRoleTitle = selectedRole.displayTitle || selectedRole.title;

        const pdfStart = Date.now();
        let resumeText;
        try {
            resumeText = await extractTextFromPDF(tempFilePath);
            metrics.recordPdfTiming(Date.now() - pdfStart, true);
        } catch (pdfErr) {
            metrics.recordPdfTiming(Date.now() - pdfStart, false);
            throw pdfErr;
        } finally {
            await safeUnlink(tempFilePath);
        }

        const resumeSkills = extractSkillsFromText(resumeText);
        const result = calculateScore(resumeSkills, selectedRole);
        const sectionAnalysis = analyzeSections(resumeText);

        let recommendedJobs = [];
        try {
            recommendedJobs = await recommendJobs(resumeSkills);
        } catch (err) {
            logger.warn("recommend_jobs_error", { requestId, message: err.message });
        }

        let aiFeedback = null;
        let aiError = null;
        const aiStart = Date.now();
        try {
            aiFeedback = await generateFeedback(resumeText, resolvedRoleTitle);
            metrics.recordGeminiTiming(Date.now() - aiStart, { ok: true, isTimeout: false });
        } catch (error) {
            const status = error.status || 500;
            const code = error.code || "AI_FEEDBACK_FAILED";
            const message = error.message || "AI feedback generation failed";
            const retryable = Boolean(error.retryable);
            metrics.recordGeminiTiming(Date.now() - aiStart, {
                ok: false,
                isTimeout: code === "GEMINI_TIMEOUT" || status === 504
            });
            console.error(`AI ERROR [${status} / ${code}]:`, message);
            logger.warn("gemini_feedback_failed", { requestId, status, code, retryable });
            aiError = { status, code, message, retryable };
        }

        const roleSourceRows = Array.isArray(selectedRole.sourceRows) ? selectedRole.sourceRows : [];
        const saved = await resumeRepository.createAnalysisRecord({
            user: userId,
            fileName: upload.sanitizeOriginalFilename(file.originalname),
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

        return {
            status: 200,
            body: {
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
            }
        };
    } finally {
        await safeUnlink(tempFilePath);
    }
}

module.exports = {
    analyzeUploadedResume,
    safeUnlink
};
