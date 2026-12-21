const ACTION_VERB_RE = /\b(built|designed|engineered|implemented|developed|architected|optimized|reduced|increased|improved|deployed|automated|led|managed|created|launched|migrated|integrated|tested|configured|refactored|scaled)\b/gi;
const METRIC_SIGNAL_RE = /(?:\b\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?x\b|\$\s*\d+(?:[.,]\d+)?(?:\s*[kmb])?|\b\d+\+?\s*(?:users?|requests?|req\/s|rps|ms|seconds?|mins?|hours?|projects?|endpoints?|services?|clients?|members?|students?|repos?|commits?|tests?)\b)/gi;
const DATE_RANGE_RE = /\b(?:19|20)\d{2}\s*(?:[-–—to]+\s*(?:(?:19|20)\d{2}|present|current)|(?=\s|$|\)))/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE_RE = /(?:\+?\d[\d\s\-()]{7,}\d|\bphone\s*:)/i;
const PROFILE_URL_RE = /\b(?:linkedin\.com|github\.com|gitlab\.com|portfolio|linkedin)\b/i;

function countUniqueMatches(text, regex) {
    const matches = text.match(regex);
    return Array.isArray(matches) ? matches.length : 0;
}

function analyzeSections(text) {
    const safeText = typeof text === "string" ? text : "";

    const hasEmail = EMAIL_RE.test(safeText);
    const hasPhone = PHONE_RE.test(safeText);
    const hasProfileUrl = PROFILE_URL_RE.test(safeText);

    const sections = {
        contact: hasEmail || hasPhone || hasProfileUrl || /\b(?:email|contact)\s*:/i.test(safeText),
        skills: /\b(?:technical\s+skills|core\s+skills|key\s+skills|skills\s+summary|skills)\b/i.test(safeText),
        education: /\b(?:education|academic(?:\s+background)?|b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?s\.?c?|m\.?s\.?c?|bachelor(?:'s)?|master(?:'s)?|degree|university|college|cgpa|gpa)\b/i.test(safeText),
        experience: /\b(?:experience|work\s+history|employment(?:\s+history)?|career\s+history|internships?|intern)\b/i.test(safeText),
        projects: /\b(?:projects?|personal\s+projects?|academic\s+projects?|key\s+projects?)\b/i.test(safeText)
    };

    const score = (Object.values(sections).filter(Boolean).length / 5) * 100;

    return {
        sections,
        structureScore: Math.round(score),
        signals: {
            hasEmail,
            hasPhone,
            hasProfileUrl,
            metricsCount: countUniqueMatches(safeText, METRIC_SIGNAL_RE),
            actionVerbCount: countUniqueMatches(safeText, ACTION_VERB_RE),
            dateRangeCount: countUniqueMatches(safeText, DATE_RANGE_RE),
            wordCount: safeText.trim() ? safeText.trim().split(/\s+/).length : 0
        }
    };
}

module.exports = analyzeSections;
