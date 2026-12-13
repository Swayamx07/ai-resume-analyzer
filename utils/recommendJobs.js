const JobRole = require("../models/JobRole");
const calculateScore = require("./calculateScore");

/**
 * Recommends consolidated job roles using the shared Option S2 deterministic
 * scoring engine (`calculateScore`) and canonical `skillResolver`.
 * - Resolves verified skill aliases identically to ATS scoring.
 * - Uses concrete verifiable requirements as the scoring denominator.
 * - Excludes generic / `NEEDS_REVIEW` roles (`canReliablyEvaluate: false` or `matchScore === null`).
 * - Preserves `PARTIAL_EVALUATION` vs `COMPLETE_EVALUATION` metadata and role provenance.
 *
 * @param {string[]} detectedSkills - Array of skills detected in the candidate's resume.
 * @param {number} [limit=6] - Maximum number of recommendations to return.
 * @param {Object} [options] - Optional overrides (`roles` list for deterministic testing, or `filters`).
 * @returns {Promise<Array>} Ranked list of recommended job objects.
 */
async function recommendJobs(detectedSkills = [], limit = 6, options = {}) {
    try {
        if (!Array.isArray(detectedSkills) || detectedSkills.length === 0) {
            return [];
        }

        const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 50) : 6;
        const filters = options && typeof options.filters === "object" ? options.filters : {};

        let allRoles = Array.isArray(options?.roles) ? options.roles : null;
        if (!allRoles) {
            allRoles = await JobRole.find({})
                .select(
                    "roleKey title displayTitle sourceRows requiredSkills optionalSkills description level salaryRange verifiableSkillCount unverifiableRequirements needsDataReview canReliablyEvaluate"
                )
                .lean();
        }

        if (!allRoles || allRoles.length === 0) {
            return [];
        }

        const roleQuery = typeof filters.role === "string" ? filters.role.trim().toLowerCase() : "";
        const requiredFilterSkill = typeof filters.skill === "string" ? filters.skill.trim().toLowerCase() : "";
        const minScore = typeof filters.minScore === "number" && Number.isFinite(filters.minScore)
            ? Math.max(0, filters.minScore)
            : 1;

        const scoredRoles = allRoles
            .map((role) => {
                const title = role.displayTitle || role.title || "";
                if (roleQuery && !title.toLowerCase().includes(roleQuery)) {
                    return null;
                }

                const s2 = calculateScore(detectedSkills, role);

                // Exclude un-evaluatable NEEDS_REVIEW roles and zero/below-threshold matches
                if (
                    s2.evaluationStatus === "NEEDS_REVIEW" ||
                    s2.canReliablyEvaluate === false ||
                    s2.matchScore === null ||
                    s2.matchScore < minScore
                ) {
                    return null;
                }

                if (
                    requiredFilterSkill &&
                    !s2.matchedSkills.some((s) => s.toLowerCase().includes(requiredFilterSkill)) &&
                    !(role.requiredSkills || []).some((s) => String(s).toLowerCase().includes(requiredFilterSkill))
                ) {
                    return null;
                }

                return {
                    _id: role._id,
                    roleId: role._id,
                    role: title,
                    title,
                    roleKey: role.roleKey || "",
                    roleSourceRows: Array.isArray(role.sourceRows) ? role.sourceRows : [],
                    matchPercentage: s2.matchScore,
                    scoreDisplay: s2.scoreDisplay,
                    evaluationStatus: s2.evaluationStatus,
                    verifiableSkillCount: s2.verifiableSkillCount,
                    matchedVerifiableCount: s2.matchedVerifiableCount,
                    unverifiableCount: s2.unverifiableCount,
                    needsDataReview: s2.needsDataReview,
                    matchedSkills: s2.matchedSkills,
                    missingSkills: s2.missingSkills,
                    description: role.description || "",
                    level: role.level || "",
                    salaryRange: role.salaryRange || ""
                };
            })
            .filter(Boolean)
            .sort((a, b) => {
                if (b.matchPercentage !== a.matchPercentage) {
                    return b.matchPercentage - a.matchPercentage;
                }
                if (b.matchedVerifiableCount !== a.matchedVerifiableCount) {
                    return b.matchedVerifiableCount - a.matchedVerifiableCount;
                }
                if (a.evaluationStatus !== b.evaluationStatus) {
                    return a.evaluationStatus === "COMPLETE_EVALUATION" ? -1 : 1;
                }
                return a.title.localeCompare(b.title);
            })
            .slice(0, safeLimit);

        return scoredRoles;
    } catch (error) {
        console.error("recommendJobs error:", error.message);
        return [];
    }
}

module.exports = recommendJobs;
