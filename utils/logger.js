const SENSITIVE_KEY_PATTERN = /^(password|token|jwt|secret|apikey|api_key|authorization|cookie|resumeText|rawText|aiFeedback|sanitizedPrompt|sanitizedDocument|sanitizedExperienceHighlights|sanitizedProjectHighlights|promptMessages|fullPrompt)$/i;

function redactValue(key, value, depth = 0) {
    if (depth > 4) return "[MAX_DEPTH]";
    if (key && SENSITIVE_KEY_PATTERN.test(String(key))) {
        return "[REDACTED]";
    }
    if (typeof value === "string") {
        return value
            .replace(/gsk_[0-9A-Za-z_-]{10,}/g, "[REDACTED]")
            .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]")
            .replace(/(Bearer\s+)\S+/gi, "$1[REDACTED]")
            .replace(/([?&](?:key|api_key|app_key|app_id)=)[^&\s"']+/gi, "$1[REDACTED]");
    }
    if (Array.isArray(value)) {
        return value.slice(0, 20).map((item) => redactValue("", item, depth + 1));
    }
    if (value && typeof value === "object" && !(value instanceof Date)) {
        const clean = {};
        for (const [k, v] of Object.entries(value)) {
            clean[k] = redactValue(k, v, depth + 1);
        }
        return clean;
    }
    return value;
}

function logEvent(level, event, meta = {}) {
    if (process.env.NODE_ENV === "test" && process.env.ENABLE_TEST_LOGS !== "1") {
        return;
    }
    const payload = {
        timestamp: new Date().toISOString(),
        level,
        event,
        ...redactValue("", meta)
    };
    const line = JSON.stringify(payload);
    if (level === "error") {
        console.error(line);
    } else if (level === "warn") {
        console.warn(line);
    } else {
        console.log(line);
    }
}

module.exports = {
    redactValue,
    info: (event, meta) => logEvent("info", event, meta),
    warn: (event, meta) => logEvent("warn", event, meta),
    error: (event, meta) => logEvent("error", event, meta)
};
