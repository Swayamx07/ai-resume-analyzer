const { getCanonicalKey } = require("./skillResolver");
const { classifySkillsWithEvidence } = require("./skillClassification");

const SKILL_DOMAINS = {
    languages: new Set(["javascript", "typescript", "python", "java", "c", "c++", "c#", "go", "rust", "kotlin", "swift", "php", "ruby", "scala", "r", "dart", "sql"]),
    frontend: new Set(["react", "next.js", "angular", "vue.js", "html", "css", "tailwind css", "bootstrap", "redux", "vite", "webpack", "material ui", "jquery", "sass", "scss"]),
    backend: new Set(["node.js", "express.js", "nestjs", "fastapi", "django", "flask", "spring", "spring boot", "laravel", ".net", "asp.net", "rest api", "graphql", "microservices", "grpc", "kafka", "rabbitmq"]),
    databases: new Set(["sql", "mysql", "postgresql", "mongodb", "redis", "sqlite", "oracle db", "cassandra", "dynamodb", "firebase", "elasticsearch", "prisma", "drizzle orm"]),
    cloudDevops: new Set(["aws", "azure", "google cloud", "docker", "kubernetes", "ci/cd", "jenkins", "terraform", "ansible", "linux", "nginx", "git", "github", "gitlab", "prometheus", "grafana"]),
    testingQuality: new Set(["jest", "mocha", "chai", "cypress", "selenium", "postman", "junit", "playwright", "vitest", "maven", "gradle"]),
    aiData: new Set(["machine learning", "deep learning", "tensorflow", "pytorch", "keras", "pandas", "numpy", "scikit-learn", "nlp", "computer vision", "data science", "llm", "langchain", "hadoop", "spark", "etl", "power bi", "tableau"])
};

function classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis = null) {
    const res = classifySkillsWithEvidence(resumeText, detectedSkills, sectionAnalysis);
    return {
        provenSkills: res.evidenceBackedSkills,
        listedOnlySkills: res.listedOnlySkills,
        provenCount: res.evidenceBackedCount,
        classification: res
    };
}

function countSkillEvidenceInContext(resumeText, detectedSkills, sectionAnalysis = null) {
    return classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis).provenCount;
}

/**
 * Computes transparent, fair, multi-dimension deterministic ATS assessment:
 * 1. resumeQualityScore (0-100): structure, contact links, readability, quantified metrics, timelines.
 * 2. evidenceStrengthScore (0-100): context-backed skills ratio, project count, experience/internship backing.
 * 3. generalReadinessScore (0-100): balanced holistic readiness (fresher-fair when projects/internships exist).
 *
 * Notice: Role Match Score is calculated independently via Option S2 (`calculateScore`),
 * never conflating resume quality with employer suitability.
 */
function calculateResumeReadiness({
    resumeText = "",
    detectedSkills = [],
    sectionAnalysis = {},
    recommendedJobs = []
} = {}) {
    const sections = sectionAnalysis.sections || {};
    const signals = sectionAnalysis.signals || {};
    const wordCount = Number(signals.wordCount) || 0;
    const metricsCount = Number(signals.metricsCount) || 0;
    const actionVerbCount = Number(signals.actionVerbCount) || 0;
    const dateRangeCount = Number(signals.dateRangeCount) || 0;
    const experienceMonths = Number(signals.estimatedExperienceMonths) || 0;
    const experienceYears = Number(signals.estimatedExperienceYears) || 0;
    const projectCount = Number(signals.projectCount) || 0;
    const internshipDetected = Boolean(signals.internshipDetected);

    const evidence = classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis);
    const skillClassification = evidence.classification;
    const canonicalKeys = Array.from(
        new Set(skillClassification.detectedSkills.map((s) => getCanonicalKey(s)).filter(Boolean))
    );
    const activeDomains = new Set();
    for (const key of canonicalKeys) {
        for (const [domain, set] of Object.entries(SKILL_DOMAINS)) {
            if (set.has(key)) activeDomains.add(domain);
        }
    }

    // Dimension B: Resume Quality Score (0-100)
    const contactQuality =
        (signals.hasEmail ? 5 : 0) +
        (signals.hasPhone ? 5 : 0) +
        (signals.hasProfileUrl ? 5 : 0); // 15 max

    const isFresherStrongProjects = !sections.experience && projectCount >= 2;
    const experienceOrProjectCredit = sections.experience
        ? (sections.projects ? 14 : 9)
        : (isFresherStrongProjects ? 10 : sections.projects ? 7 : 0); // fair for project-rich freshers (14 max)

    const coreSectionsQuality =
        (sections.skills ? 7 : 0) +
        (sections.education ? 7 : 0) +
        experienceOrProjectCredit; // 28 max

    const wordVolumeQuality = wordCount >= 120
        ? 7
        : wordCount >= 40
            ? Math.round(((wordCount - 40) / 80) * 7)
            : 0; // 7 max

    const impactQuality =
        Math.min(18, metricsCount * 5) +
        Math.min(17, actionVerbCount * 4); // 35 max

    const timelineHygiene =
        (dateRangeCount > 0 && (sections.experience || sections.projects) ? 10 : sections.experience ? 4 : 0) +
        (wordCount >= 40 && metricsCount + actionVerbCount >= 2 ? 5 : 0); // 15 max

    const resumeQualityScore = Math.min(
        100,
        Math.max(0, Math.round(contactQuality + coreSectionsQuality + wordVolumeQuality + impactQuality + timelineHygiene))
    );

    // Dimension C: Evidence Strength Score (0-100)
    const evidencedCount = evidence.provenCount;
    const detectedCount = canonicalKeys.length;
    const contextRatio = detectedCount > 0 ? evidencedCount / detectedCount : 0;
    const evidencedBreadth = Math.min(1, evidencedCount / 6);
    const skillContextPoints = Math.min(50, Math.round((contextRatio * 0.65 + evidencedBreadth * 0.35) * 50));

    const projectDepthPoints = Math.min(
        30,
        Math.min(16, projectCount * 8) + Math.min(14, actionVerbCount * 3 + Math.min(2, metricsCount) * 2)
    );

    // Fair experience/internship/project-only evaluation (never crushes strong freshers to 0, yet separates seniority cleanly)
    let deliveryPoints = 0;
    if (experienceMonths >= 24) {
        deliveryPoints = 20;
    } else if (experienceMonths >= 6) {
        deliveryPoints = 16;
    } else if (internshipDetected || experienceMonths >= 1) {
        deliveryPoints = 13;
    } else if (projectCount >= 2 && evidencedCount >= 3) {
        deliveryPoints = 11;
    } else if (sections.projects) {
        deliveryPoints = 6;
    }

    const evidenceStrengthScore = Math.min(
        100,
        Math.max(0, Math.round(skillContextPoints + projectDepthPoints + deliveryPoints))
    );

    // Dimension D: General Career Readiness Score (0-100)
    const breadthAndDomains = Math.min(
        20,
        Math.round((Math.min(detectedCount, 12) / 12) * 12) + Math.min(8, activeDomains.size * 2)
    );

    const bestRole = Array.isArray(recommendedJobs) && recommendedJobs.length > 0 ? recommendedJobs[0] : null;
    let bestRoleContribution = 0;
    let weightedTopRoleFit = 0;
    if (bestRole && typeof bestRole.matchPercentage === "number") {
        const denom = Math.max(1, Number(bestRole.verifiableSkillCount) || 0);
        const confidenceFactor = Math.min(1, denom / 6);
        weightedTopRoleFit = Math.round(bestRole.matchPercentage * (0.5 + 0.5 * confidenceFactor));
        bestRoleContribution = Math.min(10, Math.round((weightedTopRoleFit / 100) * 10));
    } else if (evidencedCount >= 3) {
        bestRoleContribution = Math.min(10, evidencedCount * 2);
    }

    const generalReadinessScore = Math.min(
        100,
        Math.max(
            0,
            Math.round(
                resumeQualityScore * 0.35 +
                evidenceStrengthScore * 0.35 +
                breadthAndDomains +
                bestRoleContribution
            )
        )
    );

    // Backward-compatible 4-pillar breakdown mapped to crisp integers totaling generalReadinessScore
    const pStructure = Math.min(25, Math.round((contactQuality + coreSectionsQuality + wordVolumeQuality) * 0.5));
    const pImpact = Math.min(25, Math.round((impactQuality + timelineHygiene) * 0.5));
    const pDepth = Math.min(30, Math.round((evidenceStrengthScore / 100) * 30));
    const pFit = Math.min(20, Math.max(0, generalReadinessScore - (pStructure + pImpact + pDepth)));

    const improvements = [];
    if (!sections.experience && !isFresherStrongProjects) {
        improvements.push("Add an Experience or Internship section (or 2+ detailed technical Projects) with clear timelines.");
    } else if (sections.experience && dateRangeCount === 0) {
        improvements.push("Include explicit Month-Year date ranges (e.g., May 2024 – Aug 2024 or Jan 2024 – Present) on roles/internships.");
    }
    if (metricsCount < 2) {
        improvements.push("Add measurable impact metrics (%, latency reduction, user scale, counts) in bullet points.");
    }
    if (actionVerbCount < 3) {
        improvements.push("Start project and experience bullets with strong action verbs (Built, Designed, Optimized).");
    }
    if (!sections.projects) {
        improvements.push("Include a Projects section demonstrating practical application of your technical skills.");
    }
    if (!signals.hasProfileUrl) {
        improvements.push("Add GitHub or LinkedIn links in the contact header.");
    }
    if (detectedCount >= 3 && evidencedCount < Math.ceil(detectedCount * 0.4)) {
        improvements.push(
            `Demonstrate more listed skills in project or experience context (${skillClassification.listedOnlySkills.slice(0, 4).join(", ")} currently appear only in skill lists).`
        );
    }
    if (wordCount > 0 && wordCount < 60) {
        improvements.push("Resume text appears unusually brief; ensure a text-selectable PDF with detailed project/role bullets.");
    }

    const formulaExplanation =
        `General Career Readiness: ${generalReadinessScore}/100 ` +
        `(Resume Quality ${resumeQualityScore}/100 x0.35 + Evidence Strength ${evidenceStrengthScore}/100 x0.35 + ` +
        `Stack Breadth ${breadthAndDomains}/20 + Market Fit ${bestRoleContribution}/10).`;

    return {
        overallScore: generalReadinessScore,
        generalReadinessScore,
        resumeQualityScore,
        evidenceStrengthScore,
        breakdown: {
            structureAndContact: pStructure,
            quantifiableImpact: pImpact,
            technicalDepthAndEvidence: pDepth,
            marketFit: pFit
        },
        maxPoints: {
            structureAndContact: 25,
            quantifiableImpact: 25,
            technicalDepthAndEvidence: 30,
            marketFit: 20
        },
        skillClassification,
        signals: {
            metricsCount,
            actionVerbCount,
            dateRangeCount,
            estimatedExperienceMonths: experienceMonths,
            estimatedExperienceYears: experienceYears,
            internshipDetected,
            projectCount,
            detectedDegrees: Array.isArray(signals.detectedDegrees) ? signals.detectedDegrees : [],
            educationEntriesCount: Number(signals.educationEntriesCount) || 0,
            wordCount,
            uniqueCanonicalSkills: detectedCount,
            activeDomainCount: activeDomains.size,
            skillsWithContextCount: evidencedCount,
            provenSkills: skillClassification.evidenceBackedSkills,
            listedOnlySkills: skillClassification.listedOnlySkills,
            weightedTopRoleFit
        },
        improvements,
        formulaExplanation
    };
}

/**
 * Computes optional disclosed composite score combining target role alignment,
 * evidence strength, and resume quality while documenting limitations explicitly.
 */
function computeCompositeAtsScore({
    roleMatchScore,
    verifiedSkillScore,
    evaluationStatus,
    matchedOptionalCount = 0,
    optionalTotalCount = 0,
    resumeQualityScore = 0,
    evidenceStrengthScore = 0,
    generalReadinessScore = 0,
    readinessScore
} = {}) {
    const targetMatch = typeof roleMatchScore === "number" ? roleMatchScore : verifiedSkillScore;
    const quality = resumeQualityScore || readinessScore || generalReadinessScore || 0;
    const evidence = evidenceStrengthScore || readinessScore || 0;
    const general = generalReadinessScore || readinessScore || quality;

    if (typeof targetMatch !== "number" || Number.isNaN(targetMatch)) {
        return {
            compositeScore: general,
            formula: `Target role benchmark unavailable; independent General Career Readiness is ${general}/100.`
        };
    }

    const hasOptional = optionalTotalCount > 0;
    const preferredScore = hasOptional
        ? Math.round((matchedOptionalCount / optionalTotalCount) * 100)
        : null;

    // Weight breakdown:
    // - With preferred/optional skills: 55% Role Match + 10% Preferred + 20% Evidence Strength + 15% Resume Quality
    // - Without preferred/optional skills: 60% Role Match + 20% Evidence Strength + 20% Resume Quality
    const rawComposite = hasOptional
        ? targetMatch * 0.55 + preferredScore * 0.10 + evidence * 0.20 + quality * 0.15
        : targetMatch * 0.60 + evidence * 0.20 + quality * 0.20;

    const compositeScore = Math.min(100, Math.max(0, Math.round(rawComposite)));
    const partialNote = evaluationStatus === "PARTIAL_EVALUATION" ? " (partial requirement set)" : "";
    const prefNote = hasOptional ? ` + ${preferredScore}% preferred (x0.10)` : "";
    const formula = hasOptional
        ? `Combined Score: ${compositeScore}/100 = ${targetMatch}% role match (x0.55)${prefNote} + ${evidence}% evidence strength (x0.20) + ${quality}% resume quality (x0.15)${partialNote}. Independent assessment only, not an employer ATS guarantee.`
        : `Combined Score: ${compositeScore}/100 = ${targetMatch}% role match (x0.60) + ${evidence}% evidence strength (x0.20) + ${quality}% resume quality (x0.20)${partialNote}. Independent assessment only, not an employer ATS guarantee.`;

    return {
        compositeScore,
        formula
    };
}

function buildScoreExplanation({
    analysisMode = "role_template",
    roleTitle = "Target Role",
    roleMatchResult = {},
    readiness = {},
    composite = {},
    jdDetails = null,
    liveMarketMeta = null
} = {}) {
    const positiveFactors = [];
    const negativeFactors = [];
    const unevaluatedFactors = [];

    const matchedSkills = Array.isArray(roleMatchResult.matchedSkills) ? roleMatchResult.matchedSkills : [];
    const missingSkills = Array.isArray(roleMatchResult.missingSkills) ? roleMatchResult.missingSkills : [];
    const matchedPreferred = Array.isArray(roleMatchResult.matchedOptionalSkills) ? roleMatchResult.matchedOptionalSkills : [];
    const missingPreferred = Array.isArray(roleMatchResult.missingOptionalSkills) ? roleMatchResult.missingOptionalSkills : [];
    const unverifiable = Array.isArray(roleMatchResult.unverifiableRequirements) ? roleMatchResult.unverifiableRequirements : [];
    const classification = readiness.skillClassification || {};
    const signals = readiness.signals || {};

    if (analysisMode !== "general_audit" && typeof roleMatchResult.matchScore === "number") {
        if (matchedSkills.length > 0) {
            positiveFactors.push(`Matched ${matchedSkills.length} concrete skill requirement(s) for ${roleTitle}: ${matchedSkills.slice(0, 6).join(", ")}.`);
        }
        if (missingSkills.length > 0) {
            negativeFactors.push(`Missing ${missingSkills.length} concrete requirement(s) reduced Role Match Score: ${missingSkills.slice(0, 6).join(", ")}.`);
        }
        if (matchedPreferred.length > 0) {
            positiveFactors.push(`Matched ${matchedPreferred.length} preferred skill(s): ${matchedPreferred.slice(0, 4).join(", ")}.`);
        }
        if (missingPreferred.length > 0) {
            negativeFactors.push(`Missing preferred qualification(s): ${missingPreferred.slice(0, 4).join(", ")}.`);
        }
    }

    if ((classification.evidenceBackedCount || 0) > 0) {
        positiveFactors.push(`${classification.evidenceBackedCount} skill(s) substantiated inside projects or work experience.`);
    }
    if ((classification.listedOnlyCount || 0) > 0) {
        negativeFactors.push(`${classification.listedOnlyCount} skill(s) appeared only in standalone skill lists without project/experience proof.`);
    }
    if ((signals.metricsCount || 0) >= 2) {
        positiveFactors.push(`Quantified impact supported with ${signals.metricsCount} measurable metric signal(s).`);
    } else {
        negativeFactors.push("Limited measurable impact numbers (%, latency, throughput, scale) reduced Resume Quality.");
    }

    if (signals.estimatedExperienceYears > 0) {
        positiveFactors.push(`Detected ${signals.estimatedExperienceYears} yr(s) (${signals.estimatedExperienceMonths} months) of non-overlapping dated experience/internship timelines.`);
    } else if (signals.internshipDetected || (signals.projectCount || 0) >= 2) {
        positiveFactors.push("Practical hands-on projects recognized fairly without penalizing early-career background harshly.");
    }

    if (jdDetails?.vacancyFit?.experience?.status === "gap") {
        negativeFactors.push(jdDetails.vacancyFit.experience.summary);
    } else if (jdDetails?.vacancyFit?.experience?.status === "met") {
        positiveFactors.push(jdDetails.vacancyFit.experience.summary);
    }
    if (jdDetails?.vacancyFit?.education?.status === "gap") {
        negativeFactors.push(jdDetails.vacancyFit.education.summary);
    } else if (jdDetails?.vacancyFit?.education?.status === "met") {
        positiveFactors.push(jdDetails.vacancyFit.education.summary);
    }

    if (unverifiable.length > 0) {
        unevaluatedFactors.push(
            `${unverifiable.length} broad or soft requirement(s) excluded from numeric role ratio: ${unverifiable.slice(0, 6).join(", ")}.`
        );
    }
    if (roleMatchResult.evaluationStatus === "NEEDS_REVIEW") {
        unevaluatedFactors.push(`Role profile "${roleTitle}" has insufficient concrete skill requirements; numeric role suitability was not fabricated.`);
    }
    if (analysisMode === "live_market" && liveMarketMeta?.status === "no_live_data") {
        unevaluatedFactors.push("External job feeds returned no live postings for this query; no market percentage was generated.");
    }
    if ((signals.dateRangeCount || 0) === 0) {
        unevaluatedFactors.push("No parseable work date ranges detected; experience duration could not be reliably estimated.");
    }
    unevaluatedFactors.push("No independent skill certification or live coding assessment was connected; skills reflect resume claims and structure.");

    return {
        evaluatedFactors: [
            analysisMode === "general_audit" ? "No target role selected (Role Match N/A)" : `Role Match (${roleTitle})`,
            "Resume Quality (structure, contact header, metrics, clarity)",
            "Evidence Strength (project/experience context vs keyword lists)",
            "General Career Readiness (holistic balance & technical breadth)"
        ],
        positiveFactors,
        negativeFactors,
        matchedSkills,
        missingSkills,
        matchedPreferredSkills: matchedPreferred,
        missingPreferredSkills: missingPreferred,
        unevaluatedFactors,
        formula: composite?.formula || readiness.formulaExplanation || "",
        disclaimer:
            "Independent deterministic resume assessment calculated locally. It is not an official score or pass guarantee from an employer's proprietary ATS software."
    };
}

module.exports = {
    calculateResumeReadiness,
    computeCompositeAtsScore,
    buildScoreExplanation,
    countSkillEvidenceInContext,
    classifySkillEvidence,
    SKILL_DOMAINS
};
