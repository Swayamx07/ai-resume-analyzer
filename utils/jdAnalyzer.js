const extractSkillsFromText = require("./skillExtractor");
const {
    getCanonicalKey,
    resolveCanonicalSkill,
    GENERIC_UNVERIFIABLE_REQUIREMENTS
} = require("./skillResolver");

const REQUIRED_INLINE_RE = /^(?:required|requirements|must\s+have|qualifications|minimum\s+qualifications|core\s+skills|technical\s+skills|what\s+you\s+bring|skills|responsibilities|what\s+you(?:'ll|\s+will)\s+do|your\s+role|key\s+duties)(?:\s+(?:skills|qualifications))?(?:\s*[:\-–—]\s*(.*)|$)/i;
const PREFERRED_INLINE_RE = /^(?:preferred|nice\s+to\s+have|bonus|desired|good\s+to\s+have|plus|optional)(?:\s+(?:skills|qualifications))?(?:\s*[:\-–—]\s*(.*)|$)/i;
const BOILERPLATE_SECTION_RE = /^(?:about\s+(?:the\s+|our\s+)?(?:company|us|team|mission|product)|our\s+(?:company|mission|story)|company\s+(?:overview|background)|who\s+we\s+are|what\s+we\s+offer|benefits(?:\s+and\s+perks)?|perks|compensation|equal\s+opportunity(?:\s+employer)?|diversity(?:\s+&\s+inclusion)?|how\s+to\s+apply)(?:\s*[:\-–—]\s*(.*)|$)/i;

const EXPERIENCE_LINE_RE = /\b\d+\s*(?:\+|-\s*\d+)?\s*(?:years?|yrs?)\b|\b(?:experience|senior|mid-level|junior|entry[- ]level)\b/i;
const YEARS_EXTRACT_RE = /\b(\d{1,2})\s*(?:\+|-\s*\d{1,2})?\s*(?:years?|yrs?)\b/gi;
const EDUCATION_LINE_RE = /\b(?:bachelor(?:'s)?|master(?:'s)?|ph\.?d|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?|degree|computer science|software engineering|information technology)\b/i;

const DOMAIN_PRACTICE_KEYWORDS = [
    ["Agile", /\bagile\b/i],
    ["Scrum", /\bscrum\b/i],
    ["System Design", /\bsystem\s+design\b/i],
    ["Distributed Systems", /\bdistributed\s+systems?\b/i],
    ["Unit Testing", /\bunit\s+test(?:ing|s)?\b/i],
    ["Integration Testing", /\bintegration\s+test(?:ing|s)?\b/i],
    ["Code Review", /\bcode\s+reviews?\b/i],
    ["Performance Optimization", /\b(?:performance\s+optimization|low[- ]latency|high\s+throughput)\b/i],
    ["Scalability", /\bscalab(?:le|ility)\b/i],
    ["TDD", /\btdd\b|\btest[- ]driven\s+development\b/i]
];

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

function extractMinRequiredYears(lines) {
    const candidates = [];
    for (const line of lines) {
        if (!/\b(?:experience|work|building|developing|engineering|software|backend|frontend|data|designing|leading)\b/i.test(line)) {
            continue;
        }
        YEARS_EXTRACT_RE.lastIndex = 0;
        let match;
        while ((match = YEARS_EXTRACT_RE.exec(line)) !== null) {
            const yrs = Number.parseInt(match[1], 10);
            if (Number.isInteger(yrs) && yrs >= 1 && yrs <= 25) {
                candidates.push(yrs);
            }
        }
    }
    return candidates.length > 0 ? Math.min(...candidates) : null;
}

function extractRequiredEducationLevel(lines) {
    const joined = lines.join("\n");
    if (/\b(?:ph\.?d|doctorate)\b/i.test(joined)) return "Ph.D";
    if (/\b(?:m\.?tech|master(?:'s)?|m\.?s\.?\b|m\.?e\.?\b)\b/i.test(joined)) return "Master's / M.Tech";
    if (/\b(?:b\.?tech|bachelor(?:'s)?|b\.?s\.?\b|b\.?e\.?\b|undergraduate\s+degree)\b/i.test(joined)) return "Bachelor's / B.Tech";
    return null;
}

function getDegreeRank(label) {
    if (!label) return 0;
    const lower = String(label).toLowerCase();
    if (lower.includes("ph.d") || lower.includes("doctorate")) return 3;
    if (lower.includes("master") || lower.includes("m.tech")) return 2;
    if (lower.includes("bachelor") || lower.includes("b.tech")) return 1;
    return 0;
}

/**
 * Evaluates candidate experience duration & education credentials against parsed JD expectations.
 */
function evaluateVacancyFit({ jdDetails = {}, sectionAnalysis = {} } = {}) {
    const signals = sectionAnalysis?.signals || {};
    const candidateYears = Number(signals.estimatedExperienceYears) || 0;
    const candidateDegrees = Array.isArray(signals.detectedDegrees) ? signals.detectedDegrees : [];

    const reqYears = typeof jdDetails.minExperienceYears === "number" ? jdDetails.minExperienceYears : null;
    let experience;
    if (reqYears === null) {
        experience = {
            status: "not_specified",
            requiredYears: null,
            candidateYears,
            summary: "Vacancy does not specify an explicit minimum years requirement."
        };
    } else if (candidateYears >= reqYears) {
        experience = {
            status: "met",
            requiredYears: reqYears,
            candidateYears,
            summary: `Detected ~${candidateYears} yr(s) experience meets the ${reqYears}+ yr expectation.`
        };
    } else {
        experience = {
            status: "gap",
            requiredYears: reqYears,
            candidateYears,
            summary: `Vacancy asks for ${reqYears}+ yrs experience; resume Experience section reflects ~${candidateYears} yr(s).`
        };
    }

    const reqEdu = jdDetails.requiredEducationLevel || null;
    const reqRank = getDegreeRank(reqEdu);
    const maxCandidateRank = candidateDegrees.reduce((max, d) => Math.max(max, getDegreeRank(d)), 0);

    let education;
    if (!reqEdu || reqRank === 0) {
        education = {
            status: "not_specified",
            requiredEducation: null,
            candidateDegrees,
            summary: "Vacancy does not specify a strict degree level."
        };
    } else if (maxCandidateRank >= reqRank) {
        education = {
            status: "met",
            requiredEducation: reqEdu,
            candidateDegrees,
            summary: `Resume includes ${candidateDegrees.join(", ")} matching ${reqEdu}.`
        };
    } else {
        education = {
            status: "gap",
            requiredEducation: reqEdu,
            candidateDegrees,
            summary: `Vacancy lists ${reqEdu}; not clearly detected in resume Education details.`
        };
    }

    return { experience, education };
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

        const boilerMatch = cleanHeader.match(BOILERPLATE_SECTION_RE);
        if (boilerMatch && line.length <= 200) {
            section = "boilerplate";
            continue;
        }

        if (section === "boilerplate") {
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

    const practiceKeywords = [];
    const nonBoilerText = `${requiredText}\n${preferredText}`;
    for (const [label, re] of DOMAIN_PRACTICE_KEYWORDS) {
        if (re.test(nonBoilerText)) {
            practiceKeywords.push(label);
        }
    }

    const keywordSet = new Set([...requiredSkills, ...preferredSkills, ...practiceKeywords]);
    const importantKeywords = Array.from(keywordSet).slice(0, 24);

    const minExperienceYears = extractMinRequiredYears(requiredLines);
    const requiredEducationLevel = extractRequiredEducationLevel(requiredLines);

    return {
        requiredSkills,
        preferredSkills,
        experienceRequirements,
        educationRequirements,
        importantKeywords,
        unverifiableRequirements,
        minExperienceYears,
        requiredEducationLevel,
        jdExtractionVersion: "jd-v2"
    };
}

module.exports = {
    analyzeJobDescription,
    evaluateVacancyFit
};
