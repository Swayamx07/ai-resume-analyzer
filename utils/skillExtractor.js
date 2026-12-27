const skillsMap = require("../data/skillsMap");

/**
 * Contextual matchers for ambiguous acronyms and short words.
 * Prevents false positives from common English prose (e.g. "go to", "next project",
 * "international", "api" duplicated inside "REST API", or bare "ui"/"ai"/"ml"/"cn").
 */
const CONTEXTUAL_PATTERNS = [
    // C Programming Language (strict boundary: never match Objective-C, USB-C, C++, C#, C-DAC, Option C, Grade C)
    {
        skill: "C",
        pattern: /(?:\b(?:ansi\s+c|embedded\s+c|c\s+(?:language|programming|developer|compiler))\b|(?<![a-z0-9-])\b(?:c\s*[\/,]\s*c\+\+|c\+\+\s*[\/,]\s*c)(?![a-zA-Z0-9+#])|(?<![a-z0-9-])(?<!\b(?:option|grade|vitamin|series|part|appendix|section)\s)\bc\s*[\/,]\s*(?:c#|java|python|rust|go|sql)\b|(?:c\+\+|java|python|rust|go)\s*[\/,]\s*(?<!\b(?:option|grade|vitamin|series|part|appendix|section)\s)\bc\b(?=$|\s|,|;|\.|\))(?![\s-]?dac|\+\+|#)|(?<![a-z0-9-])\b(?:languages?|skills?|technologies?|proficient\s+in)\s*:[^.\n]*(?<![a-z0-9-])(?<!\b(?:option|grade|vitamin|series|part|appendix|section)\s)\b(c)\b(?![\s-]?dac|\+\+|#))/i
    },
    // R Programming Language (never match R&D, Mr., HR)
    {
        skill: "R",
        pattern: /(?:\b(?:r\s+(?:programming|language|script|developer)|rstudio|r\s+studio)\b|(?<![a-z0-9&-])\br\s*[\/,]\s*(?:python|sas|matlab|spss)\b|(?<![a-z0-9&-])\b(?:python|sas|matlab|spss)\s*[\/,]\s*r(?=$|\s|,|;|\.|\))(?![a-z0-9&])|(?<![a-z0-9&-])\b(?:languages?|skills?)\s*:[^.\n]*(?<![a-z0-9&-])\b(r)\b(?!\s*&|\s*-))/i
    },
    // Go / Golang (reject bare English 'go')
    {
        skill: "Go",
        pattern: /(?:\b(?:golang|go\s+(?:language|lang|programming|developer|backend|microservices?))\b|\b(?:go\s*[\/,]\s*(?:python|rust|c\+\+|java|typescript)|(?:python|rust|c\+\+|java|typescript)\s*[\/,]\s*go)\b|(?:\b(?:languages?|skills?|technologies?)\s*:[^.\n]*(?:,\s*|\|\s*)(go)(?=\s*(?:,|\||$))))/i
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
    // Generic API only when NOT simply part of "REST API" / "RESTful API"
    {
        skill: "API",
        pattern: /(?<!\brest(?:ful)?\s)(?:\b(?:api\s+(?:design|development|gateway|integration|integrations|architecture|endpoints?)|web\s+apis?)\b|\b(?:skills?|backend|technologies?)\s*:[^.\n]*\bapis?\b)/i
    },
    // Chai Assertion Library
    {
        skill: "Chai",
        pattern: /(?:\b(?:chai\s*(?:assertion|assertions|library|framework)|mocha\s*[\/,&]\s*chai|chai\s*[\/,&]\s*mocha|test(?:ing)?\s+with\s+chai)\b|\b(?:testing|unit\s+tests?|test\s+frameworks?)\s*:[^.\n]*\b(chai)\b)/i
    },
    // Postman API Platform
    {
        skill: "Postman",
        pattern: /(?:\b(?:postman\s*(?:api|apis|tool|tools|collection|collections|workspace|client|testing)|api\s*(?:testing|development)\s*(?:with|in|using)?\s*postman|swagger\s*[\/,]\s*postman|postman\s*[\/,]\s*swagger)\b|\b(?:tools?|api\s*tools?|technologies?)\s*:[^.\n]*\b(postman)\b)/i
    },
    // UI Design (avoid matching URLs or unrelated short abbreviations; UI/UX has its own entry)
    {
        skill: "UI Design",
        pattern: /(?:\b(?:ui\s+design|ui\s+development|user\s+interface(?:\s+design)?)\b|\b(?:skills?|design|frontend)\s*:[^.\n]*\bui\b)/i
    },
    // UX Design
    {
        skill: "UX Design",
        pattern: /(?:\b(?:ux\s+design|ux\s+research|user\s+experience(?:\s+design)?)\b|\b(?:skills?|design|frontend)\s*:[^.\n]*\bux\b)/i
    },
    // Computer Networks (guard bare 'cn')
    {
        skill: "Computer Networks",
        pattern: /(?:\bcomputer\s+networks?\b|\b(?:subjects?|coursework|core|skills?)\s*:[^.\n]*\bcn\b)/i
    },
    // Artificial Intelligence (guard bare 'ai' so filenames like ai-resume don't false-trigger)
    {
        skill: "Artificial Intelligence",
        pattern: /(?:\b(?:artificial\s+intelligence|generative\s+ai|gen\s*ai|ai\s*[\/,&]\s*ml|ml\s*[\/,&]\s*ai)\b|\b(?:skills?|technologies?|focus|domains?)\s*:[^.\n]*\bai\b)/i
    },
    // Machine Learning (guard bare 'ml')
    {
        skill: "Machine Learning",
        pattern: /(?:\b(?:machine\s+learning|ml\s+(?:engineer|engineering|models?|pipelines?)|ai\s*[\/,&]\s*ml|ml\s*[\/,&]\s*ai)\b|\b(?:skills?|technologies?|focus|domains?)\s*:[^.\n]*\bml\b)/i
    }
];

// Keys explicitly guarded via CONTEXTUAL_PATTERNS
const GUARDED_KEYS = new Set([
    "c", "r", "go", "next", "cd", "ci", "os", "rest", "chai", "postman",
    "api", "apis", "ui", "ux", "cn", "ai", "ml", "artificial intelligence", "machine learning"
]);

function extractSkillsFromText(text) {
    if (!text || typeof text !== "string") {
        return [];
    }

    const detected = new Set();

    // 1. Run contextual matchers against raw text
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

    // 3. Scan dictionary skills (skipping guarded keys)
    for (const key in skillsMap) {
        const lowerKey = key.toLowerCase();
        if (GUARDED_KEYS.has(lowerKey)) {
            continue;
        }

        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(
            `(^|\\s|,|-|\\/|\\()${escapedKey}(\\s|,|\\.|-|\\/|\\)|$)`,
            "i"
        );

        if (regex.test(normalized)) {
            detected.add(skillsMap[key]);
        }
    }

    return Array.from(detected);
}

module.exports = extractSkillsFromText;
