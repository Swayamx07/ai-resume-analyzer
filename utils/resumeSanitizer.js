const skillsMap = require("../data/skillsMap");
const { splitResumeBySection } = require("./resumeSectionAnalyzer");

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin\.com|github\.com|gitlab\.com|bitbucket\.org|twitter\.com|x\.com|leetcode\.com|hackerrank\.com|behance\.net|dribbble\.com|medium\.com|kaggle\.com)\/\S*/gi;
const SOCIAL_HANDLE_RE = /(?:^|[\s(,])@[a-z0-9_.-]{2,}/gi;
const PHONE_RE = /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3,4}\)?[\s.-]){1,2}\d{3,5}(?!\s*(?:ms|s|%|x|kb|mb|gb|requests?|req\/s|rps|users?|items?|lines?|pages?)\b)/gi;
const CONTINUOUS_PHONE_RE = /(?<!\d)\+?\d{10,13}(?!\d)/g;

const MONTH_NAME_RE = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const DATE_SPAN_RE = new RegExp(
    `(?:${MONTH_NAME_RE}\\.?\\s*,?\\s*(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])\\/(?:19|20)\\d{2}|(?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(?:${MONTH_NAME_RE}\\.?\\s*,?\\s*(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])\\/(?:19|20)\\d{2}|(?:19|20)\\d{2}|Present|Current|Ongoing|Now|Till\\s*Date)`,
    "gi"
);
const SINGLE_DATE_RE = new RegExp(
    `\\b(?:(?:0?[1-9]|[12]\\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/](?:19|20)\\d{2}|(?:19|20)\\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\\d|3[01])|${MONTH_NAME_RE}\\.?\\s+(?:19|20)\\d{2}|(?:19|20)\\d{2})\\b`,
    "gi"
);

const ADDRESS_LINE_RE = /\b(?:address|location|residence|street|st\.|road|rd\.|avenue|ave\.|lane|ln\.|boulevard|blvd\.|sector|phase|plot|flat|apt\.?|suite|colony|nagar|pincode|pin\s*code|zip\s*code)\b/i;
const PERSONAL_DEMOGRAPHIC_LINE_RE = /\b(?:date\s*of\s*birth|d\.?o\.?b\.?|gender|marital\s*status|nationality|passport|pan\s*number|aadhaar|ssn|father'?s\s*name|mother'?s\s*name|languages?\s*known|hobbies)\b/i;
const ORG_SUFFIX_RE = /\b[A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,4}\s+(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Ltd\.?|Limited|LLC|LLP|Inc\.?|Corp\.?|Corporation|Technologies|Solutions|Systems|Consulting|Consultancy|Services|Labs|Studio|Infotech|Softech|Holdings|Enterprises)\b/g;
const UNIVERSITY_RE = /\b[A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,5}\s+(?:University|Institute\s+of\s+Technology|College\s+of\s+Engineering|Polytechnic|Academy|School)\b/g;
const ROLE_ORG_COMMA_RE = /\b((?:software|backend|frontend|full[\s-]?stack|web|data|ml|ai|devops|cloud|systems|platform|qa|test|mobile|java|python|node|react)?\s*(?:intern(?:ship)?|engineer|developer|analyst|architect|consultant|manager|lead|scientist|administrator|specialist|trainee))\s*,\s*([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,3})/gi;
const AT_COMPANY_RE = /\b(?:at|@|with)\s+([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,2})/g;

const NON_PII_CAPITALIZED_TERMS = new Set([
    ...Object.keys(skillsMap).map((k) => k.toLowerCase()),
    ...Object.values(skillsMap).map((v) => String(v).toLowerCase()),
    "software", "backend", "frontend", "full", "stack", "developer", "engineer", "intern",
    "internship", "analyst", "architect", "manager", "lead", "scientist", "resume", "cv",
    "summary", "objective", "profile", "skills", "technical", "experience", "work", "projects",
    "project", "education", "b.tech", "m.tech", "computer", "science", "engineering", "bachelor",
    "master", "built", "designed", "developed", "implemented", "api", "rest", "graphql", "docker",
    "kubernetes", "cloud", "aws", "azure", "gcp", "react", "node", "node.js", "python", "java",
    "mongodb", "postgresql", "mysql", "redis", "git", "github", "linux", "ci/cd", "agile", "scrum"
]);

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isKnownTechOrHeadingToken(token) {
    const low = String(token || "").trim().toLowerCase();
    if (!low) return true;
    return NON_PII_CAPITALIZED_TERMS.has(low);
}

/**
 * Extracts likely candidate personal identifiers from the header and top lines
 * of raw resume text strictly for verifying post-sanitization completeness.
 */
function harvestHeaderIdentifiers(rawText = "") {
    const lines = String(rawText || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    const nameTokens = new Set();
    const emailTokens = new Set();
    const phoneDigits = new Set();

    const buckets = splitResumeBySection(rawText);
    const inspectionLines = [
        ...(Array.isArray(buckets.header) ? buckets.header.slice(0, 6) : []),
        ...lines.slice(0, 4)
    ];

    for (const line of inspectionLines) {
        const emailMatches = line.match(EMAIL_RE) || [];
        for (const email of emailMatches) {
            const localPart = email.split("@")[0] || "";
            for (const part of localPart.split(/[._+-]/)) {
                const cleanPart = part.replace(/[^a-zA-Z]/g, "").toLowerCase();
                if (cleanPart.length >= 4 && !isKnownTechOrHeadingToken(cleanPart)) {
                    emailTokens.add(cleanPart);
                }
            }
        }

        const phones = line.match(/(?:\+?\d[\d\s().\-]{6,}\d)/g) || [];
        for (const ph of phones) {
            const digits = ph.replace(/\D/g, "");
            if (digits.length >= 7) {
                phoneDigits.add(digits.slice(-8));
            }
        }

        // Capture explicit "Name: ..." fields or top 2-4 capitalized words forming a person's name
        const explicitNameMatch = line.match(/^(?:name|candidate)\s*:\s*(.+)$/i);
        const nameSource = explicitNameMatch ? explicitNameMatch[1] : line.split(/[|,•\u2022/]/)[0].trim();

        const words = nameSource.split(/\s+/).filter(Boolean);
        if (
            words.length >= 2 &&
            words.length <= 4 &&
            words.every((w) => /^[A-Z][a-z'.-]{1,24}$/.test(w))
        ) {
            const nonTechWords = words.filter((w) => !isKnownTechOrHeadingToken(w));
            if (nonTechWords.length >= 2) {
                for (const w of nonTechWords) {
                    if (w.length >= 3) nameTokens.add(w.toLowerCase());
                }
            }
        }
    }

    return {
        nameTokens: Array.from(nameTokens),
        emailTokens: Array.from(emailTokens),
        phoneDigits: Array.from(phoneDigits)
    };
}

function sanitizeLineText(rawLine, derivedIdentifiers, stats) {
    if (typeof rawLine !== "string") return "";
    let line = rawLine.trim();
    if (!line) return "";

    if (PERSONAL_DEMOGRAPHIC_LINE_RE.test(line)) {
        stats.droppedLines++;
        return "";
    }

    // Pure street/postal address lines are dropped completely
    if (/^(?:address|location|residence)\s*:/i.test(line)) {
        stats.redactedAddresses++;
        stats.droppedLines++;
        return "";
    }

    const beforeEmails = line;
    line = line.replace(EMAIL_RE, () => {
        stats.redactedEmails++;
        return "[EMAIL_REDACTED]";
    });
    if (beforeEmails !== line && line.replace(/\[EMAIL_REDACTED\]|\s|\||,/g, "").length < 8) {
        return "";
    }

    line = line.replace(URL_RE, () => {
        stats.redactedUrls++;
        return "[URL_REDACTED]";
    });
    line = line.replace(SOCIAL_HANDLE_RE, (m) => {
        stats.redactedUrls++;
        return m.startsWith(" ") ? " [HANDLE_REDACTED]" : "[HANDLE_REDACTED]";
    });
    line = line.replace(PHONE_RE, () => {
        stats.redactedPhones++;
        return "[PHONE_REDACTED]";
    });
    line = line.replace(CONTINUOUS_PHONE_RE, () => {
        stats.redactedPhones++;
        return "[PHONE_REDACTED]";
    });

    if (ADDRESS_LINE_RE.test(line) && !/\b(?:street|lane)\s+(?:address\s+validation|caching)\b/i.test(line)) {
        stats.redactedAddresses++;
        // Redact postal/address tail after common delimiters while dropping pure location clauses
        line = line.replace(/(?:\||,)\s*[^|,]*\b(?:road|rd|street|st|avenue|ave|lane|sector|phase|block|plot|flat|apt|colony|nagar|pincode|pin|zip)\b[^|]*/gi, " [LOCATION_REDACTED]");
        if (/^(?:location|address)\b/i.test(line)) {
            return "";
        }
    }

    line = line.replace(DATE_SPAN_RE, () => {
        stats.redactedDates++;
        return "[DATE_RANGE]";
    });
    line = line.replace(SINGLE_DATE_RE, () => {
        stats.redactedDates++;
        return "[DATE]";
    });

    line = line.replace(ORG_SUFFIX_RE, () => {
        stats.redactedEmployers++;
        return "[EMPLOYER]";
    });
    line = line.replace(UNIVERSITY_RE, () => {
        stats.redactedEmployers++;
        return "[INSTITUTION]";
    });
    line = line.replace(ROLE_ORG_COMMA_RE, (full, rolePart, orgPart) => {
        if (isKnownTechOrHeadingToken(orgPart)) return full;
        stats.redactedEmployers++;
        return `${rolePart}, [EMPLOYER]`;
    });
    line = line.replace(AT_COMPANY_RE, (full, orgPart) => {
        const words = String(orgPart || "").trim().split(/\s+/);
        if (words.every((w) => isKnownTechOrHeadingToken(w))) {
            return full;
        }
        stats.redactedEmployers++;
        return "at [EMPLOYER]";
    });

    // Scrub harvested candidate names/email tokens
    const allIdentTokens = [
        ...(derivedIdentifiers?.nameTokens || []),
        ...(derivedIdentifiers?.emailTokens || [])
    ];
    for (const token of allIdentTokens) {
        if (!token || token.length < 3 || isKnownTechOrHeadingToken(token)) continue;
        const re = new RegExp(`\\b${escapeRegex(token)}\\b`, "gi");
        if (re.test(line)) {
            stats.redactedNames++;
            line = line.replace(re, "[CANDIDATE]");
        }
    }

    // Remove angle brackets / prompt-injection markers cleanly
    line = line.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();

    // Discard line if it became purely redaction placeholders
    const meaningfulContent = line.replace(/\[[A-Z_]+\]|[,|•\-–—:/]/g, "").trim();
    if (meaningfulContent.length < 6) {
        return "";
    }

    return line.slice(0, 260);
}

/**
 * Final conservative verification gate guaranteeing zero leaked identifiers before outbound transfer.
 */
function verifySanitizedPayloadSafety(payload, derivedIdentifiers = {}) {
    if (!payload || typeof payload !== "object") {
        return { safe: false, reason: "Sanitized context missing or invalid." };
    }

    const serialized = JSON.stringify(payload);
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(serialized)) {
        return { safe: false, reason: "Post-sanitization check detected an unredacted email pattern." };
    }
    if (/\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin\.com|github\.com|gitlab\.com)\/\S*/i.test(serialized)) {
        return { safe: false, reason: "Post-sanitization check detected an unredacted URL or profile link." };
    }
    if (/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}/.test(serialized)) {
        return { safe: false, reason: "Post-sanitization check detected an unredacted phone sequence." };
    }

    const lowerSerialized = serialized.toLowerCase();
    for (const token of derivedIdentifiers.nameTokens || []) {
        if (!token || token.length < 4 || isKnownTechOrHeadingToken(token)) continue;
        const tokenRe = new RegExp(`\\b${escapeRegex(token)}\\b`, "i");
        if (tokenRe.test(lowerSerialized)) {
            return { safe: false, reason: "Post-sanitization check detected residual header name tokens." };
        }
    }
    for (const digits of derivedIdentifiers.phoneDigits || []) {
        if (digits.length >= 7 && serialized.includes(digits)) {
            return { safe: false, reason: "Post-sanitization check detected residual numeric identifier." };
        }
    }

    return { safe: true, reason: "ok" };
}

function sanitizeBriefTextList(items = [], limit = 20, maxLen = 140) {
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of items) {
        if (typeof raw !== "string") continue;
        const clean = raw
            .replace(EMAIL_RE, "[EMAIL_REDACTED]")
            .replace(URL_RE, "[URL_REDACTED]")
            .replace(/[<>]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, maxLen);
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        out.push(clean);
        if (out.length >= limit) break;
    }
    return out;
}

/**
 * Prepares strictly minimized, PII-scrubbed analysis context from ephemeral resume text
 * + deterministic evaluation outputs. Never passes raw resume documents, names,
 * emails, phones, addresses, URLs, or headers.
 */
function prepareSanitizedAiContext({
    resumeText = "",
    roleTitle = "Target Role",
    analysisMode = "role_template",
    evaluationStatus = "COMPLETE_EVALUATION",
    roleMatchScore = null,
    resumeQualityScore = 0,
    evidenceStrengthScore = 0,
    generalReadinessScore = 0,
    skillClassification = null,
    matchedSkills = [],
    missingSkills = [],
    matchedOptionalSkills = [],
    missingOptionalSkills = [],
    unverifiableRequirements = [],
    scoreExplanation = null,
    sectionDetails = {},
    experienceDetails = {},
    jdDetails = null,
    readinessImprovements = [],
    forceSanitizationFailure = false
} = {}) {
    if (forceSanitizationFailure) {
        return {
            safeToSend: false,
            reason: "Sanitization blocked: forced privacy safety abort.",
            payload: null,
            redactionStats: {}
        };
    }

    try {
        const stats = {
            redactedNames: 0,
            redactedEmails: 0,
            redactedPhones: 0,
            redactedUrls: 0,
            redactedAddresses: 0,
            redactedEmployers: 0,
            redactedDates: 0,
            droppedLines: 0
        };

        const raw = typeof resumeText === "string" ? resumeText : "";
        const derivedIdentifiers = raw.trim() ? harvestHeaderIdentifiers(raw) : { nameTokens: [], emailTokens: [], phoneDigits: [] };
        const buckets = raw.trim() ? splitResumeBySection(raw) : { experience: [], projects: [] };

        // Header block is dropped unconditionally; only experience/projects lines are scrubbed
        const sanitizedExperienceHighlights = [];
        for (const line of Array.isArray(buckets.experience) ? buckets.experience : []) {
            if (/^(?:work\s+experience|professional\s+experience|experience|internships?)\s*[:\-–—]?$/i.test(line)) {
                continue;
            }
            const clean = sanitizeLineText(line, derivedIdentifiers, stats);
            if (clean && sanitizedExperienceHighlights.length < 10) {
                sanitizedExperienceHighlights.push(clean);
            }
        }

        const sanitizedProjectHighlights = [];
        for (const line of Array.isArray(buckets.projects) ? buckets.projects : []) {
            if (/^(?:personal\s+|academic\s+|key\s+|selected\s+|notable\s+)?projects?\s*[:\-–—]?$/i.test(line)) {
                continue;
            }
            const clean = sanitizeLineText(line, derivedIdentifiers, stats);
            if (clean && sanitizedProjectHighlights.length < 10) {
                sanitizedProjectHighlights.push(clean);
            }
        }

        const safeRole = String(roleTitle || "Target Role")
            .replace(EMAIL_RE, "")
            .replace(URL_RE, "")
            .replace(/[<>]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 120) || "Target Role";

        const classification = skillClassification || {};
        const detectedSkills = sanitizeBriefTextList(classification.detectedSkills || [], 25, 60);
        const evidenceBackedSkills = sanitizeBriefTextList(classification.evidenceBackedSkills || [], 20, 60);
        const listedOnlySkills = sanitizeBriefTextList(classification.listedOnlySkills || [], 20, 60);

        const payload = {
            targetRole: safeRole,
            analysisMode,
            evaluationStatus,
            deterministicScores: {
                roleMatchScore: typeof roleMatchScore === "number" ? roleMatchScore : null,
                resumeQualityScore: Number(resumeQualityScore) || 0,
                evidenceStrengthScore: Number(evidenceStrengthScore) || 0,
                generalReadinessScore: Number(generalReadinessScore) || 0
            },
            skills: {
                detected: detectedSkills,
                evidenceBacked: evidenceBackedSkills,
                keywordListOnly: listedOnlySkills,
                matchedRequirements: sanitizeBriefTextList(matchedSkills, 20, 60),
                missingRequirements: sanitizeBriefTextList(missingSkills, 20, 60),
                matchedPreferred: sanitizeBriefTextList(matchedOptionalSkills, 10, 60),
                missingPreferred: sanitizeBriefTextList(missingOptionalSkills, 10, 60),
                excludedBroadRequirements: sanitizeBriefTextList(unverifiableRequirements, 10, 80)
            },
            deterministicScoreExplanation: {
                positiveFactors: sanitizeBriefTextList(scoreExplanation?.positiveFactors || [], 8, 180),
                negativeFactors: sanitizeBriefTextList(scoreExplanation?.negativeFactors || [], 8, 180),
                unevaluatedFactors: sanitizeBriefTextList(scoreExplanation?.unevaluatedFactors || [], 6, 180)
            },
            experienceProfile: {
                estimatedYears: Number(experienceDetails?.estimatedYears) || 0,
                estimatedMonths: Number(experienceDetails?.estimatedMonths) || 0,
                internshipDetected: Boolean(experienceDetails?.internshipDetected),
                projectCount: Number(experienceDetails?.projectCount) || 0,
                degrees: sanitizeBriefTextList(experienceDetails?.detectedDegrees || [], 4, 60)
            },
            sectionCompleteness: {
                contactPresent: Boolean(sectionDetails?.contact),
                skillsPresent: Boolean(sectionDetails?.skills),
                educationPresent: Boolean(sectionDetails?.education),
                experiencePresent: Boolean(sectionDetails?.experience),
                projectsPresent: Boolean(sectionDetails?.projects)
            },
            sanitizedExperienceHighlights,
            sanitizedProjectHighlights,
            weaknessesIdentified: sanitizeBriefTextList(readinessImprovements, 8, 180),
            ...(jdDetails ? {
                vacancyExpectations: {
                    experience: sanitizeBriefTextList(jdDetails.experienceRequirements || [], 4, 150),
                    education: sanitizeBriefTextList(jdDetails.educationRequirements || [], 4, 150)
                }
            } : {})
        };

        const gate = verifySanitizedPayloadSafety(payload, derivedIdentifiers);
        if (!gate.safe) {
            return {
                safeToSend: false,
                reason: gate.reason,
                payload: null,
                redactionStats: stats
            };
        }

        // Ensure there is substantive technical signal to evaluate
        const hasSignal =
            detectedSkills.length > 0 ||
            sanitizedExperienceHighlights.length > 0 ||
            sanitizedProjectHighlights.length > 0 ||
            (payload.weaknessesIdentified || []).length > 0;
        if (!hasSignal) {
            return {
                safeToSend: false,
                reason: "Insufficient sanitized technical signals to construct safe external AI prompt.",
                payload: null,
                redactionStats: stats
            };
        }

        return {
            safeToSend: true,
            reason: "ok",
            payload,
            redactionStats: stats
        };
    } catch (err) {
        return {
            safeToSend: false,
            reason: `Sanitization aborted safely: ${err?.message || "unexpected error"}`,
            payload: null,
            redactionStats: {}
        };
    }
}

/**
 * Prepares sanitized context purely from persisted derived Resume fields
 * (for in-place Retry AI without re-uploading PDF or storing raw resume text).
 */
function prepareSanitizedAiContextFromRecord(doc) {
    if (!doc || typeof doc !== "object") {
        return { safeToSend: false, reason: "Saved resume snapshot unavailable.", payload: null, redactionStats: {} };
    }
    const rb = doc.readinessBreakdown || {};
    const skillClassification = rb.skillClassification || {
        detectedSkills: Array.isArray(doc.detectedSkills) ? doc.detectedSkills : [],
        evidenceBackedSkills: Array.isArray(doc.evidenceBackedSkills) ? doc.evidenceBackedSkills : [],
        listedOnlySkills: Array.isArray(doc.listedOnlySkills) ? doc.listedOnlySkills : [],
        independentlyVerifiedSkills: []
    };

    return prepareSanitizedAiContext({
        resumeText: "",
        roleTitle: doc.role || "Target Role",
        analysisMode: doc.analysisMode || "role_template",
        evaluationStatus: doc.evaluationStatus || "COMPLETE_EVALUATION",
        roleMatchScore: doc.roleMatchScore !== undefined ? doc.roleMatchScore : (doc.analysisMode === "general_audit" ? null : doc.matchScore ?? null),
        resumeQualityScore: doc.resumeQualityScore ?? rb.resumeQualityScore ?? doc.structureScore ?? 0,
        evidenceStrengthScore: doc.evidenceStrengthScore ?? rb.evidenceStrengthScore ?? 0,
        generalReadinessScore: doc.generalReadinessScore ?? doc.readinessScore ?? rb.overallScore ?? 0,
        skillClassification,
        matchedSkills: doc.matchedSkills || [],
        missingSkills: doc.missingSkills || [],
        matchedOptionalSkills: doc.matchedOptionalSkills || [],
        missingOptionalSkills: doc.missingOptionalSkills || [],
        unverifiableRequirements: doc.unverifiableRequirements || [],
        scoreExplanation: doc.scoreExplanation || null,
        sectionDetails: doc.sectionDetails || {},
        experienceDetails: doc.experienceDetails || {},
        jdDetails: doc.jdDetails || null,
        readinessImprovements: rb.improvements || []
    });
}

module.exports = {
    prepareSanitizedAiContext,
    prepareSanitizedAiContextFromRecord,
    harvestHeaderIdentifiers,
    sanitizeLineText,
    verifySanitizedPayloadSafety
};
