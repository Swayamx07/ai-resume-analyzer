const JobRole = require("../models/JobRole");

/**
 * Recommends job roles based on detected resume skills and stored JobRoles in MongoDB.
 * @param {string[]} detectedSkills - Array of skills detected in the resume.
 * @param {number} [limit=6] - Maximum number of recommendations to return.
 * @returns {Promise<Array>} List of recommended job objects sorted by match percentage.
 */
async function recommendJobs(detectedSkills = [], limit = 6) {
    try {
        if (!Array.isArray(detectedSkills) || detectedSkills.length === 0) {
            return [];
        }

        const candidateSkills = new Set(
            detectedSkills.map((s) => (typeof s === "string" ? s.toLowerCase().trim() : ""))
        );

        const allRoles = await JobRole.find({});
        if (!allRoles || allRoles.length === 0) {
            return [];
        }

        const scoredRoles = allRoles
            .map((role) => {
                const required = (role.requiredSkills || []).map((s) =>
                    typeof s === "string" ? s.toLowerCase().trim() : ""
                ).filter(Boolean);

                if (required.length === 0) {
                    return null;
                }

                const matched = required.filter((skill) =>
                    candidateSkills.has(skill)
                );

                const missing = required.filter(
                    (skill) => !candidateSkills.has(skill)
                );

                const matchPercentage = Math.round(
                    (matched.length / required.length) * 100
                );

                return {
                    _id: role._id,
                    role: role.title,
                    title: role.title,
                    matchPercentage,
                    matchedSkills: matched,
                    missingSkills: missing,
                    description: role.description || "",
                    level: role.level || "",
                    salaryRange: role.salaryRange || ""
                };
            })
            .filter((role) => role !== null && role.matchPercentage > 0)
            .sort((a, b) => {
                if (b.matchPercentage !== a.matchPercentage) {
                    return b.matchPercentage - a.matchPercentage;
                }
                return b.matchedSkills.length - a.matchedSkills.length;
            })
            .slice(0, limit);

        return scoredRoles;
    } catch (error) {
        console.error("recommendJobs error:", error);
        return [];
    }
}

module.exports = recommendJobs;
