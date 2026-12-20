const fs = require("fs");
const path = require("path");
const upload = require("../config/multer");
const extractTextFromPDF = require("../utils/pdfParser");
const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const recommendJobs = require("../utils/recommendJobs");
const generateFeedback = require("../utils/aiFeedback");
const { analyzeJobDescription } = require("../utils/jdAnalyzer");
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
        const params = roleParams || {};
        const rawJd = typeof params.jobDescription === "string" ? params.jobDescription.trim() : "";
        const isJdMode = params.analysisMode === "job_description" || rawJd.length > 0;

        let selectedRole = null;
        let roleResolutionMethod = "";
        let legacyRoleInferred = false;
        let resolvedRoleTitle = "";
        let jdDetails = null;
        let scoringRoleData = null;

        if (isJdMode) {
            if (!rawJd || rawJd.length < 20 || rawJd.length > 15000) {
                return {
                    status: 400,
                    body: { message: "Job description must be between 20 and 15,000 characters" }
                };
            }
            jdDetails = analyzeJobDescription(rawJd);
            const customTitle = typeof params.role === "string" && params.role.trim()
                ? params.role.trim().slice(0, 120)
                : "Custom Job Description";
            resolvedRoleTitle = customTitle;
            roleResolutionMethod = "job_description";
            scoringRoleData = {
                requiredSkills: [...jdDetails.requiredSkills, ...jdDetails.unverifiableRequirements],
                optionalSkills: jdDetails.preferredSkills
            };
        } else {
            const resolved = await jobRoleRepository.resolveTargetRole(params);
            if (!resolved) {
                return { status: 404, body: { message: "Role not found in database" } };
            }
            selectedRole = resolved.selectedRole;
            roleResolutionMethod = resolved.roleResolutionMethod;
            legacyRoleInferred = resolved.legacyRoleInferred;
            resolvedRoleTitle = selectedRole.displayTitle || selectedRole.title;
            scoringRoleData = selectedRole;
        }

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
        const result = calculateScore(resumeSkills, scoringRoleData);
        const sectionAnalysis = analyzeSections(resumeText);

        let recommendedJobs = [];
        try {
            recommendedJobs = await recommendJobs(resumeSkills);
        } catch (err) {
            logger.warn("recommend_jobs_error", { requestId, message: err.message });
        }

        const aiContextTitle = isJdMode
            ? `${resolvedRoleTitle} (Required skills: ${jdDetails.requiredSkills.slice(0, 10).join(", ") || "see JD"})`
            : resolvedRoleTitle;

        let aiFeedback = null;
        let aiError = null;
        const aiStart = Date.now();
        try {
            aiFeedback = await generateFeedback(resumeText, aiContextTitle);
            metrics.recordAiTiming(Date.now() - aiStart, { ok: true, isTimeout: false });
        } catch (error) {
            const status = error.status || 500;
            const code = error.code || "AI_FEEDBACK_FAILED";
            const message = error.message || "AI feedback generation failed";
            const retryable = Boolean(error.retryable);
            metrics.recordAiTiming(Date.now() - aiStart, {
                ok: false,
                isTimeout: code === "GROQ_TIMEOUT" || code === "GEMINI_TIMEOUT" || status === 504
            });
            console.error(`AI ERROR [${status} / ${code}]:`, message);
            logger.warn("ai_feedback_failed", { requestId, status, code, retryable });
            aiError = { status, code, message, retryable };
        }

        const roleSourceRows = selectedRole && Array.isArray(selectedRole.sourceRows) ? selectedRole.sourceRows : [];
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
            ...(selectedRole?._id ? { roleId: selectedRole._id } : {}),
            roleKey: selectedRole?.roleKey || "",
            roleSourceRows,
            roleResolutionMethod,
            legacyRoleInferred,
            analysisMode: isJdMode ? "job_description" : "role_template",
            ...(isJdMode ? {
                targetDescription: rawJd,
                jdExtractionVersion: jdDetails.jdExtractionVersion,
                jdDetails
            } : {}),
            matchedSkills: result.matchedSkills,
            matchedOptionalSkills: result.matchedOptionalSkills,
            missingOptionalSkills: result.missingOptionalSkills,
            scoreFormulaExplanation: result.formulaExplanation,
            missingSkills: result.missingSkills,
            ...(aiFeedback ? { aiFeedback } : {}),
            structureScore: sectionAnalysis.structureScore,
            sectionDetails: sectionAnalysis.sections,
            recommendedJobs
        });

        const scoreBreakdown = {
            matchScore: result.matchScore,
            scoreDisplay: result.scoreDisplay,
            evaluationStatus: result.evaluationStatus,
            verifiableSkillCount: result.verifiableSkillCount,
            matchedVerifiableCount: result.matchedVerifiableCount,
            totalRequirementsCount: result.totalRequirementsCount,
            unverifiableCount: result.unverifiableCount,
            matchedSkills: result.matchedSkills,
            missingSkills: result.missingSkills,
            matchedOptionalSkills: result.matchedOptionalSkills,
            missingOptionalSkills: result.missingOptionalSkills,
            unverifiableRequirements: result.unverifiableRequirements,
            formulaExplanation: result.formulaExplanation,
            needsDataReview: result.needsDataReview,
            canReliablyEvaluate: result.canReliablyEvaluate
        };

        return {
            status: 200,
            body: {
                _id: saved._id,
                analysisMode: isJdMode ? "job_description" : "role_template",
                ...(isJdMode ? { jdDetails, targetDescription: rawJd } : {}),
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
                matchedSkills: result.matchedSkills,
                matchedOptionalSkills: result.matchedOptionalSkills,
                missingOptionalSkills: result.missingOptionalSkills,
                scoreFormulaExplanation: result.formulaExplanation,
                scoreBreakdown,
                role: resolvedRoleTitle,
                roleId: selectedRole?._id || null,
                roleKey: selectedRole?.roleKey || "",
                roleSourceRows,
                roleResolutionMethod,
                legacyRoleInferred,
                certifications: selectedRole && Array.isArray(selectedRole.certifications) ? selectedRole.certifications : [],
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
