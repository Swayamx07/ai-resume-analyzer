const { getCanonicalKey } = require("./skillResolver");

const SKILL_DOMAINS = {
    languages: new Set(["javascript", "typescript", "python", "java", "c", "c++", "c#", "go", "rust", "kotlin", "swift", "php", "ruby", "scala", "r", "dart", "sql"]),
    frontend: new Set(["react", "next.js", "angular", "vue.js", "html", "css", "tailwind css", "bootstrap", "redux", "vite", "webpack", "material ui", "jquery", "sass", "scss"]),
    backend: new Set(["node.js", "express.js", "nestjs", "fastapi", "django", "flask", "spring", "spring boot", "laravel", ".net", "asp.net", "rest api", "graphql", "microservices", "grpc", "kafka", "rabbitmq"]),
    databases: new Set(["sql", "mysql", "postgresql", "mongodb", "redis", "sqlite", "oracle db", "cassandra", "dynamodb", "firebase", "elasticsearch", "prisma", "drizzle orm"]),
    cloudDevops: new Set(["aws", "azure", "google cloud", "docker", "kubernetes", "ci/cd", "jenkins", "terraform", "ansible", "linux", "nginx", "git", "github", "gitlab", "prometheus", "grafana"]),
    testingQuality: new Set(["jest", "mocha", "chai", "cypress", "selenium", "postman", "junit", "playwright", "vitest", "maven", "gradle"]),
    aiData: new Set(["machine learning", "deep learning", "tensorflow", "pytorch", "keras", "pandas", "numpy", "scikit-learn", "nlp", "computer vision", "data science", "llm", "langchain", "hadoop", "spark", "etl", "power bi", "tableau"])
};

function getContextSearchLines(resumeText, sectionAnalysis) {
    const buckets = sectionAnalysis?.sectionBuckets;
    const sectionLines = [
        ...(Array.isArray(buckets?.experienceLines) ? buckets.experienceLines : []),
        ...(Array.isArray(buckets?.projectsLines) ? buckets.projectsLines : [])
    ];

    // If explicit Experience/Projects buckets exist, inspect action sentences strictly within them;
    // otherwise inspect non-Skills/non-Education narrative lines cleanly.
    const sourceText = sectionLines.length > 0 ? sectionLines.join("\n") : String(resumeText || "");
    return sourceText
        .split(/\r?\n|;|\.(?=\s|$)/)
        .map((l) => l.trim())
        .filter((l) =>
            l.length >= 20 &&
            !/^(?:technical\s+|core\s+|key\s+)?skills?\s*:/i.test(l) &&
            !/^(?:education|coursework)\s*:/i.test(l)
        );
}

function classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis = null) {
    if (!resumeText || !Array.isArray(detectedSkills) || detectedSkills.length === 0) {
        return { provenSkills: [], listedOnlySkills: [], provenCount: 0 };
    }

    const lines = getContextSearchLines(resumeText, sectionAnalysis);
    const actionOrProjectRe = /\b(built|designed|engineered|implemented|developed|optimized|deployed|integrated|created|using|with|via|api|backend|frontend|database|service|pipeline|app|system)\b/i;
    const evidencedKeys = new Set();

    for (const line of lines) {
        if (!actionOrProjectRe.test(line)) continue;
        const lowerLine = line.toLowerCase();
        for (const skill of detectedSkills) {
            const key = getCanonicalKey(skill);
            if (!key || evidencedKeys.has(key)) continue;
            if (lowerLine.includes(skill.toLowerCase()) || lowerLine.includes(key)) {
                evidencedKeys.add(key);
            }
        }
    }

    const provenSkills = [];
    const listedOnlySkills = [];
    const seen = new Set();
    for (const skill of detectedSkills) {
        const key = getCanonicalKey(skill);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        if (evidencedKeys.has(key)) {
            provenSkills.push(skill);
        } else {
            listedOnlySkills.push(skill);
        }
    }

    return {
        provenSkills,
        listedOnlySkills,
        provenCount: provenSkills.length
    };
}

function countSkillEvidenceInContext(resumeText, detectedSkills, sectionAnalysis = null) {
    return classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis).provenCount;
}

/**
 * Deterministic General Resume Readiness Scorer (0-100) that works even when no JD
 * or valid catalogue role requirements are available. Never uses an LLM for scoring.
 *
 * Weights (100 pts total):
 * - Structure & Contact (25 pts)
 * - Quantifiable Impact & Experience Signals (25 pts)
 * - Technical Stack Breadth & Context Evidence (30 pts)
 * - Best Market Role Fit (20 pts)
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

    // 1. Structure & Contact (25 pts)
    const sectionPoints = Object.values(sections).filter(Boolean).length * 4; // up to 20 pts
    const contactDetailPoints =
        (signals.hasEmail ? 2 : 0) +
        (signals.hasProfileUrl ? 2 : 0) +
        (signals.hasPhone ? 1 : 0); // up to 5 pts
    const sparsePenalty = wordCount > 0 && wordCount < 25 ? 6 : 0;
    const structureAndContact = Math.max(0, Math.min(25, sectionPoints + contactDetailPoints - sparsePenalty));

    // 2. Quantifiable Impact & Experience Evidence (25 pts)
    const metricsCount = Number(signals.metricsCount) || 0;
    const actionVerbCount = Number(signals.actionVerbCount) || 0;
    const dateRangeCount = Number(signals.dateRangeCount) || 0;

    const metricPoints = Math.min(10, metricsCount * 3); // 4 unique metrics -> 10 pts
    const verbPoints = Math.min(9, actionVerbCount * 2); // 5 unique action verbs -> 9 pts
    const timelinePoints = sections.experience && dateRangeCount > 0 ? Math.min(6, dateRangeCount * 3) : (sections.experience ? 2 : 0);
    const quantifiableImpact = Math.min(25, metricPoints + verbPoints + timelinePoints);

    // 3. Technical Stack Breadth & Context Evidence (30 pts)
    const canonicalKeys = Array.from(
        new Set((detectedSkills || []).map((s) => getCanonicalKey(s)).filter(Boolean))
    );
    const activeDomains = new Set();
    for (const key of canonicalKeys) {
        for (const [domain, set] of Object.entries(SKILL_DOMAINS)) {
            if (set.has(key)) activeDomains.add(domain);
        }
    }
    const evidence = classifySkillEvidence(resumeText, detectedSkills, sectionAnalysis);
    const skillsWithContext = evidence.provenCount;
    const breadthPoints = Math.min(12, Math.round((Math.min(canonicalKeys.length, 12) / 12) * 12));
    const domainPoints = Math.min(8, activeDomains.size * 2); // 4+ distinct tech domains -> 8 pts
    const contextPoints = canonicalKeys.length > 0
        ? Math.min(10, Math.round((Math.min(skillsWithContext, 6) / 6) * 10))
        : 0;
    const technicalDepthAndEvidence = Math.min(30, breadthPoints + domainPoints + contextPoints);

    // 4. Best Market Role Fit (20 pts, weighted by verifiable denominator size to stop 2/2 bias)
    const bestRole = Array.isArray(recommendedJobs) && recommendedJobs.length > 0 ? recommendedJobs[0] : null;
    let marketFit = 0;
    let weightedRoleFitPercent = 0;
    if (bestRole && typeof bestRole.matchPercentage === "number") {
        const denom = Math.max(1, Number(bestRole.verifiableSkillCount) || 0);
        const confidenceFactor = Math.min(1, denom / 6);
        weightedRoleFitPercent = Math.round(bestRole.matchPercentage * (0.5 + 0.5 * confidenceFactor));
        marketFit = Math.min(20, Math.round((weightedRoleFitPercent / 100) * 20));
    } else if (canonicalKeys.length >= 6) {
        // Fallback when no JobRole catalog was loaded (e.g. unit call without roles DB)
        marketFit = Math.min(14, canonicalKeys.length);
    }

    const overallScore = Math.min(
        100,
        Math.max(0, Math.round(structureAndContact + quantifiableImpact + technicalDepthAndEvidence + marketFit))
    );

    const improvements = [];
    if (!sections.experience) {
        improvements.push("Add an Experience or Internship section with timelines and engineering outcomes.");
    } else if (dateRangeCount === 0) {
        improvements.push("Include explicit date ranges (e.g., 2024 - 2025) on work/internship entries.");
    }
    if (metricsCount < 2) {
        improvements.push("Add measurable impact metrics (%, latency reduction, user scale, counts) in bullet points.");
    }
    if (actionVerbCount < 3) {
        improvements.push("Start project and experience bullets with strong action verbs (Built, Designed, Optimized).");
    }
    if (!sections.projects) {
        improvements.push("Include a Projects section demonstrating practical application of your stack.");
    }
    if (!signals.hasProfileUrl) {
        improvements.push("Add GitHub or LinkedIn links in the contact header.");
    }
    if (canonicalKeys.length >= 4 && skillsWithContext < 3) {
        improvements.push("Reference your listed technical skills inside project/experience descriptions, not only a skill list.");
    }
    if (wordCount > 0 && wordCount < 60) {
        improvements.push("Resume text appears unusually brief; ensure it is text-selectable PDF with detailed project/role bullets.");
    }

    const formulaExplanation =
        `General ATS Readiness: ${overallScore}/100 ` +
        `(Structure ${structureAndContact}/25 + Impact & Experience ${quantifiableImpact}/25 + ` +
        `Tech Depth & Proof ${technicalDepthAndEvidence}/30 + Role Fit ${marketFit}/20).`;

    return {
        overallScore,
        breakdown: {
            structureAndContact,
            quantifiableImpact,
            technicalDepthAndEvidence,
            marketFit
        },
        maxPoints: {
            structureAndContact: 25,
            quantifiableImpact: 25,
            technicalDepthAndEvidence: 30,
            marketFit: 20
        },
        signals: {
            metricsCount,
            actionVerbCount,
            dateRangeCount,
            estimatedExperienceYears: Number(signals.estimatedExperienceYears) || 0,
            detectedDegrees: Array.isArray(signals.detectedDegrees) ? signals.detectedDegrees : [],
            wordCount,
            uniqueCanonicalSkills: canonicalKeys.length,
            activeDomainCount: activeDomains.size,
            skillsWithContextCount: skillsWithContext,
            provenSkills: evidence.provenSkills,
            listedOnlySkills: evidence.listedOnlySkills,
            weightedTopRoleFit: weightedRoleFitPercent
        },
        improvements,
        formulaExplanation
    };
}

/**
 * Computes a realistic composite score combining verified skill match (Option S2)
 * with resume structure/impact readiness and optional/preferred skill coverage,
 * preventing empty-experience or incomplete resumes from inflating to 100%.
 */
function computeCompositeAtsScore({
    verifiedSkillScore,
    evaluationStatus,
    matchedOptionalCount = 0,
    optionalTotalCount = 0,
    readinessScore = 0
}) {
    if (typeof verifiedSkillScore !== "number" || Number.isNaN(verifiedSkillScore)) {
        return {
            compositeScore: readinessScore,
            formula: `Target role requirements need review; General ATS Readiness is ${readinessScore}/100.`
        };
    }

    const hasOptional = optionalTotalCount > 0;
    const preferredScore = hasOptional
        ? Math.round((matchedOptionalCount / optionalTotalCount) * 100)
        : null;

    // Weight breakdown:
    // - With preferred/optional skills: 65% Verified Required + 10% Preferred + 25% Resume Readiness
    // - Without preferred/optional skills: 75% Verified Required + 25% Resume Readiness
    const rawComposite = hasOptional
        ? verifiedSkillScore * 0.65 + preferredScore * 0.10 + readinessScore * 0.25
        : verifiedSkillScore * 0.75 + readinessScore * 0.25;

    const compositeScore = Math.min(100, Math.max(0, Math.round(rawComposite)));
    const partialNote = evaluationStatus === "PARTIAL_EVALUATION" ? " (partial requirement set)" : "";
    const prefNote = hasOptional ? ` + ${preferredScore}% preferred (x0.10)` : "";
    const formula = hasOptional
        ? `Composite Readiness: ${compositeScore}/100 = ${verifiedSkillScore}% verified skills (x0.65)${prefNote} + ${readinessScore}% resume quality (x0.25)${partialNote}.`
        : `Composite Readiness: ${compositeScore}/100 = ${verifiedSkillScore}% verified skills (x0.75) + ${readinessScore}% resume quality (x0.25)${partialNote}.`;

    return {
        compositeScore,
        formula
    };
}

module.exports = {
    calculateResumeReadiness,
    computeCompositeAtsScore,
    countSkillEvidenceInContext,
    classifySkillEvidence,
    SKILL_DOMAINS
};
