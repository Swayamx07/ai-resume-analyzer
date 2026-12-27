const { classifySkillsWithEvidence } = require("./skillClassification");

function sanitizeLabelList(items = [], limit = 8) {
    if (!Array.isArray(items)) return [];
    const out = [];
    const seen = new Set();
    for (const item of items) {
        const clean = typeof item === "string" ? item.trim() : "";
        if (!clean) continue;
        const low = clean.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        out.push(clean);
        if (out.length >= limit) break;
    }
    return out;
}

/**
 * Generates deterministic, rule-based coaching purely inside the local backend
 * using derived analysis outputs (used when AI consent is declined, sanitization blocks
 * external processing, or Groq API is unavailable/misconfigured).
 *
 * Emits the unified 8-category coaching schema cleanly.
 */
function generateLocalCoaching({
    role = "Target Role",
    analysisMode = "role_template",
    evaluationStatus = "COMPLETE_EVALUATION",
    roleMatchScore = null,
    resumeQualityScore = 0,
    evidenceStrengthScore = 0,
    generalReadinessScore = 0,
    skillClassification = null,
    detectedSkills = [],
    matchedSkills = [],
    missingSkills = [],
    matchedOptionalSkills = [],
    missingOptionalSkills = [],
    unverifiableRequirements = [],
    sectionDetails = {},
    experienceDetails = {},
    improvements = [],
    jdDetails = null,
    liveMarketMeta = null
} = {}) {
    const classification = skillClassification || classifySkillsWithEvidence("", detectedSkills, null);
    const evidenced = sanitizeLabelList(classification.evidenceBackedSkills, 10);
    const listedOnly = sanitizeLabelList(classification.listedOnlySkills, 10);
    const detected = sanitizeLabelList(classification.detectedSkills || detectedSkills, 15);
    const matched = sanitizeLabelList(matchedSkills, 10);
    const missing = sanitizeLabelList(missingSkills, 10);
    const missingOptional = sanitizeLabelList(missingOptionalSkills, 6);
    const targetTitle = typeof role === "string" && role.trim() ? role.trim().slice(0, 120) : "Target Role";
    const projectCount = Number(experienceDetails?.projectCount) || 0;
    const expMonths = Number(experienceDetails?.estimatedMonths) || 0;

    const missingSections = Object.entries(sectionDetails || {})
        .filter(([, present]) => present === false)
        .map(([name]) => name);

    const isUnavailableBenchmark =
        evaluationStatus === "NEEDS_REVIEW" ||
        (analysisMode === "live_market" && liveMarketMeta?.status === "no_live_data");

    // A. Overall Assessment (`summary`)
    const summaryParts = [];
    if (analysisMode === "general_audit") {
        summaryParts.push(
            `Local deterministic audit evaluated your resume structure and project proof without a target vacancy, scoring General Career Readiness at ${generalReadinessScore}/100 (Resume Quality ${resumeQualityScore}/100, Evidence Strength ${evidenceStrengthScore}/100).`
        );
    } else if (isUnavailableBenchmark) {
        summaryParts.push(
            `A numeric role match could not be calculated reliably for "${targetTitle}" because ${
                analysisMode === "live_market"
                    ? "live external market postings were unavailable"
                    : "this catalog role lacks enough concrete technical requirements"
            }. Your independent Resume Quality is ${resumeQualityScore}/100 and Evidence Strength is ${evidenceStrengthScore}/100.`
        );
    } else {
        const partialSuffix = evaluationStatus === "PARTIAL_EVALUATION"
            ? ` (${(unverifiableRequirements || []).length} broad non-technical requirement(s) excluded from skill ratio)`
            : "";
        summaryParts.push(
            `Deterministic evaluation for "${targetTitle}" matched ${matched.length} concrete skill(s) for a Role Match Score of ${roleMatchScore}%${partialSuffix}, with Resume Quality at ${resumeQualityScore}/100 and Evidence Strength at ${evidenceStrengthScore}/100.`
        );
    }

    if (detected.length > 0) {
        summaryParts.push(
            `Of ${detected.length} detected skill(s), ${evidenced.length} were substantiated in experience or project descriptions while ${listedOnly.length} appeared only in standalone skill lists.`
        );
    } else {
        summaryParts.push(
            "Few recognizable technical skills were extracted; check PDF text selectability and include explicit tool names inside project and work bullets."
        );
    }

    // B. Technical Strengths (`strengths`)
    const strengths = [];
    if (evidenced.length > 0) {
        strengths.push(`Evidence-backed technical depth demonstrated in project or work descriptions: ${evidenced.slice(0, 6).join(", ")}.`);
    }
    if (analysisMode !== "general_audit" && matched.length > 0) {
        strengths.push(`Aligned with concrete target requirements for ${targetTitle}: ${matched.slice(0, 6).join(", ")}.`);
    }
    if (Array.isArray(matchedOptionalSkills) && matchedOptionalSkills.length > 0) {
        strengths.push(`Preferred qualification overlap: ${matchedOptionalSkills.slice(0, 4).join(", ")}.`);
    }
    if (missingSections.length === 0 && Object.keys(sectionDetails || {}).length >= 4) {
        strengths.push("Complete core resume sections present (contact details, skills, education, experience, and projects).");
    }
    if (experienceDetails?.internshipDetected || projectCount >= 2) {
        strengths.push("Applied build experience evidenced through structured internships or multi-project delivery.");
    }
    if (strengths.length === 0 && detected.length > 0) {
        strengths.push(`Recognizable baseline skills listed: ${detected.slice(0, 5).join(", ")}.`);
    }
    if (strengths.length === 0) {
        strengths.push("Text-selectable PDF parsed cleanly with zero persisted raw text or PII.");
    }

    // C. Weaknesses (`weaknesses`)
    const weaknesses = [];
    if (listedOnly.length > 0) {
        weaknesses.push(
            `${listedOnly.length} listed skill(s) lack supporting project or experience context (${listedOnly.slice(0, 5).join(", ")}).`
        );
    }
    if (analysisMode !== "general_audit" && missing.length > 0 && !isUnavailableBenchmark) {
        weaknesses.push(`Missing concrete target requirements for ${targetTitle}: ${missing.slice(0, 5).join(", ")}.`);
    }
    if (missingSections.length > 0) {
        weaknesses.push(`Missing structural section(s): ${missingSections.join(", ")}.`);
    }
    if (expMonths === 0 && !experienceDetails?.internshipDetected) {
        weaknesses.push("No clear dated work or internship timeline was detected under Experience.");
    }
    for (const tip of Array.isArray(improvements) ? improvements : []) {
        if (typeof tip === "string" && tip.trim() && weaknesses.length < 5) {
            if (!weaknesses.some((w) => w === tip.trim())) {
                weaknesses.push(tip.trim());
            }
        }
    }
    if (weaknesses.length === 0) {
        weaknesses.push("Consider quantifying reliability, latency, or user scale across remaining bullets to sharpen recruiter scan impact.");
    }

    // D. Project Improvements (`projectImprovements`)
    const projectImprovements = [];
    if (projectCount === 0 || missingSections.includes("projects")) {
        projectImprovements.push("Add a dedicated Projects section detailing 2–3 builds you completed, including exact architecture and verified outcomes.");
    } else {
        projectImprovements.push(
            `Across your ${projectCount} detected project(s), specify your exact engineering ownership, system constraints, and measurable outcomes (latency, accuracy, throughput).`
        );
    }
    if (listedOnly.length > 0) {
        projectImprovements.push(
            `Where you genuinely used ${listedOnly.slice(0, 3).join(", ")} in existing builds, explicitly reference how those tools functioned in the project bullets.`
        );
    }
    if (evidenced.length > 0) {
        projectImprovements.push(
            `Highlight design trade-offs, test coverage, and failure handling in your ${evidenced.slice(0, 2).join(" / ")} implementations.`
        );
    }

    // E. Experience Improvements (`experienceImprovements`)
    const experienceImprovements = [];
    if (missingSections.includes("experience")) {
        experienceImprovements.push(
            "Include an Experience or Internships section (or clearly dated academic/open-source engineering engagements) using strict Month Year – Month Year timelines."
        );
    } else if (expMonths === 0) {
        experienceImprovements.push(
            "Format work and internship entries with consistent Month Year – Month Year ranges (e.g., May 2024 – Aug 2024 or Jan 2024 – Present) so ATS parsers compute duration accurately."
        );
    } else {
        experienceImprovements.push(
            "Lead every experience bullet with a concrete engineering verb and tie technical contributions to measurable team or system outcomes."
        );
    }
    if (jdDetails?.vacancyFit?.experience?.status === "gap") {
        experienceImprovements.push(jdDetails.vacancyFit.experience.summary);
    }

    // F. ATS Improvements (`atsImprovements`)
    const atsImprovements = [];
    if (analysisMode !== "general_audit" && missing.length > 0 && !isUnavailableBenchmark) {
        atsImprovements.push(
            `Target qualification gaps (${missing.slice(0, 5).join(", ")}): build hands-on competence with these first before adding them to your resume.`
        );
    }
    if (missingOptional.length > 0) {
        atsImprovements.push(
            `Preferred qualifications to develop where relevant: ${missingOptional.slice(0, 4).join(", ")}.`
        );
    }
    if (matched.length > 0) {
        atsImprovements.push(
            `Ensure exact canonical terms you already demonstrated (${matched.slice(0, 4).join(", ")}) appear clearly in both your skills summary and project bullets.`
        );
    }
    if (atsImprovements.length === 0) {
        atsImprovements.push(
            "Keep clean single-column formatting, explicit standard section headings (Skills, Experience, Projects, Education), and text-selectable PDF output."
        );
    }

    // G. Actionable Recommendations (`suggestions`)
    const suggestions = [];
    for (const tip of Array.isArray(improvements) ? improvements : []) {
        if (typeof tip === "string" && tip.trim() && suggestions.length < 4) {
            suggestions.push(tip.trim());
        }
    }
    if (listedOnly.length > 0 && suggestions.length < 6) {
        suggestions.push(
            `Substantiate keyword-only skills (${listedOnly.slice(0, 4).join(", ")}) inside project or internship bullets without inventing unperformed work.`
        );
    }
    if (analysisMode !== "general_audit" && missing.length > 0 && !isUnavailableBenchmark && suggestions.length < 6) {
        suggestions.push(
            `Bridge high-priority skill gaps (${missing.slice(0, 4).join(", ")}) via practical projects before targeting senior roles.`
        );
    }
    if (jdDetails?.vacancyFit?.education?.status === "gap" && suggestions.length < 6) {
        suggestions.push(jdDetails.vacancyFit.education.summary);
    }
    if (suggestions.length === 0) {
        suggestions.push(
            "Quantify engineering impact with before/after benchmarks and align bullet terminology to target posting requirements."
        );
    }

    // H. Career Advice (`careerAdvice`)
    let careerAdvice;
    if (isUnavailableBenchmark) {
        careerAdvice =
            `Because "${targetTitle}" lacks reliable catalog skill benchmarks, run Custom Job Description mode against an actual target vacancy posting or evaluate Live Market Role for realistic gap planning.`;
    } else if (evidenceStrengthScore < 50) {
        careerAdvice =
            `Prioritize converting keyword-only skills into documented project implementations with test results and benchmarks—this lifts Evidence Strength and technical credibility faster than adding new keywords.`;
    } else if (missing.length > 0 && analysisMode !== "general_audit") {
        careerAdvice =
            `With Evidence Strength at ${evidenceStrengthScore}/100, focus next on learning ${missing.slice(0, 2).join(" and ")} in a practical build so you close genuine requirements for ${targetTitle}.`;
    } else {
        careerAdvice =
            `Your evidence foundation aligns cleanly; tailor each resume version to the specific job posting requirements and track deterministic readiness over time.`;
    }

    return {
        summary: summaryParts.join(" "),
        strengths: strengths.slice(0, 5),
        weaknesses: weaknesses.slice(0, 5),
        projectImprovements: projectImprovements.slice(0, 4),
        experienceImprovements: experienceImprovements.slice(0, 4),
        atsImprovements: atsImprovements.slice(0, 4),
        missingSkills: missing,
        suggestions: suggestions.slice(0, 6),
        careerAdvice,
        generatedBy: "deterministic_local",
        validationFlags: []
    };
}

module.exports = {
    generateLocalCoaching
};
