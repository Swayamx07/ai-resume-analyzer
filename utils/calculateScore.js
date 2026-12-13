const {
    resolveCanonicalSkill,
    getCanonicalKey,
    isGenericRequirement,
    evaluateRequirementAudit,
    buildCandidateSkillIndex,
    doesCandidateSatisfyTarget
} = require("./skillResolver");

/**
 * Option S2 Deterministic ATS Scoring Engine:
 * - Keeps all original source skill requirements on the role record.
 * - Excludes generic / unverifiable requirements (e.g. "server-side programming",
 *   "back-end technologies", "database management", "databases") from the scoring denominator.
 * - Computes verified skill match ratio strictly over concrete verifiable requirements:
 *     requiredRatio * 100 + optionalRatio * remainingGap * 0.25
 * - Never presents partial evaluations as unqualified 100% scores (`evaluationStatus: "PARTIAL_EVALUATION"`).
 * - Returns `evaluationStatus: "NEEDS_REVIEW"`, `matchScore: null`, and `scoreDisplay: "Requirements need review"`
 *   when a role has zero verifiable requirements.
 *
 * @param {string[]} resumeSkills - Skills detected in candidate's resume.
 * @param {Object} roleData - Target job role definition.
 * @returns {Object} Score details and evaluation breakdown.
 */
function calculateScore(resumeSkills = [], roleData = {}) {
    const safeRoleData = roleData && typeof roleData === "object" ? roleData : {};
    const rawRequired = Array.isArray(safeRoleData.requiredSkills) ? safeRoleData.requiredSkills : [];
    const rawOptional = Array.isArray(safeRoleData.optionalSkills) ? safeRoleData.optionalSkills : [];

    // Deduplicate and canonicalize all source required skills
    const requiredMap = new Map();
    for (const r of rawRequired) {
        if (typeof r === "string") {
            const trimmed = r.trim();
            const key = getCanonicalKey(trimmed);
            if (key && !requiredMap.has(key)) {
                requiredMap.set(key, trimmed);
            }
        }
    }
    const allRequired = Array.from(requiredMap.values());

    // Partition into concrete verifiable requirements (denominator) vs unverifiable generic requirements
    const audit = evaluateRequirementAudit(allRequired);
    const verifiableRequired = audit.verifiableSkills;
    const unverifiableRequirements = audit.unverifiableRequirements;

    // Deduplicate optional skills excluding any skill already in allRequired
    const optionalMap = new Map();
    for (const o of rawOptional) {
        if (typeof o === "string") {
            const trimmed = o.trim();
            const key = getCanonicalKey(trimmed);
            if (key && !requiredMap.has(key) && !optionalMap.has(key)) {
                optionalMap.set(key, trimmed);
            }
        }
    }
    const optional = Array.from(optionalMap.values());

    // Empty role fixture boundary (preserves 0%)
    if (allRequired.length === 0 && optional.length === 0) {
        return {
            matchScore: 0,
            scoreDisplay: "0%",
            evaluationStatus: "COMPLETE_EVALUATION",
            matchedSkills: [],
            missingSkills: [],
            matchedOptionalSkills: [],
            missingOptionalSkills: [],
            verifiableSkillCount: 0,
            matchedVerifiableCount: 0,
            totalRequirementsCount: 0,
            unverifiableCount: 0,
            unverifiableRequirements: [],
            needsDataReview: false,
            canReliablyEvaluate: true,
            formulaExplanation: "No required or optional skills defined (0%)."
        };
    }

    const candidateIndex = buildCandidateSkillIndex(resumeSkills);
    const isSkillMatch = (targetSkill) => doesCandidateSatisfyTarget(targetSkill, candidateIndex);

    const matchedVerifiable = verifiableRequired.filter(isSkillMatch);
    const missingVerifiable = verifiableRequired.filter((s) => !isSkillMatch(s));
    const matchedOptional = optional.filter(isSkillMatch);
    const missingOptional = optional.filter((s) => !isSkillMatch(s));

    // Zero verifiable requirements on a populated role -> cannot reliably evaluate
    const canReliablyEvaluate =
        allRequired.length === 0 ||
        (verifiableRequired.length > 0 && (audit.extractableSkills.length > 0 || matchedVerifiable.length > 0));

    if (allRequired.length > 0 && !canReliablyEvaluate) {
        return {
            matchScore: null,
            scoreDisplay: "Requirements need review",
            evaluationStatus: "NEEDS_REVIEW",
            matchedSkills: [],
            missingSkills: [],
            matchedOptionalSkills: [],
            missingOptionalSkills: [],
            verifiableSkillCount: 0,
            matchedVerifiableCount: 0,
            totalRequirementsCount: allRequired.length,
            unverifiableCount: unverifiableRequirements.length,
            unverifiableRequirements,
            needsDataReview: true,
            canReliablyEvaluate: false,
            formulaExplanation: `0 of ${allRequired.length} requirement(s) are verifiable concrete technical skills; manual review required.`
        };
    }

    const evaluationStatus = unverifiableRequirements.length > 0
        ? "PARTIAL_EVALUATION"
        : "COMPLETE_EVALUATION";

    // Zero matching skills strictly returns 0%
    if (matchedVerifiable.length === 0 && matchedOptional.length === 0) {
        return {
            matchScore: 0,
            scoreDisplay: "0%",
            evaluationStatus,
            matchedSkills: [],
            missingSkills: missingVerifiable,
            matchedOptionalSkills: [],
            missingOptionalSkills: missingOptional,
            verifiableSkillCount: verifiableRequired.length,
            matchedVerifiableCount: 0,
            totalRequirementsCount: allRequired.length,
            unverifiableCount: unverifiableRequirements.length,
            unverifiableRequirements,
            needsDataReview: audit.needsDataReview,
            canReliablyEvaluate: true,
            formulaExplanation: `0 of ${verifiableRequired.length} verifiable required skill(s) matched = 0%${unverifiableRequirements.length > 0 ? ` (${unverifiableRequirements.length} unverifiable excluded)` : ""}.`
        };
    }

    // Optional-only role definition
    if (verifiableRequired.length === 0) {
        const optionalScore = optional.length > 0
            ? Math.min(100, Math.max(0, Math.round((matchedOptional.length / optional.length) * 100)))
            : 0;
        return {
            matchScore: optionalScore,
            scoreDisplay: `${optionalScore}%`,
            evaluationStatus,
            matchedSkills: matchedOptional,
            missingSkills: [],
            matchedOptionalSkills: matchedOptional,
            missingOptionalSkills: missingOptional,
            verifiableSkillCount: 0,
            matchedVerifiableCount: 0,
            totalRequirementsCount: allRequired.length,
            unverifiableCount: unverifiableRequirements.length,
            unverifiableRequirements,
            needsDataReview: audit.needsDataReview,
            canReliablyEvaluate: true,
            formulaExplanation: `${matchedOptional.length} of ${optional.length} preferred skill(s) matched (${optionalScore}%).`
        };
    }

    // S2 normalized ratio strictly over concrete verifiable requirements
    const requiredRatio = matchedVerifiable.length / verifiableRequired.length;
    let score = requiredRatio * 100;

    if (requiredRatio < 1 && optional.length > 0) {
        const optionalRatio = matchedOptional.length / optional.length;
        const remainingGap = 100 - score;
        score += optionalRatio * (remainingGap * 0.25);
    }

    const matchScore = Math.min(100, Math.max(0, Math.round(score)));
    const scoreDisplay = evaluationStatus === "PARTIAL_EVALUATION"
        ? `${matchScore}% (Verified skills only)`
        : `${matchScore}%`;
    const optionalClause = optional.length > 0
        ? `; ${matchedOptional.length}/${optional.length} preferred skill(s) weighted`
        : "";
    const excludedClause = unverifiableRequirements.length > 0
        ? `; ${unverifiableRequirements.length} unverifiable requirement(s) excluded`
        : "";
    const formulaExplanation = `${matchedVerifiable.length} of ${verifiableRequired.length} verifiable required skill(s) matched (${matchScore}%${optionalClause}${excludedClause}).`;

    return {
        matchScore,
        scoreDisplay,
        evaluationStatus,
        matchedSkills: [...matchedVerifiable, ...matchedOptional],
        missingSkills: missingVerifiable,
        matchedOptionalSkills: matchedOptional,
        missingOptionalSkills: missingOptional,
        verifiableSkillCount: verifiableRequired.length,
        matchedVerifiableCount: matchedVerifiable.length,
        totalRequirementsCount: allRequired.length,
        unverifiableCount: unverifiableRequirements.length,
        unverifiableRequirements,
        needsDataReview: audit.needsDataReview,
        canReliablyEvaluate: true,
        formulaExplanation
    };
}

calculateScore.resolveCanonicalSkill = resolveCanonicalSkill;
calculateScore.getCanonicalKey = getCanonicalKey;
calculateScore.isGenericRequirement = isGenericRequirement;
calculateScore.evaluateRequirementAudit = evaluateRequirementAudit;

module.exports = calculateScore;
