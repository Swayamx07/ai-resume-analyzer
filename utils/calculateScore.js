/**
 * Calculates normalized, monotonic ATS match score between candidate skills and job role requirements.
 * Ensures:
 * 1. Zero matching skills strictly yields 0%.
 * 2. Complete required skill coverage strictly yields 100%.
 * 3. Monotonicity: Better skill matches never produce a lower score.
 * 4. Eliminates arbitrary score offsets and non-monotonic step discontinuities.
 *
 * @param {string[]} resumeSkills - Skills detected in candidate's resume.
 * @param {Object} roleData - Target job role definition with requiredSkills and optionalSkills.
 * @returns {Object} Score details: matchScore (0-100), matchedSkills, missingSkills.
 */
function calculateScore(resumeSkills = [], roleData = {}) {
    const rawRequired = Array.isArray(roleData.requiredSkills) ? roleData.requiredSkills : [];
    const rawOptional = Array.isArray(roleData.optionalSkills) ? roleData.optionalSkills : [];

    // Deduplicate and normalize required skills, preserving first appearance casing
    const requiredMap = new Map();
    for (const r of rawRequired) {
        if (typeof r === "string") {
            const trimmed = r.trim();
            const key = trimmed.toLowerCase();
            if (key.length > 0 && !requiredMap.has(key)) {
                requiredMap.set(key, trimmed);
            }
        }
    }
    const required = Array.from(requiredMap.values());

    // Deduplicate and normalize optional skills (excluding any skill already required)
    const optionalMap = new Map();
    for (const o of rawOptional) {
        if (typeof o === "string") {
            const trimmed = o.trim();
            const key = trimmed.toLowerCase();
            if (key.length > 0 && !requiredMap.has(key) && !optionalMap.has(key)) {
                optionalMap.set(key, trimmed);
            }
        }
    }
    const optional = Array.from(optionalMap.values());

    // Deduplicate and normalize candidate resume skills
    const resumeSet = new Set();
    const resumeLower = [];
    for (const s of (resumeSkills || [])) {
        if (typeof s === "string") {
            const lower = s.toLowerCase().trim();
            if (lower.length > 0 && !resumeSet.has(lower)) {
                resumeSet.add(lower);
                resumeLower.push(lower);
            }
        }
    }

    const isSkillMatch = (targetSkill) => {
        const target = (targetSkill || "").toLowerCase().trim();
        if (!target) return false;
        const normalizedTarget = target.replace(/[\s.-]/g, "");

        return resumeLower.some((resSkill) => {
            if (resSkill === target) return true;
            const normalizedResume = resSkill.replace(/[\s.-]/g, "");
            return normalizedResume === normalizedTarget;
        });
    };

    const matchedRequired = required.filter(isSkillMatch);
    const matchedOptional = optional.filter(isSkillMatch);
    const missingSkills = required.filter((s) => !isSkillMatch(s));

    // Zero matched skills strictly returns 0%
    if (matchedRequired.length === 0 && matchedOptional.length === 0) {
        return {
            matchScore: 0,
            matchedSkills: [],
            missingSkills
        };
    }

    // If role defines only optional skills
    if (required.length === 0) {
        const optionalScore = optional.length > 0
            ? Math.round((matchedOptional.length / optional.length) * 100)
            : 0;
        return {
            matchScore: Math.min(100, Math.max(0, optionalScore)),
            matchedSkills: matchedOptional,
            missingSkills: []
        };
    }

    // Normalized ratio of required skills matched (0.0 to 1.0)
    const requiredRatio = matchedRequired.length / required.length;

    // Base score directly derived from required skills (0 to 100)
    let score = requiredRatio * 100;

    // If required skills are not 100%, optional skills contribute up to a portion of the remaining gap
    if (requiredRatio < 1 && optional.length > 0) {
        const optionalRatio = matchedOptional.length / optional.length;
        const remainingGap = 100 - score;
        score += optionalRatio * (remainingGap * 0.25);
    }

    // Clamp and round to integer [0, 100]
    const matchScore = Math.min(100, Math.max(0, Math.round(score)));

    return {
        matchScore,
        matchedSkills: [...matchedRequired, ...matchedOptional],
        missingSkills
    };
}

module.exports = calculateScore;
