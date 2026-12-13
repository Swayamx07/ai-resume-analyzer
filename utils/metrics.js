const metricsState = {
    requestsTotal: 0,
    requestErrors4xx: 0,
    requestErrors5xx: 0,
    dbErrors: 0,
    pdf: {
        count: 0,
        errorCount: 0,
        totalMs: 0,
        maxMs: 0
    },
    gemini: {
        count: 0,
        successCount: 0,
        errorCount: 0,
        timeoutCount: 0,
        totalMs: 0,
        maxMs: 0
    }
};

function recordHttpStatus(status) {
    metricsState.requestsTotal++;
    if (status >= 500) metricsState.requestErrors5xx++;
    else if (status >= 400) metricsState.requestErrors4xx++;
}

function recordPdfTiming(durationMs, ok = true) {
    metricsState.pdf.count++;
    if (!ok) metricsState.pdf.errorCount++;
    metricsState.pdf.totalMs += durationMs;
    if (durationMs > metricsState.pdf.maxMs) metricsState.pdf.maxMs = durationMs;
}

function recordGeminiTiming(durationMs, { ok = true, isTimeout = false } = {}) {
    metricsState.gemini.count++;
    if (ok) metricsState.gemini.successCount++;
    else metricsState.gemini.errorCount++;
    if (isTimeout) metricsState.gemini.timeoutCount++;
    metricsState.gemini.totalMs += durationMs;
    if (durationMs > metricsState.gemini.maxMs) metricsState.gemini.maxMs = durationMs;
}

function recordDbError() {
    metricsState.dbErrors++;
}

function getSnapshot() {
    return {
        requestsTotal: metricsState.requestsTotal,
        requestErrors4xx: metricsState.requestErrors4xx,
        requestErrors5xx: metricsState.requestErrors5xx,
        dbErrors: metricsState.dbErrors,
        pdf: {
            ...metricsState.pdf,
            avgMs: metricsState.pdf.count > 0 ? Math.round(metricsState.pdf.totalMs / metricsState.pdf.count) : 0
        },
        gemini: {
            ...metricsState.gemini,
            avgMs: metricsState.gemini.count > 0 ? Math.round(metricsState.gemini.totalMs / metricsState.gemini.count) : 0
        }
    };
}

function resetMetrics() {
    metricsState.requestsTotal = 0;
    metricsState.requestErrors4xx = 0;
    metricsState.requestErrors5xx = 0;
    metricsState.dbErrors = 0;
    metricsState.pdf = { count: 0, errorCount: 0, totalMs: 0, maxMs: 0 };
    metricsState.gemini = { count: 0, successCount: 0, errorCount: 0, timeoutCount: 0, totalMs: 0, maxMs: 0 };
}

module.exports = {
    recordHttpStatus,
    recordPdfTiming,
    recordGeminiTiming,
    recordDbError,
    getSnapshot,
    resetMetrics
};
