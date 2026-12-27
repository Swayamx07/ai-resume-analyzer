const extractSkillsFromText = require("./skillExtractor");
const { getCanonicalKey, resolveCanonicalSkill } = require("./skillResolver");

const IMPLEMENTATION_CONTEXT_RE =
    /\b(built|designed|engineered|implemented|developed|architected|optimized|deployed|integrated|created|migrated|automated|tested|configured|scaled|using|with|via|stack|backend|frontend|database|service|pipeline|api|app|system|microservice|project|internship|worked)\b/i;

// Escape regex special characters cleanly
function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildStrictSkillContextRegex(skillLabel) {
    const lower = String(skillLabel || "").trim().toLowerCase();
    if (!lower) return null;

    if (lower === "c") {
        // Require C to stand as an isolated language token outside Objective-C, C++, C#, C-DAC, USB-C, R&D
        return /(?:^|[\s,/(|])c(?=$|[\s,/)|.]|\s+(?:language|programming|compiler))(?!\+\+|#|-dac)/i;
    }
    if (lower === "r") {
        // Require explicit R programming / multi-tech list context, never English words or R&D
        return /(?:^|[\s,/(|])r(?=$|[\s,/)|])(?!\s*&|\s*-)/i;
    }
    if (lower === "go") {
        return /\b(?:golang|go\s+(?:language|programming|backend|services?|microservices?))\b|(?:^|[,/(|]\s*)go(?=\s*[,/|)]|$)/i;
    }

    const escaped = escapeRegex(lower);
    return new RegExp(`(?:^|[\\s,/(\\-|])${escaped}(?=$|[\\s,.)/\\-|])`, "i");
}

function getContextNarrativeLines(resumeText, sectionAnalysis) {
    const buckets = sectionAnalysis?.sectionBuckets;
    const sectionLines = [
        ...(Array.isArray(buckets?.experienceLines) ? buckets.experienceLines : []),
        ...(Array.isArray(buckets?.projectsLines) ? buckets.projectsLines : [])
    ];

    const hasExplicitBuckets = sectionLines.length > 0;
    const sourceText = hasExplicitBuckets ? sectionLines.join("\n") : String(resumeText || "");

    return sourceText
        .split(/\r?\n|;|\.(?=\s|$)/)
        .map((line) => line.trim())
        .filter((line) => {
            if (line.length < 18) return false;
            if (/^(?:technical\s+|core\s+|key\s+|programming\s+)?skills?\s*:/i.test(line)) return false;
            if (/^(?:education|coursework|academic)\s*:/i.test(line)) return false;
            return true;
        });
}

function isSkillEvidencedInLine(skill, key, line, lineExtractedKeys) {
    if (lineExtractedKeys.has(key)) {
        return true;
    }

    const lower = String(skill || "").trim().toLowerCase();
    // Single-letter languages require strict contextual extraction or explicit list mention alongside implementation verb
    if (lower === "c" || lower === "r" || lower === "go") {
        if (/objective-c|usb-c|c-dac|r&d|vitamin\s+c|series\s+c|option\s+c/i.test(line)) {
            return false;
        }
        const shortRe = buildStrictSkillContextRegex(lower);
        const listWithTechRe = /\b(using|with|in|built|developed|implemented|languages?|stack)\b/i;
        if (lower === "c" || lower === "r") {
            // Must appear after "using/with/in <tech>" or paired with another language, never standalone prose letter
            const explicitSingleLang = lower === "c"
                ? /(?:\b(?:using|with|in)\s+c\b(?!\+\+|#)|(?:\bc\b\s*,\s*(?:c\+\+|python|java|rust|go|sql))|(?:(?:c\+\+|python|java|rust|go|sql)\s*,\s*\bc\b(?!\+\+|#)))/i
                : /(?:\b(?:using|with|in)\s+r\b(?:\s+(?:programming|language|studio))?|(?:\br\b\s*,\s*(?:python|sql|sas|matlab))|(?:(?:python|sql|sas|matlab)\s*,\s*\br\b))/i;
            return explicitSingleLang.test(line);
        }
        return Boolean(shortRe && listWithTechRe.test(line) && shortRe.test(line));
    }

    const skillRe = buildStrictSkillContextRegex(skill);
    if (skillRe && skillRe.test(line)) {
        return true;
    }

    if (key && key !== lower) {
        const keyRe = buildStrictSkillContextRegex(key);
        if (keyRe && keyRe.test(line)) {
            return true;
        }
    }

    return false;
}

/**
 * Classifies resume skills into three strictly separated categories:
 * 1. detectedSkills: skills extracted via keyword/contextual matching anywhere in the resume.
 * 2. evidenceBackedSkills: detected skills substantiated inside Experience/Projects/implementation lines.
 * 3. independentlyVerifiedSkills: empty unless validated by an external credential/assessment system.
 *
 * Notice: raw personal resume text lines are never returned or stored.
 */
function classifySkillsWithEvidence(resumeText, detectedSkills = [], sectionAnalysis = null) {
    const cleanDetected = [];
    const seenDetected = new Set();

    for (const raw of Array.isArray(detectedSkills) ? detectedSkills : []) {
        if (typeof raw !== "string" || !raw.trim()) continue;
        const canonical = resolveCanonicalSkill(raw) || raw.trim();
        const key = getCanonicalKey(canonical);
        if (!key || seenDetected.has(key)) continue;
        seenDetected.add(key);
        cleanDetected.push(canonical);
    }

    if (!resumeText || cleanDetected.length === 0) {
        return {
            detectedSkills: cleanDetected,
            evidenceBackedSkills: [],
            listedOnlySkills: cleanDetected,
            independentlyVerifiedSkills: [],
            detectedCount: cleanDetected.length,
            evidenceBackedCount: 0,
            listedOnlyCount: cleanDetected.length,
            independentlyVerifiedCount: 0,
            verificationStatus: "NO_INDEPENDENT_VERIFICATION",
            verificationNotice:
                "Skills listed here are detected from your resume text and checked for project/experience context. Independently verified skills require an external assessment or validated certification check."
        };
    }

    const narrativeLines = getContextNarrativeLines(resumeText, sectionAnalysis);
    const evidencedKeys = new Set();

    for (const line of narrativeLines) {
        if (!IMPLEMENTATION_CONTEXT_RE.test(line)) continue;

        const extractedInLine = extractSkillsFromText(line);
        const lineKeys = new Set(extractedInLine.map((s) => getCanonicalKey(s)).filter(Boolean));

        for (const skill of cleanDetected) {
            const key = getCanonicalKey(skill);
            if (!key || evidencedKeys.has(key)) continue;
            if (isSkillEvidencedInLine(skill, key, line, lineKeys)) {
                evidencedKeys.add(key);
            }
        }
    }

    const evidenceBackedSkills = [];
    const listedOnlySkills = [];

    for (const skill of cleanDetected) {
        const key = getCanonicalKey(skill);
        if (evidencedKeys.has(key)) {
            evidenceBackedSkills.push(skill);
        } else {
            listedOnlySkills.push(skill);
        }
    }

    return {
        detectedSkills: cleanDetected,
        evidenceBackedSkills,
        listedOnlySkills,
        independentlyVerifiedSkills: [],
        detectedCount: cleanDetected.length,
        evidenceBackedCount: evidenceBackedSkills.length,
        listedOnlyCount: listedOnlySkills.length,
        independentlyVerifiedCount: 0,
        verificationStatus: "NO_INDEPENDENT_VERIFICATION",
        verificationNotice:
            "Detected and evidence-backed skills are inferred deterministically from resume structure; independent third-party verification is not currently enabled."
    };
}

module.exports = {
    classifySkillsWithEvidence,
    buildStrictSkillContextRegex
};
