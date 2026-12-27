const fs = require("fs");
const path = require("path");
const upload = require("../config/multer");
const extractTextFromPDF = require("../utils/pdfParser");
const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const { calculateResumeReadiness, computeCompositeAtsScore } = require("../utils/resumeQualityScorer");
const recommendJobs = require("../utils/recommendJobs");
const generateFeedback = require("../utils/aiFeedback");
const { analyzeJobDescription, evaluateVacancyFit } = require("../utils/jdAnalyzer");
const { fetchMarketRoleRequirements } = require("../utils/liveMarketRoles");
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
        const rawRole = typeof params.role === "string" ? params.role.trim() : "";
        const rawRoleId = typeof params.roleId === "string" ? params.roleId.trim() : "";
        const rawRoleKey = typeof params.roleKey === "string" ? params.roleKey.trim() : "";
        const requestedMode = typeof params.analysisMode === "string" ? params.analysisMode.trim() : "";

        const hasRoleLookup = Boolean(rawRole || rawRoleId || rawRoleKey);
        const isJdMode = requestedMode === "job_description" || rawJd.length > 0;
        const isLiveMarketRequested = requestedMode === "live_market";
        const isGeneralAudit = requestedMode === "general_audit" || (!isJdMode && !isLiveMarketRequested && !hasRoleLookup);

        let selectedRole = null;
        let roleResolutionMethod = "";
        let legacyRoleInferred = false;
        let resolvedRoleTitle = "";
        let jdDetails = null;
        let scoringRoleData = null;
        let analysisMode = "role_template";
        let liveMarketMeta = null;

        if (isJdMode) {
            if (!rawJd || rawJd.length < 20 || rawJd.length > 15000) {
                return {
                    status: 400,
                    body: { message: "Job description must be between 20 and 15,000 characters" }
                };
            }
            analysisMode = "job_description";
            jdDetails = analyzeJobDescription(rawJd);
            resolvedRoleTitle = rawRole ? rawRole.slice(0, 120) : "Custom Job Description";
            roleResolutionMethod = "job_description";
            scoringRoleData = {
                requiredSkills: [...jdDetails.requiredSkills, ...jdDetails.unverifiableRequirements],
                optionalSkills: jdDetails.preferredSkills
            };
        } else if (isGeneralAudit) {
            analysisMode = "general_audit";
            resolvedRoleTitle = rawRole ? rawRole.slice(0, 120) : "General Resume Readiness Audit";
            roleResolutionMethod = "general_audit";
        } else if (isLiveMarketRequested) {
            if (!rawRole || rawRole.length < 2) {
                return {
                    status: 400,
                    body: { message: "Please provide a target job title for Live Market analysis" }
                };
            }
            const marketRole = await fetchMarketRoleRequirements(rawRole.slice(0, 120), {
                fetcher: params.marketFetcher
            });
            if (marketRole && Array.isArray(marketRole.requiredSkills) && marketRole.requiredSkills.length > 0) {
                analysisMode = "live_market";
                resolvedRoleTitle = rawRole.slice(0, 120);
                roleResolutionMethod = "live_market_consensus";
                scoringRoleData = marketRole;
                liveMarketMeta = marketRole.sourceMeta;
            } else {
                // Graceful fallback to General Readiness Audit when live market feeds return empty/offline
                analysisMode = "general_audit";
                resolvedRoleTitle = rawRole.slice(0, 120);
                roleResolutionMethod = "general_audit";
                liveMarketMeta = {
                    mode: "live_market_unavailable",
                    providers: [],
                    postingsAnalyzed: 0,
                    consensusThreshold: 0,
                    sampleRoles: []
                };
            }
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

            // Step 2: When a DB role cannot be reliably evaluated from CSV (NEEDS_REVIEW), attempt live market consensus fallback
            if (selectedRole.canReliablyEvaluate === false) {
                const marketRole = await fetchMarketRoleRequirements(resolvedRoleTitle, {
                    fetcher: params.marketFetcher
                });
                if (marketRole && Array.isArray(marketRole.requiredSkills) && marketRole.requiredSkills.length > 0) {
                    analysisMode = "live_market";
                    roleResolutionMethod = "live_market_consensus";
                    scoringRoleData = marketRole;
                    liveMarketMeta = marketRole.sourceMeta;
                }
            }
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
        const sectionAnalysis = analyzeSections(resumeText);

        let recommendedJobs = [];
        try {
            recommendedJobs = await recommendJobs(resumeSkills);
        } catch (err) {
            logger.warn("recommend_jobs_error", { requestId, message: err.message });
        }

        const readiness = calculateResumeReadiness({
            resumeText,
            detectedSkills: resumeSkills,
            sectionAnalysis,
            recommendedJobs
        });

        if (isJdMode && jdDetails) {
            const vacancyFit = evaluateVacancyFit({ jdDetails, sectionAnalysis });
            jdDetails = { ...jdDetails, vacancyFit };
            if (vacancyFit.experience?.status === "gap") {
                readiness.improvements = [...(readiness.improvements || []), vacancyFit.experience.summary];
            }
            if (vacancyFit.education?.status === "gap") {
                readiness.improvements = [...(readiness.improvements || []), vacancyFit.education.summary];
            }
        }

        let result;
        let composite;
        if (analysisMode === "general_audit") {
            result = {
                matchScore: readiness.overallScore,
                scoreDisplay: `${readiness.overallScore}/100 (ATS Readiness)`,
                evaluationStatus: "COMPLETE_EVALUATION",
                matchedSkills: resumeSkills,
                missingSkills: readiness.improvements,
                matchedOptionalSkills: [],
                missingOptionalSkills: [],
                verifiableSkillCount: resumeSkills.length,
                matchedVerifiableCount: resumeSkills.length,
                totalRequirementsCount: 100,
                unverifiableCount: 0,
                unverifiableRequirements: [],
                needsDataReview: false,
                canReliablyEvaluate: true,
                formulaExplanation: readiness.formulaExplanation
            };
            composite = {
                compositeScore: readiness.overallScore,
                formula: readiness.formulaExplanation
            };
        } else {
            result = calculateScore(resumeSkills, scoringRoleData);
            if (analysisMode === "live_market" && liveMarketMeta) {
                result.scoreDisplay = `${result.matchScore}% (Live Market · ${liveMarketMeta.postingsAnalyzed} postings)`;
                result.formulaExplanation = `${result.formulaExplanation} Derived from ${liveMarketMeta.postingsAnalyzed} live posting(s) via ${liveMarketMeta.providers.join(", ") || "market feeds"}.`;
            }
            composite = computeCompositeAtsScore({
                verifiedSkillScore: result.matchScore,
                evaluationStatus: result.evaluationStatus,
                matchedOptionalCount: (result.matchedOptionalSkills || []).length,
                optionalTotalCount: (result.matchedOptionalSkills || []).length + (result.missingOptionalSkills || []).length,
                readinessScore: readiness.overallScore
            });
        }

        const aiContextTitle = isJdMode
            ? `${resolvedRoleTitle} (Required skills: ${jdDetails.requiredSkills.slice(0, 10).join(", ") || "see JD"})`
            : analysisMode === "live_market" && scoringRoleData?.requiredSkills?.length
                ? `${resolvedRoleTitle} (Market skills: ${scoringRoleData.requiredSkills.slice(0, 10).join(", ")})`
                : resolvedRoleTitle;

        const missingSections = Object.entries(sectionAnalysis.sections || {})
            .filter(([, present]) => !present)
            .map(([sectionName]) => sectionName);

        let aiFeedback = null;
        let aiError = null;
        const aiStart = Date.now();
        try {
            aiFeedback = await generateFeedback(resumeText, aiContextTitle, {
                analysisContext: {
                    analysisMode,
                    evaluationStatus: result.evaluationStatus,
                    matchScore: result.matchScore,
                    compositeScore: composite.compositeScore,
                    matchedSkills: result.matchedSkills,
                    missingSkills: result.missingSkills,
                    matchedOptionalSkills: result.matchedOptionalSkills,
                    missingOptionalSkills: result.missingOptionalSkills,
                    missingSections,
                    readinessImprovements: readiness.improvements,
                    jdExperienceRequirements: jdDetails?.experienceRequirements,
                    jdEducationRequirements: jdDetails?.educationRequirements
                }
            });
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
            analysisMode,
            ...(isJdMode ? {
                targetDescription: rawJd,
                jdExtractionVersion: jdDetails.jdExtractionVersion,
                jdDetails
            } : {}),
            matchedSkills: result.matchedSkills,
            matchedOptionalSkills: result.matchedOptionalSkills,
            missingOptionalSkills: result.missingOptionalSkills,
            scoreFormulaExplanation: result.formulaExplanation,
            compositeScore: composite.compositeScore,
            compositeFormula: composite.formula,
            readinessScore: readiness.overallScore,
            readinessBreakdown: readiness,
            ...(liveMarketMeta ? { liveMarketMeta } : {}),
            missingSkills: result.missingSkills,
            ...(aiFeedback ? { aiFeedback } : {}),
            structureScore: sectionAnalysis.structureScore,
            sectionDetails: sectionAnalysis.sections,
            recommendedJobs
        });

        const scoreBreakdown = {
            matchScore: result.matchScore,
            compositeScore: composite.compositeScore,
            compositeFormula: composite.formula,
            readinessScore: readiness.overallScore,
            readinessBreakdown: readiness,
            ...(liveMarketMeta ? { liveMarketMeta } : {}),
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
                analysisMode,
                ...(isJdMode ? { jdDetails, targetDescription: rawJd } : {}),
                matchScore: result.matchScore,
                compositeScore: composite.compositeScore,
                compositeFormula: composite.formula,
                readinessScore: readiness.overallScore,
                readinessBreakdown: readiness,
                ...(liveMarketMeta ? { liveMarketMeta } : {}),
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
