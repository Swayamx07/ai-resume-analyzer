const { getCanonicalKey, evaluateRequirementAudit } = require("./skillResolver");

/**
 * Splits a comma-separated Skills or Certifications string on top-level commas only
 * so parenthetical lists such as "Web Frameworks (Django, Flask)" stay intact.
 *
 * @param {string} rawText
 * @returns {string[]}
 */
function splitOutsideParentheses(rawText) {
    if (!rawText || typeof rawText !== "string") {
        return [];
    }

    const items = [];
    let current = "";
    let depth = 0;

    for (const ch of rawText) {
        if (ch === "(") depth++;
        else if (ch === ")" && depth > 0) depth--;

        if (ch === "," && depth === 0) {
            const trimmed = current.trim();
            if (trimmed) items.push(trimmed);
            current = "";
        } else {
            current += ch;
        }
    }

    const tail = current.trim();
    if (tail) items.push(tail);
    return items;
}

/**
 * Normalizes a job title for grouping and key generation, repairing UTF-8 mojibake dashes
 * (e.g. "KUBERNETES Â€ï¿½ DOCKER" / en-dash -> "-") and collapsing whitespace.
 *
 * @param {string} rawTitle
 * @returns {string}
 */
function normalizeTitleForGrouping(rawTitle) {
    return String(rawTitle || "")
        .replace(/[^\w\s(),./#&+-]+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

/**
 * Converts a normalized lowercase title into a stable URL/DB slug key (e.g. "full-stack-developer").
 *
 * @param {string} normalizedTitle
 * @returns {string}
 */
function makeRoleKey(normalizedTitle) {
    return String(normalizedTitle || "")
        .replace(/c\+\+/g, "cpp")
        .replace(/c#/g, "csharp")
        .replace(/\.net/g, "dotnet")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

const DISPLAY_ACRONYMS = new Map([
    ["ai", "AI"], ["api", "API"], ["aws", "AWS"], ["bi", "BI"], ["ci/cd", "CI/CD"],
    ["cnc", "CNC"], ["crm", "CRM"], ["db", "DB"], ["devops", "DevOps"], ["devsecops", "DevSecOps"],
    ["elk", "ELK"], ["erp", "ERP"], ["etl", "ETL"], ["fx", "FX"], ["gcp", "GCP"],
    ["html", "HTML"], ["css", "CSS"], ["iam", "IAM"], ["ios", "iOS"], ["it", "IT"],
    ["j2ee", "J2EE"], ["jacoco", "JaCoCo"], ["java", "Java"], ["jfrog", "JFrog"],
    ["junit", "JUnit"], ["ml", "ML"], ["nlp", "NLP"], ["nosql", "NoSQL"], ["php", "PHP"],
    ["qa", "QA"], ["sap", "SAP"], ["seo", "SEO"], ["siem", "SIEM"], ["sql", "SQL"],
    ["sre", "SRE"], ["sr.leader", "Sr. Leader"], ["td", "TD"], ["tfs", "TFS"],
    ["ui", "UI"], ["ux", "UX"], ["ui/ux", "UI/UX"], ["xl", "XL"]
]);

/**
 * Formats a clean, user-friendly job role display title while preserving industry acronyms
 * and fixing mojibake dashes cleanly.
 *
 * @param {string} rawTitle
 * @returns {string}
 */
function toDisplayTitle(rawTitle) {
    const cleaned = String(rawTitle || "")
        .replace(/[^\w\s(),./#&+-]+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/\s+/g, " ")
        .trim();

    return cleaned
        .split(" ")
        .map((word) => {
            if (word === "-" || word === "&") return word;

            const lower = word.toLowerCase();
            if (DISPLAY_ACRONYMS.has(lower)) {
                return DISPLAY_ACRONYMS.get(lower);
            }

            if (word.includes("/")) {
                return word
                    .split("/")
                    .map((seg) => {
                        const segLow = seg.toLowerCase();
                        if (DISPLAY_ACRONYMS.has(segLow)) return DISPLAY_ACRONYMS.get(segLow);
                        return segLow ? segLow[0].toUpperCase() + segLow.slice(1) : "";
                    })
                    .join("/");
            }

            if (/^\([a-z0-9/]+\)$/i.test(word)) {
                const inner = word.slice(1, -1).toLowerCase();
                if (DISPLAY_ACRONYMS.has(inner)) return `(${DISPLAY_ACRONYMS.get(inner)})`;
                return `(${inner.toUpperCase()})`;
            }

            // Preserve leading parenthesis on "(Kubernetes" etc.
            if (word.startsWith("(") && word.length > 1) {
                const inner = word.slice(1).toLowerCase();
                if (DISPLAY_ACRONYMS.has(inner)) return `(${DISPLAY_ACRONYMS.get(inner)}`;
                return `(${inner[0].toUpperCase()}${inner.slice(1)}`;
            }

            return lower ? lower[0].toUpperCase() + lower.slice(1) : "";
        })
        .join(" ");
}

/**
 * Consolidates all CSV records into ONE JobRole document per normalized job title:
 * - Groups all CSV rows by normalizedTitle (repairing UTF-8 dash mojibake).
 * - Preserves ALL source row numbers (sourceRows), raw titles (sourceTitles), and descriptions (sourceDescriptions).
 * - Combines all unique skills across group records into mergedRequiredSkills / requiredSkills,
 *   applying verified alias normalization and deduplication without inventing requirements.
 * - Flags generic/unverifiable skills in unverifiableRequirements cleanly.
 * - Keeps certifications strictly separate from ATS skills and optionalSkills = [].
 *
 * @param {Array<Object>} csvRows
 * @returns {{ records: Array<Object>, audit: Object }}
 */
function consolidateCsvJobRoles(csvRows = []) {
    const groups = new Map();

    for (let i = 0; i < csvRows.length; i++) {
        const row = csvRows[i];
        const rawTitle = (row["Job Title"] || "").trim();
        if (!rawTitle) continue;

        const csvRow = i + 2;
        const normalizedTitle = normalizeTitleForGrouping(rawTitle);
        const description = (row["Job Description"] || row.Description || "").trim();
        const skills = splitOutsideParentheses(row.Skills || "");
        const certifications = splitOutsideParentheses(row.Certifications || "");

        if (!groups.has(normalizedTitle)) {
            groups.set(normalizedTitle, []);
        }
        groups.get(normalizedTitle).push({
            csvRow,
            rawTitle,
            description,
            skills,
            certifications
        });
    }

    const records = [];
    const seenRoleKeys = new Map();
    let multiRowGroupCount = 0;

    for (const [normalizedTitle, entries] of groups.entries()) {
        if (entries.length > 1) multiRowGroupCount++;

        let roleKey = makeRoleKey(normalizedTitle);
        if (seenRoleKeys.has(roleKey)) {
            throw new Error(`Duplicate roleKey collision detected: "${roleKey}" for "${normalizedTitle}" and "${seenRoleKeys.get(roleKey)}"`);
        }
        seenRoleKeys.set(roleKey, normalizedTitle);

        // Pick best casing baseline for displayTitle (prefer non-ALL-CAPS Title Case row if present)
        const preferredTitleEntry = entries.find((e) => e.rawTitle !== e.rawTitle.toUpperCase()) || entries[0];
        const displayTitle = toDisplayTitle(preferredTitleEntry.rawTitle);

        // Combine & deduplicate all source skills across rows in this group using verified alias normalization
        const mergedSkillSet = new Set();
        for (const entry of entries) {
            for (const rawSkill of entry.skills) {
                const canonicalKey = getCanonicalKey(rawSkill);
                if (canonicalKey) {
                    mergedSkillSet.add(canonicalKey);
                }
            }
        }
        const mergedRequiredSkills = Array.from(mergedSkillSet);

        const reqAudit = evaluateRequirementAudit(mergedRequiredSkills);

        // Combine unique certifications separately from ATS skills
        const certSet = new Set();
        for (const entry of entries) {
            for (const cert of entry.certifications) {
                if (cert) certSet.add(cert);
            }
        }

        const sourceRows = entries.map((e) => e.csvRow);
        const sourceTitles = Array.from(new Set(entries.map((e) => e.rawTitle)));
        const sourceDescriptions = Array.from(new Set(entries.map((e) => e.description).filter(Boolean)));
        const primaryDescription = sourceDescriptions[0] || "";

        records.push({
            roleKey,
            title: displayTitle,
            displayTitle,
            normalizedTitle,
            sourceRows,
            sourceTitles,
            sourceDescriptions,
            requiredSkills: mergedRequiredSkills,
            mergedRequiredSkills,
            optionalSkills: [],
            certifications: Array.from(certSet),
            verifiableSkillCount: reqAudit.verifiableSkills.length,
            unverifiableRequirements: reqAudit.unverifiableRequirements,
            needsDataReview: reqAudit.needsDataReview,
            canReliablyEvaluate: reqAudit.canReliablyEvaluate,
            description: primaryDescription
        });
    }

    // Sort deterministically by displayTitle
    records.sort((a, b) => a.displayTitle.localeCompare(b.displayTitle));

    const audit = {
        totalCsvRows: csvRows.length,
        consolidatedRoleCount: records.length,
        multiRowConsolidatedCount: multiRowGroupCount,
        rolesWithReviewFlags: records.filter((r) => r.needsDataReview).length,
        rolesCannotEvaluateCount: records.filter((r) => !r.canReliablyEvaluate).length
    };

    return { records, audit };
}

module.exports = {
    splitOutsideParentheses,
    normalizeTitleForGrouping,
    makeRoleKey,
    toDisplayTitle,
    consolidateCsvJobRoles
};
