const skillsMap = require("../data/skillsMap");

/**
 * Verified canonical alias overrides for exact same-technology variants.
 * Distinct technologies within the same category (e.g., MySQL vs PostgreSQL,
 * React vs Angular, Spring vs Spring Boot) remain strictly separate.
 */
const VERIFIED_CANONICAL_OVERRIDES = {
    // Web fundamentals & version tags
    html: "HTML",
    html5: "HTML",
    css: "CSS",
    css3: "CSS",

    // JavaScript / TypeScript ecosystem
    js: "JavaScript",
    javascript: "JavaScript",
    ts: "TypeScript",
    typescript: "TypeScript",
    node: "Node.js",
    nodejs: "Node.js",
    "node.js": "Node.js",
    "node js": "Node.js",
    express: "Express.js",
    expressjs: "Express.js",
    "express.js": "Express.js",
    "express js": "Express.js",
    react: "React",
    reactjs: "React",
    "react.js": "React",
    angular: "Angular",
    angularjs: "Angular",
    "angular.js": "Angular",
    vue: "Vue.js",
    vuejs: "Vue.js",
    "vue.js": "Vue.js",
    next: "Next.js",
    nextjs: "Next.js",
    "next.js": "Next.js",
    "next js": "Next.js",
    nest: "NestJS",
    nestjs: "NestJS",
    "nest.js": "NestJS",
    tailwind: "Tailwind CSS",
    tailwindcss: "Tailwind CSS",
    "tailwind css": "Tailwind CSS",
    mui: "Material UI",
    materialui: "Material UI",
    "material ui": "Material UI",

    // APIs
    "rest api": "REST API",
    "rest apis": "REST API",
    restful: "REST API",
    "restful api": "REST API",
    "restful apis": "REST API",
    "restful services": "REST API",
    api: "API",
    apis: "API",
    graphql: "GraphQL",
    socketio: "Socket.io",
    "socket.io": "Socket.io",

    // Databases
    mongo: "MongoDB",
    mongodb: "MongoDB",
    postgres: "PostgreSQL",
    postgresql: "PostgreSQL",
    oracle: "Oracle DB",
    "oracle db": "Oracle DB",

    // Backend frameworks & languages
    spring: "Spring",
    "spring framework": "Spring",
    springboot: "Spring Boot",
    "spring boot": "Spring Boot",
    c: "C",
    "c language": "C",
    "c programming": "C",
    "embedded c": "C",
    "c++": "C++",
    cpp: "C++",
    "c#": "C#",
    csharp: "C#",
    go: "Go",
    golang: "Go",
    "go language": "Go",
    "go programming": "Go",
    r: "R",
    "r language": "R",
    "r programming": "R",
    "r studio": "R",

    // Cloud & DevOps
    aws: "AWS",
    azure: "Azure",
    gcp: "Google Cloud",
    "google cloud": "Google Cloud",
    k8s: "Kubernetes",
    kubernetes: "Kubernetes",
    "ci/cd": "CI/CD",
    "ci-cd": "CI/CD",
    cicd: "CI/CD",
    "continuous integration": "CI/CD",
    "continuous deployment": "CI/CD",

    // Design / Data / Core CS
    uiux: "UI/UX",
    "ui/ux": "UI/UX",
    responsive: "Responsive Design",
    "responsive design": "Responsive Design",
    nlp: "NLP",
    "natural language processing": "NLP",
    agile: "Agile",
    "agile methodologies": "Agile",
    seo: "SEO",
    "search engine optimization": "SEO",
    scikit: "Scikit-learn",
    sklearn: "Scikit-learn",
    "scikit-learn": "Scikit-learn",
    dsa: "Data Structures and Algorithms",
    oops: "OOP",
    oop: "OOP",
    "operating systems": "Operating Systems",
    "operating system": "Operating Systems",
    "os concepts": "Operating Systems"
};

/**
 * Explicit set of generic / non-concrete CSV requirements that cannot be auto-matched
 * via category implication rules and must be excluded from S2 concrete scoring.
 */
const GENERIC_UNVERIFIABLE_REQUIREMENTS = new Set([
    "server-side programming",
    "databases",
    "database management",
    "database design",
    "api development",
    "frameworks",
    "software frameworks",
    "back-end technologies",
    "backend technologies",
    "web development",
    "basic web development",
    "web development fundamentals",
    "web technologies",
    "web frameworks (django, flask)",
    "frameworks (laravel, symfony)",
    "software development",
    "programming",
    "programming languages",
    "cloud computing",
    "cloud platforms",
    "cloud services",
    "automation",
    "scripting",
    "networking",
    "devops",
    "devops practices",
    "devops tools",
    "build automation",
    "build tools",
    "version control",
    "algorithms",
    "data structures",
    "data analysis",
    "statistical analysis",
    "data modeling",
    "data modeling techniques",
    "data visualization",
    "data mining",
    "data cleansing",
    "data warehousing",
    "data processing",
    "data engineering",
    "machine learning algorithms",
    "model deployment",
    "object-oriented programming",
    "learning agility",
    "problem solving",
    "system design",
    "system architecture",
    "software design",
    "debugging",
    "testing",
    "ui/ux design",
    "ui/ux basics",
    "technical expertise"
]);

function stripDelimiters(str) {
    return String(str || "")
        .toLowerCase()
        .trim()
        .replace(/[\s._-]+/g, "");
}

const CANONICAL_BY_LOWER = new Map();
const CANONICAL_BY_STRIPPED = new Map();

function registerAlias(alias, canonicalDisplay) {
    if (!alias || !canonicalDisplay) return;
    const lower = alias.toLowerCase().trim();
    const stripped = stripDelimiters(alias);
    CANONICAL_BY_LOWER.set(lower, canonicalDisplay);
    if (stripped) {
        CANONICAL_BY_STRIPPED.set(stripped, canonicalDisplay);
    }
}

for (const [key, value] of Object.entries(skillsMap)) {
    const lowerKey = key.toLowerCase().trim();
    const override =
        VERIFIED_CANONICAL_OVERRIDES[lowerKey] ||
        VERIFIED_CANONICAL_OVERRIDES[value.toLowerCase().trim()];
    const targetCanonical = override || value;
    registerAlias(key, targetCanonical);
    registerAlias(value, targetCanonical);
}

for (const [alias, canonical] of Object.entries(VERIFIED_CANONICAL_OVERRIDES)) {
    registerAlias(alias, canonical);
}

function resolveCanonicalSkill(rawSkill) {
    if (typeof rawSkill !== "string") return null;
    const trimmed = rawSkill.trim();
    if (!trimmed) return null;

    const lower = trimmed.toLowerCase();
    if (CANONICAL_BY_LOWER.has(lower)) {
        return CANONICAL_BY_LOWER.get(lower);
    }

    const stripped = stripDelimiters(trimmed);
    if (stripped && CANONICAL_BY_STRIPPED.has(stripped)) {
        return CANONICAL_BY_STRIPPED.get(stripped);
    }

    return trimmed;
}

function getCanonicalKey(rawSkill) {
    const resolved = resolveCanonicalSkill(rawSkill);
    return resolved ? resolved.toLowerCase().trim() : null;
}

const EXTRACTABLE_CONCRETE_KEYS = new Set(
    [
        ...Object.values(skillsMap).map((v) => getCanonicalKey(v)),
        "c", "r", "go", "next.js", "ci/cd", "operating systems", "rest api", "chai", "postman"
    ].filter((k) => k && !GENERIC_UNVERIFIABLE_REQUIREMENTS.has(k))
);

function isGenericRequirement(requirement) {
    if (typeof requirement !== "string") return false;
    const lower = requirement.toLowerCase().trim();
    return GENERIC_UNVERIFIABLE_REQUIREMENTS.has(lower);
}

function isExtractableConcreteSkill(requirement) {
    if (typeof requirement !== "string") return false;
    if (isGenericRequirement(requirement)) return false;
    const key = getCanonicalKey(requirement);
    return Boolean(key && EXTRACTABLE_CONCRETE_KEYS.has(key));
}

/**
 * Classifies requirements into concrete verifiable skills (used in Option S2 scoring denominator)
 * vs generic/unverifiable requirements (excluded from scoring, retained in provenance & review warnings).
 *
 * @param {string[]} requiredSkills
 * @returns {Object} Audit summary with verifiableSkills, extractableSkills, unverifiableRequirements, evaluationStatus
 */
function evaluateRequirementAudit(requiredSkills = []) {
    const clean = (requiredSkills || []).filter((r) => typeof r === "string" && r.trim().length > 0);
    const unverifiableRequirements = clean.filter(isGenericRequirement);
    const verifiableSkills = clean.filter((r) => !isGenericRequirement(r));
    const extractableSkills = clean.filter(isExtractableConcreteSkill);

    // Role cannot be reliably evaluated if it contains zero verifiable requirements
    // or zero skills recognized in the deterministic extractor taxonomy
    const canReliablyEvaluate = verifiableSkills.length > 0 && extractableSkills.length > 0;
    const needsDataReview = unverifiableRequirements.length > 0 || !canReliablyEvaluate;

    let evaluationStatus = "COMPLETE_EVALUATION";
    if (clean.length > 0 && !canReliablyEvaluate) {
        evaluationStatus = "NEEDS_REVIEW";
    } else if (unverifiableRequirements.length > 0) {
        evaluationStatus = "PARTIAL_EVALUATION";
    }

    return {
        verifiableSkills,
        extractableSkills,
        unverifiableRequirements,
        needsDataReview,
        canReliablyEvaluate,
        evaluationStatus
    };
}

function buildCandidateSkillIndex(resumeSkills = []) {
    const canonicalKeys = new Set();
    const strippedKeys = new Set();

    for (const s of (resumeSkills || [])) {
        const key = getCanonicalKey(s);
        if (key) {
            canonicalKeys.add(key);
            const stripped = stripDelimiters(key);
            if (stripped) {
                strippedKeys.add(stripped);
            }
        }
    }

    return { canonicalKeys, strippedKeys };
}

function doesCandidateSatisfyTarget(targetSkill, candidateIndex) {
    const key = getCanonicalKey(targetSkill);
    if (!key) return false;

    const { canonicalKeys, strippedKeys } = candidateIndex;

    if (canonicalKeys.has(key)) {
        return true;
    }

    const strippedTarget = stripDelimiters(key);
    if (strippedTarget && strippedKeys.has(strippedTarget)) {
        return true;
    }

    return false;
}

module.exports = {
    resolveCanonicalSkill,
    getCanonicalKey,
    isGenericRequirement,
    isExtractableConcreteSkill,
    evaluateRequirementAudit,
    buildCandidateSkillIndex,
    doesCandidateSatisfyTarget,
    GENERIC_UNVERIFIABLE_REQUIREMENTS,
    EXTRACTABLE_CONCRETE_KEYS,
    VERIFIED_CANONICAL_OVERRIDES
};
