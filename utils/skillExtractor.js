const skillsMap = require("../data/skillsMap");

/**
 * Contextual matchers for ambiguous acronyms and short words (C, R, Go, Next, CD, OS).
 * Prevents false positives from common English prose (e.g. "go to university", "next project", "section C", "play a cd").
 */
const CONTEXTUAL_PATTERNS = [
    // C Programming Language
    {
        skill: "C",
        pattern: /(?:\b(?:ansi\s+c|embedded\s+c|c\s+(?:language|programming|developer|compiler))\b|\b(?:c\s*[\/,]\s*c\+\+|c\+\+\s*[\/,]\s*c)(?![a-zA-Z0-9])|\b(?:c\s*[\/,]\s*(?:c#|java|python|rust))\b|\b(?:languages?|skills?|technologies?)\s*:[^.\n]*\b(c)\b)/i
    },
    // R Programming Language
    {
        skill: "R",
        pattern: /(?:\b(?:r\s+(?:programming|language|script|studio|developer))\b|\b(?:r\s*[\/,]\s*(?:python|sas|matlab|spss)|(?:python|sas|matlab|spss)\s*[\/,]\s*r)\b|\b(?:languages?|skills?)\s*:[^.\n]*\b(r)\b)/i
    },
    // Go / Golang
    {
        skill: "Go",
        pattern: /(?:\b(?:golang|go\s+(?:language|lang|programming|developer|backend|microservices?))\b|\b(?:go\s*[\/,]\s*(?:python|rust|c\+\+|java)|(?:python|rust|c\+\+|java)\s*[\/,]\s*go)\b)/i
    },
    // Next.js (reject bare English 'next')
    {
        skill: "Next.js",
        pattern: /\b(?:next\.?js|nextjs|next\s+js)\b/i
    },
    // CI/CD (reject bare English 'cd' or 'ci')
    {
        skill: "CI/CD",
        pattern: /\b(?:ci\s*[\/-]\s*cd|cicd|continuous\s+integration|continuous\s+(?:delivery|deployment)|cd\s+pipelines?|ci\s+pipelines?)\b/i
    },
    // OS (Operating Systems)
    {
        skill: "Operating Systems",
        pattern: /\b(?:operating\s+systems?|os\s+(?:concepts|fundamentals|internals)|(?:linux|windows|unix|mac)\s+os)\b/i
    },
    // REST API (reject bare English 'take a rest', 'rest of')
    {
        skill: "REST API",
        pattern: /(?:\b(?:rest(?:ful)?\s*(?:api|apis|web\s+services?|endpoints?|architecture|services?)|restful)\b|\b(?:rest\s*[\/,]\s*(?:graphql|soap|grpc)|(?:graphql|soap|grpc)\s*[\/,]\s*rest)\b|\b(?:apis?|web\s+services?)\s*:[^.\n]*\b(rest)\b)/i
    },
    // Chai Assertion Library (reject bare 'cup of chai')
    {
        skill: "Chai",
        pattern: /(?:\b(?:chai\s*(?:assertion|assertions|library|framework)|mocha\s*[\/,&]\s*chai|chai\s*[\/,&]\s*mocha|test(?:ing)?\s+with\s+chai)\b|\b(?:testing|unit\s+tests?|test\s+frameworks?)\s*:[^.\n]*\b(chai)\b)/i
    },
    // Postman API Platform (reject bare 'local postman delivers mail')
    {
        skill: "Postman",
        pattern: /(?:\b(?:postman\s*(?:api|apis|tool|tools|collection|collections|workspace|client|testing)|api\s*(?:testing|development)\s*(?:with|in|using)?\s*postman|swagger\s*[\/,]\s*postman|postman\s*[\/,]\s*swagger)\b|\b(?:tools?|api\s*tools?|technologies?)\s*:[^.\n]*\b(postman)\b)/i
    }
];

// Keys explicitly guarded and matched via CONTEXTUAL_PATTERNS to avoid false positives
const GUARDED_KEYS = new Set(["c", "r", "go", "next", "cd", "ci", "os", "rest", "chai", "postman"]);

function extractSkillsFromText(text) {
    if (!text || typeof text !== "string") {
        return [];
    }

    const detected = new Set();

    // 1. Run contextual matchers for ambiguous skills against raw text
    for (const { skill, pattern } of CONTEXTUAL_PATTERNS) {
        if (pattern.test(text)) {
            detected.add(skill);
        }
    }

    // 2. Normalize text for general dictionary lookup
    const normalized = text
        .toLowerCase()
        .replace(/[\n\r]/g, " ")
        .replace(/[^\w\s.+#-]/g, " ")
        .replace(/\s+/g, " ");

    // 3. Scan dictionary skills (skipping guarded ambiguous keys)
    for (const key in skillsMap) {
        const lowerKey = key.toLowerCase();
        if (GUARDED_KEYS.has(lowerKey)) {
            continue;
        }

        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(
            `(^|\\s|,|\\.|-|\\/|\\()${escapedKey}(\\s|,|\\.|-|\\/|\\)|$)`,
            "i"
        );

        if (regex.test(normalized)) {
            detected.add(skillsMap[key]);
        }
    }

    return Array.from(detected);
}

module.exports = extractSkillsFromText;
