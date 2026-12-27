const ACTION_VERB_RE = /\b(built|designed|engineered|implemented|developed|architected|optimized|reduced|increased|improved|deployed|automated|led|managed|created|launched|migrated|integrated|tested|configured|refactored|scaled)\b/gi;
const METRIC_SIGNAL_RE = /(?:\b\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?x\b|\$\s*\d+(?:[.,]\d+)?(?:\s*[kmb])?|\b\d+\+?\s*(?:users?|requests?|req\/s|rps|ms|seconds?|mins?|hours?|projects?|endpoints?|services?|clients?|members?|students?|repos?|commits?|tests?)\b)/gi;
const DATE_RANGE_RE = /\b((?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:19|20)\d{2}|present|current)\b/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s\-()]{7,}\d|\bphone\s*:)/i;
const PROFILE_URL_RE = /\b(?:linkedin\.com|github\.com|gitlab\.com|portfolio)\b/i;

const HEADING_PATTERNS = {
    skills: /^(?:[#*\-•\s]*)(?:technical\s+|core\s+|key\s+|programming\s+)?skills?(?:\s+summary|\s+matrix)?(?:\s*[:\-–—]|\s*$)/i,
    experience: /^(?:[#*\-•\s]*)(?:work\s+experience|professional\s+experience|experience|work\s+history|employment(?:\s+history)?|career\s+history|internships?)(?:\s*[:\-–—]|\s*$)/i,
    projects: /^(?:[#*\-•\s]*)(?:personal\s+|academic\s+|key\s+|selected\s+|notable\s+)?projects?(?:\s*[:\-–—]|\s*$)/i,
    education: /^(?:[#*\-•\s]*)(?:education|academic(?:\s+background)?|qualifications?)(?:\s*[:\-–—]|\s*$)/i
};

const EDUCATION_DEGREE_RE = /\b(?:b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?s\.?c?|m\.?s\.?c?|bachelor(?:'s)?|master(?:'s)?|ph\.?d|doctorate|university|college|cgpa|gpa)\b/i;

function countUniqueTokens(text, regex) {
    const matches = text.match(regex);
    if (!Array.isArray(matches)) return 0;
    return new Set(matches.map((m) => m.toLowerCase().trim())).size;
}

function splitResumeBySection(text) {
    const buckets = {
        header: [],
        skills: [],
        experience: [],
        projects: [],
        education: []
    };

    let active = "header";
    const lines = String(text || "").split(/\r?\n/);

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        if (line.length <= 140) {
            if (HEADING_PATTERNS.skills.test(line)) {
                active = "skills";
                buckets.skills.push(line);
                continue;
            }
            if (HEADING_PATTERNS.experience.test(line)) {
                active = "experience";
                buckets.experience.push(line);
                continue;
            }
            if (HEADING_PATTERNS.projects.test(line)) {
                active = "projects";
                buckets.projects.push(line);
                continue;
            }
            if (HEADING_PATTERNS.education.test(line)) {
                active = "education";
                buckets.education.push(line);
                continue;
            }
        }

        buckets[active].push(line);
    }

    return buckets;
}

function estimateExperienceYears(experienceLines = [], currentYear = new Date().getFullYear()) {
    const spans = [];
    for (const line of experienceLines) {
        DATE_RANGE_RE.lastIndex = 0;
        let match;
        while ((match = DATE_RANGE_RE.exec(line)) !== null) {
            const startYear = Number.parseInt(match[1], 10);
            const rawEnd = String(match[2] || "").toLowerCase();
            const endYear = rawEnd === "present" || rawEnd === "current"
                ? currentYear
                : Number.parseInt(rawEnd, 10);

            if (
                Number.isInteger(startYear) &&
                Number.isInteger(endYear) &&
                startYear >= 1970 &&
                endYear >= startYear &&
                endYear <= currentYear + 1
            ) {
                spans.push([startYear, Math.min(endYear, currentYear)]);
            }
        }
    }

    if (spans.length === 0) return 0;

    spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged = [spans[0]];
    for (let i = 1; i < spans.length; i++) {
        const last = merged[merged.length - 1];
        const curr = spans[i];
        if (curr[0] <= last[1]) {
            last[1] = Math.max(last[1], curr[1]);
        } else {
            merged.push(curr);
        }
    }

    const total = merged.reduce((sum, [start, end]) => sum + Math.max(1, end - start), 0);
    return Math.min(45, total);
}

function extractEducationCredentials(text) {
    const found = new Set();
    const checks = [
        [/\bph\.?d\b|\bdoctorate\b/i, "Ph.D"],
        [/\bm\.?tech\b|\bmaster(?:'s)?\b|\bm\.?s\.?\b|\bm\.?e\.?\b/i, "Master's / M.Tech"],
        [/\bb\.?tech\b|\bbachelor(?:'s)?\b|\bb\.?s\.?\b|\bb\.?e\.?\b/i, "Bachelor's / B.Tech"]
    ];
    for (const [re, label] of checks) {
        if (re.test(text)) found.add(label);
    }
    return Array.from(found);
}

function analyzeSections(text) {
    const safeText = typeof text === "string" ? text : "";
    const buckets = splitResumeBySection(safeText);

    const hasEmail = EMAIL_RE.test(safeText);
    const hasPhone = PHONE_RE.test(safeText);
    const hasProfileUrl = PROFILE_URL_RE.test(safeText);

    const hasDateAnchoredRole = /\b(?:intern|engineer|developer|analyst|architect|consultant|manager|lead)\b[^\n]{0,60}\b(?:19|20)\d{2}\b/i.test(safeText);

    const sections = {
        contact: hasEmail || hasPhone || hasProfileUrl || /^(?:email|contact)\s*:/im.test(safeText),
        skills: buckets.skills.length > 0,
        education: buckets.education.length > 0 || EDUCATION_DEGREE_RE.test(safeText),
        experience: buckets.experience.length > 0 || hasDateAnchoredRole,
        projects: buckets.projects.length > 0
    };

    const score = (Object.values(sections).filter(Boolean).length / 5) * 100;
    const wordCount = safeText.trim() ? safeText.trim().split(/\s+/).length : 0;

    const expLinesForDates = buckets.experience.length > 0
        ? buckets.experience
        : hasDateAnchoredRole
            ? safeText.split(/\r?\n/).filter((l) => !EDUCATION_DEGREE_RE.test(l))
            : [];

    const dateRangesAll = safeText.match(DATE_RANGE_RE);
    const estimatedExperienceYears = estimateExperienceYears(expLinesForDates);
    const detectedDegrees = extractEducationCredentials(safeText);

    return {
        sections,
        sectionBuckets: {
            experienceLines: buckets.experience,
            projectsLines: buckets.projects,
            skillsLines: buckets.skills,
            educationLines: buckets.education
        },
        structureScore: Math.round(score),
        signals: {
            hasEmail,
            hasPhone,
            hasProfileUrl,
            metricsCount: countUniqueTokens(safeText, METRIC_SIGNAL_RE),
            actionVerbCount: countUniqueTokens(safeText, ACTION_VERB_RE),
            dateRangeCount: Array.isArray(dateRangesAll) ? dateRangesAll.length : 0,
            estimatedExperienceYears,
            detectedDegrees,
            wordCount
        }
    };
}

module.exports = analyzeSections;
module.exports.splitResumeBySection = splitResumeBySection;
module.exports.estimateExperienceYears = estimateExperienceYears;
