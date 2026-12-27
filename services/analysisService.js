const fs = require("fs");
const path = require("path");
const upload = require("../config/multer");
const extractTextFromPDF = require("../utils/pdfParser");
const extractSkillsFromText = require("../utils/skillExtractor");
const calculateScore = require("../utils/calculateScore");
const analyzeSections = require("../utils/resumeSectionAnalyzer");
const {
    calculateResumeReadiness,
    computeCompositeAtsScore,
    buildScoreExplanation
} = require("../utils/resumeQualityScorer");
const recommendJobs = require("../utils/recommendJobs");
const generateFeedback = require("../utils/aiFeedback");
const { generateLocalCoaching } = require("../utils/localCoachingEngine");
const { prepareSanitizedAiContext, prepareSanitizedAiContextFromRecord } = require("../utils/resumeSanitizer");
const { analyzeJobDescription, evaluateVacancyFit } = require("../utils/jdAnalyzer");
const { fetchMarketRoleRequirements, buildNoLiveDataMeta } = require("../utils/liveMarketRoles");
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

function parseConsentFlag(rawValue) {
    if (rawValue === true) return true;
    if (typeof rawValue === "string") {
        const normalized = rawValue.trim().toLowerCase();
        return normalized === "true" || normalized === "1" || normalized === "yes";
    }
    return false;
}

async function resolveCoachingWithFallback({
    aiConsent = false,
    forceSanitizationFailure = false,
    resumeText = "",
    preSanitizedResult = null,
    resolvedRoleTitle,
    analysisMode,
    result,
    roleMatchScore,
    readiness,
    skillClassification,
    scoreExplanation,
    sectionDetails,
    experienceDetails,
    jdDetails,
    liveMarketMeta,
    requestId
}) {
    const buildLocal = () => generateLocalCoaching({
        role: resolvedRoleTitle,
        analysisMode,
        evaluationStatus: result.evaluationStatus,
        roleMatchScore,
        resumeQualityScore: readiness.resumeQualityScore,
        evidenceStrengthScore: readiness.evidenceStrengthScore,
        generalReadinessScore: readiness.generalReadinessScore,
        skillClassification,
        detectedSkills: skillClassification.detectedSkills || [],
        matchedSkills: result.matchedSkills || [],
        missingSkills: result.missingSkills || [],
        matchedOptionalSkills: result.matchedOptionalSkills || [],
        missingOptionalSkills: result.missingOptionalSkills || [],
        unverifiableRequirements: result.unverifiableRequirements || [],
        sectionDetails,
        experienceDetails,
        improvements: readiness.improvements || [],
        jdDetails,
        liveMarketMeta
    });

    if (!aiConsent) {
        return {
            aiFeedback: buildLocal(),
            aiConsentGiven: false,
            aiProvider: "local",
            aiModel: "deterministic-local-v1",
            aiGeneratedAt: new Date(),
            aiProcessingStatus: "local_only_no_consent",
            aiStatusDetail: "External Groq AI processing not enabled by user consent; generated local deterministic coaching.",
            externalAiSent: false,
            aiError: null
        };
    }

    const prep = preSanitizedResult || prepareSanitizedAiContext({
        resumeText,
        roleTitle: resolvedRoleTitle,
        analysisMode,
        evaluationStatus: result.evaluationStatus,
        roleMatchScore,
        resumeQualityScore: readiness.resumeQualityScore,
        evidenceStrengthScore: readiness.evidenceStrengthScore,
        generalReadinessScore: readiness.generalReadinessScore,
        skillClassification,
        matchedSkills: result.matchedSkills || [],
        missingSkills: result.missingSkills || [],
        matchedOptionalSkills: result.matchedOptionalSkills || [],
        missingOptionalSkills: result.missingOptionalSkills || [],
        unverifiableRequirements: result.unverifiableRequirements || [],
        scoreExplanation,
        sectionDetails,
        experienceDetails,
        jdDetails,
        readinessImprovements: readiness.improvements || [],
        forceSanitizationFailure
    });

    if (!prep.safeToSend) {
        logger.warn("sanitization_blocked_external_ai", {
            requestId,
            reason: prep.reason
        });
        return {
            aiFeedback: buildLocal(),
            aiConsentGiven: true,
            aiProvider: "local",
            aiModel: "deterministic-local-v1",
            aiGeneratedAt: new Date(),
            aiProcessingStatus: "local_fallback_sanitization_blocked",
            aiStatusDetail: prep.reason,
            externalAiSent: false,
            aiError: {
                status: 422,
                code: "SANITIZATION_BLOCKED",
                message: prep.reason,
                retryable: false
            }
        };
    }

    const aiStart = Date.now();
    try {
        const llmFeedback = await generateFeedback(prep.payload, resolvedRoleTitle, {
            forceSanitizationFailure
        });
        metrics.recordAiTiming(Date.now() - aiStart, { ok: true, isTimeout: false });
        const usedModel = llmFeedback.aiModel || process.env.GROQ_MODEL || "";
        return {
            aiFeedback: llmFeedback,
            aiConsentGiven: true,
            aiProvider: "groq",
            aiModel: usedModel,
            aiGeneratedAt: new Date(),
            aiProcessingStatus: "groq_success",
            aiStatusDetail: "",
            externalAiSent: true,
            aiError: null
        };
    } catch (error) {
        const status = error?.status || 500;
        const code = error?.code || "GROQ_REQUEST_FAILED";
        const sanitizeFn = typeof generateFeedback.sanitizeErrorMessage === "function"
            ? generateFeedback.sanitizeErrorMessage
            : (m) => String(m || "Groq request failed");
        const safeMessage = sanitizeFn(error?.message) || "Groq AI feedback unavailable; local coaching displayed instead.";
        const retryable = Boolean(error?.retryable);

        metrics.recordAiTiming(Date.now() - aiStart, {
            ok: false,
            isTimeout: status === 504
        });
        logger.warn("groq_coaching_fallback", { requestId, status, code, retryable });

        const isUnconfigured = code === "GROQ_API_KEY_MISSING" || code === "GROQ_MODEL_MISSING";
        const isSanitizationBlocked = code === "SANITIZATION_BLOCKED";

        return {
            aiFeedback: buildLocal(),
            aiConsentGiven: true,
            aiProvider: "local",
            aiModel: "deterministic-local-v1",
            aiGeneratedAt: new Date(),
            aiProcessingStatus: isSanitizationBlocked
                ? "local_fallback_sanitization_blocked"
                : isUnconfigured
                    ? "local_fallback_unconfigured"
                    : "local_fallback_error",
            aiStatusDetail: safeMessage,
            externalAiSent: !isUnconfigured && !isSanitizationBlocked,
            aiError: {
                status,
                code,
                message: safeMessage,
                retryable
            }
        };
    }
}

async function analyzeUploadedResume({ userId, file, roleParams, requestId }) {
    const tempFilePath = file?.path;
    let resumeText = null;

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
            analysisMode = "live_market";
            resolvedRoleTitle = rawRole.slice(0, 120);
            const marketRole = await fetchMarketRoleRequirements(resolvedRoleTitle, {
                fetcher: params.marketFetcher
            });
            if (marketRole && Array.isArray(marketRole.requiredSkills) && marketRole.requiredSkills.length > 0) {
                roleResolutionMethod = "live_market_consensus";
                scoringRoleData = marketRole;
                liveMarketMeta = marketRole.sourceMeta;
            } else {
                // Honest unavailability: never invent scores or pretend live market succeeded
                roleResolutionMethod = "live_market_consensus";
                scoringRoleData = null;
                liveMarketMeta = buildNoLiveDataMeta(
                    `No live external job listings with extractable requirements matched "${resolvedRoleTitle}" right now.`
                );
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
        }

        const pdfStart = Date.now();
        try {
            resumeText = await extractTextFromPDF(tempFilePath);
            metrics.recordPdfTiming(Date.now() - pdfStart, true);
        } catch (pdfErr) {
            metrics.recordPdfTiming(Date.now() - pdfStart, false);
            throw pdfErr;
        } finally {
            // Immediate temp file unlink right after local extraction (before any downstream processing)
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
        const skillClassification = readiness.skillClassification;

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
        let roleMatchScore = null;
        if (analysisMode === "general_audit") {
            roleMatchScore = null;
            result = {
                matchScore: readiness.generalReadinessScore,
                scoreDisplay: `${readiness.generalReadinessScore}/100 (General Readiness)`,
                evaluationStatus: "COMPLETE_EVALUATION",
                matchedSkills: skillClassification.detectedSkills,
                missingSkills: readiness.improvements,
                matchedOptionalSkills: [],
                missingOptionalSkills: [],
                verifiableSkillCount: skillClassification.detectedCount,
                matchedVerifiableCount: skillClassification.evidenceBackedCount,
                totalRequirementsCount: 100,
                unverifiableCount: 0,
                unverifiableRequirements: [],
                needsDataReview: false,
                canReliablyEvaluate: true,
                formulaExplanation: readiness.formulaExplanation
            };
        } else if (analysisMode === "live_market" && !scoringRoleData) {
            roleMatchScore = null;
            result = {
                matchScore: null,
                scoreDisplay: "No live data",
                evaluationStatus: "NEEDS_REVIEW",
                matchedSkills: [],
                missingSkills: [],
                matchedOptionalSkills: [],
                missingOptionalSkills: [],
                verifiableSkillCount: 0,
                matchedVerifiableCount: 0,
                totalRequirementsCount: 0,
                unverifiableCount: 0,
                unverifiableRequirements: [],
                needsDataReview: true,
                canReliablyEvaluate: false,
                formulaExplanation:
                    liveMarketMeta?.message ||
                    "No live job postings matched right now. Switch to General Audit, Job Role Profile, or Custom Job Description."
            };
        } else {
            result = calculateScore(resumeSkills, scoringRoleData);
            if (result.evaluationStatus === "NEEDS_REVIEW" || result.canReliablyEvaluate === false) {
                roleMatchScore = null;
                result.scoreDisplay = "Benchmark unavailable";
            } else {
                roleMatchScore = result.matchScore;
                if (analysisMode === "live_market" && liveMarketMeta) {
                    result.scoreDisplay = `${result.matchScore}% (Live Market · ${liveMarketMeta.postingsAnalyzed} postings)`;
                    result.formulaExplanation = `${result.formulaExplanation} Derived from ${liveMarketMeta.postingsAnalyzed} live posting(s) via ${(liveMarketMeta.providers || []).join(", ") || "market feeds"}.`;
                }
            }
        }

        const composite = analysisMode === "general_audit"
            ? { compositeScore: readiness.generalReadinessScore, formula: readiness.formulaExplanation }
            : computeCompositeAtsScore({
                roleMatchScore,
                evaluationStatus: result.evaluationStatus,
                matchedOptionalCount: (result.matchedOptionalSkills || []).length,
                optionalTotalCount: (result.matchedOptionalSkills || []).length + (result.missingOptionalSkills || []).length,
                resumeQualityScore: readiness.resumeQualityScore,
                evidenceStrengthScore: readiness.evidenceStrengthScore,
                generalReadinessScore: readiness.generalReadinessScore
            });

        const scoreExplanation = buildScoreExplanation({
            analysisMode,
            roleTitle: resolvedRoleTitle,
            roleMatchResult: result,
            readiness,
            composite,
            jdDetails,
            liveMarketMeta
        });

        const experienceDetails = {
            estimatedYears: sectionAnalysis.signals?.estimatedExperienceYears || 0,
            estimatedMonths: sectionAnalysis.signals?.estimatedExperienceMonths || 0,
            experienceSpanCount: sectionAnalysis.signals?.experienceSpanCount || 0,
            internshipDetected: Boolean(sectionAnalysis.signals?.internshipDetected),
            projectCount: sectionAnalysis.signals?.projectCount || 0,
            detectedDegrees: sectionAnalysis.signals?.detectedDegrees || [],
            educationEntriesCount: sectionAnalysis.signals?.educationEntriesCount || 0
        };

        const aiConsent = parseConsentFlag(params.aiConsent);

        // Consent-gated Groq coaching with PII scrubbing and safe deterministic local fallback
        let coachingOutcome;
        try {
            coachingOutcome = await resolveCoachingWithFallback({
                aiConsent,
                forceSanitizationFailure: Boolean(params.forceSanitizationFailure),
                resumeText,
                resolvedRoleTitle,
                analysisMode,
                result,
                roleMatchScore,
                readiness,
                skillClassification,
                scoreExplanation,
                sectionDetails: sectionAnalysis.sections,
                experienceDetails,
                jdDetails,
                liveMarketMeta,
                requestId
            });
        } finally {
            // Explicitly drop extracted resume text from RAM immediately after processing
            resumeText = null;
        }

        const {
            aiFeedback,
            aiConsentGiven,
            aiProvider,
            aiModel,
            aiGeneratedAt,
            aiProcessingStatus,
            aiStatusDetail,
            externalAiSent,
            aiError
        } = coachingOutcome;

        const roleSourceRows = selectedRole && Array.isArray(selectedRole.sourceRows) ? selectedRole.sourceRows : [];
        const privacyGuarantee = {
            rawTextPersisted: false,
            pdfPersisted: false,
            externalAiSent,
            directIdentifiersStripped: true
        };

        const saved = await resumeRepository.createAnalysisRecord({
            user: userId,
            fileName: upload.sanitizeOriginalFilename(file.originalname),
            detectedSkills: skillClassification.detectedSkills,
            evidenceBackedSkills: skillClassification.evidenceBackedSkills,
            listedOnlySkills: skillClassification.listedOnlySkills,
            independentlyVerifiedSkills: skillClassification.independentlyVerifiedSkills,
            verificationStatus: skillClassification.verificationStatus,
            matchScore: result.matchScore,
            roleMatchScore,
            resumeQualityScore: readiness.resumeQualityScore,
            evidenceStrengthScore: readiness.evidenceStrengthScore,
            generalReadinessScore: readiness.generalReadinessScore,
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
            scoreExplanation,
            experienceDetails,
            privacyGuarantee,
            aiConsentGiven,
            aiProvider,
            aiModel,
            aiGeneratedAt,
            aiProcessingStatus,
            aiStatusDetail,
            compositeScore: composite.compositeScore,
            compositeFormula: composite.formula,
            readinessScore: readiness.generalReadinessScore,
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
            roleMatchScore,
            resumeQualityScore: readiness.resumeQualityScore,
            evidenceStrengthScore: readiness.evidenceStrengthScore,
            generalReadinessScore: readiness.generalReadinessScore,
            compositeScore: composite.compositeScore,
            compositeFormula: composite.formula,
            readinessScore: readiness.generalReadinessScore,
            readinessBreakdown: readiness,
            scoreExplanation,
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
                roleMatchScore,
                resumeQualityScore: readiness.resumeQualityScore,
                evidenceStrengthScore: readiness.evidenceStrengthScore,
                generalReadinessScore: readiness.generalReadinessScore,
                compositeScore: composite.compositeScore,
                compositeFormula: composite.formula,
                readinessScore: readiness.generalReadinessScore,
                readinessBreakdown: readiness,
                scoreExplanation,
                experienceDetails,
                privacyGuarantee,
                aiConsentGiven,
                aiProvider,
                aiModel,
                aiGeneratedAt,
                aiProcessingStatus,
                aiStatusDetail,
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
                detectedSkills: skillClassification.detectedSkills,
                evidenceBackedSkills: skillClassification.evidenceBackedSkills,
                listedOnlySkills: skillClassification.listedOnlySkills,
                independentlyVerifiedSkills: skillClassification.independentlyVerifiedSkills,
                verificationStatus: skillClassification.verificationStatus,
                missingSkills: result.missingSkills,
                aiFeedback,
                ...(aiError ? { aiError } : {}),
                structureScore: sectionAnalysis.structureScore,
                sectionDetails: sectionAnalysis.sections,
                recommendedJobs
            }
        };
    } finally {
        resumeText = null;
        await safeUnlink(tempFilePath);
    }
}

/**
 * Regenerates Groq AI feedback (when user consents) or deterministic local coaching
 * in-place on an existing user-owned analysis record using derived fields only—
 * never re-uploading the PDF, never duplicating DB documents, and never mutating ATS scores.
 */
async function refreshCoachingForUser(resumeId, userId, options = {}) {
    const doc = await resumeRepository.findByIdForUser(resumeId, userId);
    if (!doc) {
        return null;
    }

    const rb = doc.readinessBreakdown || {};
    const classification = rb.skillClassification || {
        detectedSkills: Array.isArray(doc.detectedSkills) ? doc.detectedSkills : [],
        evidenceBackedSkills: Array.isArray(doc.evidenceBackedSkills) ? doc.evidenceBackedSkills : [],
        listedOnlySkills: Array.isArray(doc.listedOnlySkills) ? doc.listedOnlySkills : [],
        independentlyVerifiedSkills: [],
        detectedCount: Array.isArray(doc.detectedSkills) ? doc.detectedSkills.length : 0,
        evidenceBackedCount: Array.isArray(doc.evidenceBackedSkills) ? doc.evidenceBackedSkills.length : 0,
        listedOnlyCount: Array.isArray(doc.listedOnlySkills) ? doc.listedOnlySkills.length : 0,
        independentlyVerifiedCount: 0
    };

    const roleMatchScore = doc.roleMatchScore !== undefined
        ? doc.roleMatchScore
        : (doc.analysisMode === "general_audit" ? null : doc.matchScore ?? null);
    const readiness = {
        resumeQualityScore: doc.resumeQualityScore ?? rb.resumeQualityScore ?? doc.structureScore ?? 0,
        evidenceStrengthScore: doc.evidenceStrengthScore ?? rb.evidenceStrengthScore ?? 0,
        generalReadinessScore: doc.generalReadinessScore ?? doc.readinessScore ?? rb.overallScore ?? 0,
        improvements: rb.improvements || []
    };

    const resultSummary = {
        evaluationStatus: doc.evaluationStatus || "COMPLETE_EVALUATION",
        matchedSkills: doc.matchedSkills || [],
        missingSkills: doc.missingSkills || [],
        matchedOptionalSkills: doc.matchedOptionalSkills || [],
        missingOptionalSkills: doc.missingOptionalSkills || [],
        unverifiableRequirements: doc.unverifiableRequirements || []
    };

    const useGroq = options.useGroq !== false;
    const explicitConsent = options.aiConsent !== undefined ? parseConsentFlag(options.aiConsent) : Boolean(doc.aiConsentGiven);
    const sanitizedFromRecord = prepareSanitizedAiContextFromRecord(doc);

    const outcome = await resolveCoachingWithFallback({
        aiConsent: useGroq && explicitConsent,
        preSanitizedResult: sanitizedFromRecord,
        resolvedRoleTitle: doc.role || "Target Role",
        analysisMode: doc.analysisMode || "role_template",
        result: resultSummary,
        roleMatchScore,
        readiness,
        skillClassification: classification,
        scoreExplanation: doc.scoreExplanation || null,
        sectionDetails: doc.sectionDetails || {},
        experienceDetails: doc.experienceDetails || {},
        jdDetails: doc.jdDetails || null,
        liveMarketMeta: doc.liveMarketMeta || null,
        requestId: options.requestId
    });

    const updated = await resumeRepository.updateCoachingForUser(resumeId, userId, {
        aiFeedback: outcome.aiFeedback,
        aiConsentGiven: explicitConsent,
        aiProvider: outcome.aiProvider,
        aiModel: outcome.aiModel,
        aiGeneratedAt: outcome.aiGeneratedAt,
        aiProcessingStatus: outcome.aiProcessingStatus,
        aiStatusDetail: outcome.aiStatusDetail,
        privacyGuarantee: {
            rawTextPersisted: false,
            pdfPersisted: false,
            externalAiSent: Boolean(doc.privacyGuarantee?.externalAiSent || outcome.externalAiSent),
            directIdentifiersStripped: true
        }
    });

    if (!updated) return null;
    return {
        ...updated,
        ...(outcome.aiError ? { aiError: outcome.aiError } : { aiError: null })
    };
}

module.exports = {
    analyzeUploadedResume,
    refreshCoachingForUser,
    refreshLocalCoachingForUser: refreshCoachingForUser,
    safeUnlink
};
