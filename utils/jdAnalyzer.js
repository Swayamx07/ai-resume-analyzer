const extractSkillsFromText = require("./skillExtractor");
const {
    getCanonicalKey,
    resolveCanonicalSkill,
    GENERIC_UNVERIFIABLE_REQUIREMENTS
} = require("./skillResolver");

const REQUIRED_INLINE_RE = /^(?:required|requirements|must\s+have|qualifications|minimum\s+qualifications|core\s+skills|technical\s+skills|what\s+you\s+bring|skills)(?:\s+(?:skills|qualifications))?(?:\s*[:\-–—]\s*(.*)|$)/i;
const PREFERRED_INLINE_RE = /^(?:preferred|nice\s+to\s+have|bonus|desired|good\s+to\s+have|plus|optional)(?:\s+(?:skills|qualifications))?(?:\s*[:\-–—]\s*(.*)|$)/i;
const EXPERIENCE_LINE_RE = /\b\d+\s*(?:\+|-\s*\d+)?\s*(?:years?|yrs?)\b|\b(?:experience|senior|mid-level|junior|entry[- ]level)\b/i;
const EDUCATION_LINE_RE = /\b(?:bachelor(?:'s)?|master(?:'s)?|ph\.?d|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?|degree|computer science|software engineering|information technology)\b/i;

function extractGenericPhrases(text) {
    if (!text || typeof text !== "string") return [];
    const lower = text.toLowerCase();
    const found = [];
    for (const phrase of GENERIC_UNVERIFIABLE_REQUIREMENTS) {
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
        if (re.test(lower)) {
            found.push(phrase);
        }
    }
    return found;
}

/**
 * Deterministically extracts required skills, preferred skills, experience lines,
 * education lines, important keywords, and generic unverifiable phrases directly
 * from a user-supplied job description without fabricating absent requirements.
 *
 * @param {string} jobDescriptionText
 * @returns {Object} Structured JD analysis payload.
 */
function analyzeJobDescription(jobDescriptionText) {
    if (!jobDescriptionText || typeof jobDescriptionText !== "string" || !jobDescriptionText.trim()) {
        throw new Error("Job description text is required");
    }

    const lines = jobDescriptionText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const requiredLines = [];
    const preferredLines = [];
    const experienceRequirements = [];
    const educationRequirements = [];

    let section = "required";
    for (const line of lines) {
        const cleanHeader = line.replace(/^[#*\-\s]+/, "").trim();
        const prefMatch = cleanHeader.match(PREFERRED_INLINE_RE);
        if (prefMatch && line.length <= 200) {
            section = "preferred";
            const inlineBody = (prefMatch[1] || "").trim();
            if (inlineBody) {
                preferredLines.push(inlineBody);
                if (EXPERIENCE_LINE_RE.test(inlineBody) && experienceRequirements.length < 6) {
                    experienceRequirements.push(inlineBody.slice(0, 180));
                }
                if (EDUCATION_LINE_RE.test(inlineBody) && educationRequirements.length < 6) {
                    educationRequirements.push(inlineBody.slice(0, 180));
                }
            }
            continue;
        }
        const reqMatch = cleanHeader.match(REQUIRED_INLINE_RE);
        if (reqMatch && line.length <= 200) {
            section = "required";
            const inlineBody = (reqMatch[1] || "").trim();
            if (inlineBody) {
                requiredLines.push(inlineBody);
                if (EXPERIENCE_LINE_RE.test(inlineBody) && experienceRequirements.length < 6) {
                    experienceRequirements.push(inlineBody.slice(0, 180));
                }
                if (EDUCATION_LINE_RE.test(inlineBody) && educationRequirements.length < 6) {
                    educationRequirements.push(inlineBody.slice(0, 180));
                }
            }
            continue;
        }

        if (section === "preferred") {
            preferredLines.push(line);
        } else {
            requiredLines.push(line);
        }

        if (EXPERIENCE_LINE_RE.test(line) && experienceRequirements.length < 6) {
            experienceRequirements.push(line.slice(0, 180));
        }
        if (EDUCATION_LINE_RE.test(line) && educationRequirements.length < 6) {
            educationRequirements.push(line.slice(0, 180));
        }
    }

    const requiredText = requiredLines.join("\n");
    const preferredText = preferredLines.join("\n");

    const requiredSkillsRaw = extractSkillsFromText(requiredText);
    const preferredSkillsRaw = extractSkillsFromText(preferredText);

    const requiredKeyMap = new Map();
    for (const skill of requiredSkillsRaw) {
        const key = getCanonicalKey(skill);
        if (key && !requiredKeyMap.has(key)) {
            requiredKeyMap.set(key, resolveCanonicalSkill(skill) || skill);
        }
    }

    const preferredKeyMap = new Map();
    for (const skill of preferredSkillsRaw) {
        const key = getCanonicalKey(skill);
        if (key && !requiredKeyMap.has(key) && !preferredKeyMap.has(key)) {
            preferredKeyMap.set(key, resolveCanonicalSkill(skill) || skill);
        }
    }

    const requiredSkills = Array.from(requiredKeyMap.values());
    const preferredSkills = Array.from(preferredKeyMap.values());
    const unverifiableRequirements = extractGenericPhrases(requiredText);

    const keywordSet = new Set([...requiredSkills, ...preferredSkills]);
    const importantKeywords = Array.from(keywordSet).slice(0, 20);

    return {
        requiredSkills,
        preferredSkills,
        experienceRequirements,
        educationRequirements,
        importantKeywords,
        unverifiableRequirements,
        jdExtractionVersion: "jd-v1"
    };
}

module.exports = {
    analyzeJobDescription
};
