const ACTION_VERB_RE = /\b(built|designed|engineered|implemented|developed|architected|optimized|reduced|increased|improved|deployed|automated|led|managed|created|launched|migrated|integrated|tested|configured|refactored|scaled)\b/gi;
const METRIC_SIGNAL_RE = /(?:\b\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?x\b|\$\s*\d+(?:[.,]\d+)?(?:\s*[kmb])?|\b\d+\+?\s*(?:users?|requests?|req\/s|rps|ms|seconds?|mins?|hours?|projects?|endpoints?|services?|clients?|members?|students?|repos?|commits?|tests?)\b)/gi;

const MONTHS_MAP = {
    jan: 0, january: 0,
    feb: 1, february: 1,
    mar: 2, march: 2,
    apr: 3, april: 3,
    may: 4,
    jun: 5, june: 5,
    jul: 6, july: 6,
    aug: 7, august: 7,
    sep: 8, sept: 8, september: 8,
    oct: 9, october: 9,
    nov: 10, november: 10,
    dec: 11, december: 11
};

const MONTH_NAME_PART = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const SEP_PART = "\\s*(?:[-–—]|to)\\s*";
const PRESENT_PART = "(?:Present|Current|Ongoing|Now|Till\\s*Date)";

const ENDPOINT_DATE_PART = `(?:(${MONTH_NAME_PART})\\.?\\s*,?\\s*((?:19|20)\\d{2})|(0?[1-9]|1[0-2])\\/((?:19|20)\\d{2})|((?:19|20)\\d{2}))`;
const ENDPOINT_END_PART = `(?:(${MONTH_NAME_PART})\\.?\\s*,?\\s*((?:19|20)\\d{2})|(0?[1-9]|1[0-2])\\/((?:19|20)\\d{2})|((?:19|20)\\d{2})|(${PRESENT_PART}))`;
const FLEXIBLE_DATE_RANGE_RE = new RegExp(`${ENDPOINT_DATE_PART}${SEP_PART}${ENDPOINT_END_PART}`, "gi");

const YEAR_RANGE_RE = /\b((?:19|20)\d{2})\s*(?:[-–—]|to)\s*((?:19|20)\d{2}|present|current)\b/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s\-()]{7,}\d|\bphone\s*:)/i;
const PROFILE_URL_RE = /\b(?:linkedin\.com|github\.com|gitlab\.com|portfolio)\b/i;
const INTERNSHIP_RE = /\b(?:intern(?:ship)?|trainee|apprentice)\b/i;

const HEADING_PATTERNS = {
    skills: /^(?:[#*\-•\s]*)(?:technical\s+|core\s+|key\s+|programming\s+)?skills?(?:\s+summary|\s+matrix)?(?:\s*[:\-–—]|\s*$)/i,
    experience: /^(?:[#*\-•\s]*)(?:work\s+experience|professional\s+experience|experience|work\s+history|employment(?:\s+history)?|career\s+history|internships?)(?:\s*[:\-–—]|\s*$)/i,
    projects: /^(?:[#*\-•\s]*)(?:personal\s+|academic\s+|key\s+|selected\s+|notable\s+)?projects?(?:\s*[:\-–—]|\s*$)/i,
    education: /^(?:[#*\-•\s]*)(?:education|academic(?:\s+background)?|qualifications?)(?:\s*[:\-–—]|\s*$)/i
};

const EDUCATION_DEGREE_RE = /\b(?:b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?s\.?c?|m\.?s\.?c?|b\.?c\.?a|m\.?c\.?a|bachelor(?:'s)?|master(?:'s)?|ph\.?d|doctorate|diploma|university|college|cgpa|gpa|high\s+school|hsc|ssc|12th|10th)\b/i;
const ROLE_LINE_HINT_RE = /\b(?:intern(?:ship)?|engineer|developer|analyst|architect|consultant|manager|lead|scientist|administrator|specialist)\b/i;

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

function parseRangeMatch(match, nowDate) {
    const currentYear = nowDate.getFullYear();
    const currentMonth = nowDate.getMonth();
    const currentYm = currentYear * 12 + currentMonth;

    let startYear;
    let startMonth = 0;
    let hasStartMonth = false;

    if (match[1] && match[2]) {
        startMonth = MONTHS_MAP[match[1].toLowerCase()] ?? 0;
        startYear = Number.parseInt(match[2], 10);
        hasStartMonth = true;
    } else if (match[3] && match[4]) {
        startMonth = Number.parseInt(match[3], 10) - 1;
        startYear = Number.parseInt(match[4], 10);
        hasStartMonth = true;
    } else if (match[5]) {
        startYear = Number.parseInt(match[5], 10);
    }

    if (!Number.isInteger(startYear) || startYear < 1970 || startYear > currentYear + 1) {
        return null;
    }

    const startYm = startYear * 12 + startMonth;
    let endYm;

    if (match[6] && match[7]) {
        const endMonth = MONTHS_MAP[match[6].toLowerCase()] ?? 0;
        const endYear = Number.parseInt(match[7], 10);
        if (endYear < startYear || endYear > currentYear + 2) return null;
        endYm = endYear * 12 + endMonth;
    } else if (match[8] && match[9]) {
        const endMonth = Number.parseInt(match[8], 10) - 1;
        const endYear = Number.parseInt(match[9], 10);
        if (endYear < startYear || endYear > currentYear + 2) return null;
        endYm = endYear * 12 + endMonth;
    } else if (match[10]) {
        const endYear = Number.parseInt(match[10], 10);
        if (endYear < startYear || endYear > currentYear + 2) return null;
        if (!hasStartMonth) {
            if (endYear === startYear) {
                return null;
            }
            endYm = endYear * 12 - 1;
        } else {
            endYm = endYear * 12 + 11;
        }
    } else if (match[11]) {
        endYm = currentYm;
    } else {
        return null;
    }

    if (startYm > currentYm + 2 || endYm < startYm) {
        return null;
    }
    const clampedEndYm = Math.min(endYm, currentYm);
    return [startYm, clampedEndYm];
}

/**
 * Extracts and merges non-overlapping work/internship spans across month-year,
 * numeric-month-year, and year-year date formats cleanly without inventing experience.
 */
function extractExperienceTimeline(experienceLines = [], referenceDate = new Date()) {
    const spans = [];
    let internshipSpanCount = 0;

    for (const line of experienceLines) {
        if (!line || HEADING_PATTERNS.experience.test(line)) continue;
        if (EDUCATION_DEGREE_RE.test(line) && !ROLE_LINE_HINT_RE.test(line)) {
            continue;
        }

        FLEXIBLE_DATE_RANGE_RE.lastIndex = 0;
        let match;
        let matchedOnLine = false;
        while ((match = FLEXIBLE_DATE_RANGE_RE.exec(line)) !== null) {
            const parsed = parseRangeMatch(match, referenceDate);
            if (parsed) {
                spans.push(parsed);
                matchedOnLine = true;
            }
        }

        if (matchedOnLine && INTERNSHIP_RE.test(line)) {
            internshipSpanCount++;
        }
    }

    if (spans.length === 0) {
        return {
            totalMonths: 0,
            totalYears: 0,
            spanCount: 0,
            internshipSpanCount: 0
        };
    }

    spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged = [spans[0]];
    for (let i = 1; i < spans.length; i++) {
        const last = merged[merged.length - 1];
        const curr = spans[i];
        if (curr[0] <= last[1] + 1) {
            last[1] = Math.max(last[1], curr[1]);
        } else {
            merged.push(curr);
        }
    }

    const totalMonths = merged.reduce((sum, [startYm, endYm]) => sum + Math.max(1, endYm - startYm + 1), 0);
    const totalYears = Math.min(45, Math.round((totalMonths / 12) * 10) / 10);

    return {
        totalMonths: Math.min(540, totalMonths),
        totalYears,
        spanCount: spans.length,
        internshipSpanCount
    };
}

function estimateExperienceYears(experienceLines = [], currentYear = new Date().getFullYear()) {
    const refDate = new Date(currentYear, new Date().getMonth(), 1);
    return extractExperienceTimeline(experienceLines, refDate).totalYears;
}

function countDistinctProjects(projectLines = []) {
    const contentLines = (projectLines || []).filter((l) => l && !HEADING_PATTERNS.projects.test(l));
    if (contentLines.length === 0) return 0;

    let headingCount = 0;
    let bulletCount = 0;
    for (const line of contentLines) {
        const isBullet = /^[*\-•]\s+/.test(line);
        if (isBullet) {
            bulletCount++;
        } else if (line.length <= 120 && !/^(?:tech\s+stack|technologies|tools|summary)\s*:/i.test(line)) {
            headingCount++;
        }
    }

    if (headingCount > 0) return headingCount;
    return Math.max(1, bulletCount);
}

function extractEducationCredentials(text, educationLines = []) {
    const found = new Set();
    const checks = [
        [/\bph\.?d\b|\bdoctorate\b/i, "Ph.D"],
        [/\bm\.?tech\b|\bmaster(?:'s)?\b|\bm\.?s\.?\b|\bm\.?e\.?\b|\bm\.?c\.?a\b/i, "Master's / M.Tech"],
        [/\bb\.?tech\b|\bbachelor(?:'s)?\b|\bb\.?s\.?\b|\bb\.?e\.?\b|\bb\.?c\.?a\b/i, "Bachelor's / B.Tech"],
        [/\bdiploma\b/i, "Diploma"]
    ];
    for (const [re, label] of checks) {
        if (re.test(text)) found.add(label);
    }

    const contentEduLines = (educationLines || []).filter((l) => l && !HEADING_PATTERNS.education.test(l));
    let entriesCount = 0;
    for (const line of contentEduLines) {
        if (EDUCATION_DEGREE_RE.test(line) || /\b(?:19|20)\d{2}\b/.test(line)) {
            entriesCount++;
        }
    }
    if (entriesCount === 0 && found.size > 0) {
        entriesCount = found.size;
    }

    return {
        detectedDegrees: Array.from(found),
        educationEntriesCount: entriesCount
    };
}

function analyzeSections(text, options = {}) {
    const safeText = typeof text === "string" ? text : "";
    const buckets = splitResumeBySection(safeText);
    const referenceDate = options.referenceDate instanceof Date ? options.referenceDate : new Date();

    const hasEmail = EMAIL_RE.test(safeText);
    const hasPhone = PHONE_RE.test(safeText);
    const hasProfileUrl = PROFILE_URL_RE.test(safeText);

    const hasDateAnchoredRole = new RegExp(
        `${ROLE_LINE_HINT_RE.source}[^\\n]{0,75}(?:${FLEXIBLE_DATE_RANGE_RE.source}|\\b(?:19|20)\\d{2}\\b)`,
        "i"
    ).test(safeText);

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
            ? safeText.split(/\r?\n/).filter((l) => !EDUCATION_DEGREE_RE.test(l) || ROLE_LINE_HINT_RE.test(l))
            : [];

    const timeline = extractExperienceTimeline(expLinesForDates, referenceDate);
    const fallbackYearRanges = safeText.match(YEAR_RANGE_RE) || [];
    const flexibleMatches = safeText.match(FLEXIBLE_DATE_RANGE_RE) || [];
    const dateRangeCount = Math.max(timeline.spanCount, flexibleMatches.length, fallbackYearRanges.length);

    const projectCount = countDistinctProjects(buckets.projects);
    const educationInfo = extractEducationCredentials(safeText, buckets.education);
    const internshipDetected = INTERNSHIP_RE.test(expLinesForDates.join("\n")) || timeline.internshipSpanCount > 0;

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
            dateRangeCount,
            estimatedExperienceMonths: timeline.totalMonths,
            estimatedExperienceYears: timeline.totalYears,
            experienceSpanCount: timeline.spanCount,
            internshipDetected,
            projectCount,
            detectedDegrees: educationInfo.detectedDegrees,
            educationEntriesCount: educationInfo.educationEntriesCount,
            wordCount
        }
    };
}

module.exports = analyzeSections;
module.exports.splitResumeBySection = splitResumeBySection;
module.exports.estimateExperienceYears = estimateExperienceYears;
module.exports.extractExperienceTimeline = extractExperienceTimeline;
module.exports.countDistinctProjects = countDistinctProjects;
