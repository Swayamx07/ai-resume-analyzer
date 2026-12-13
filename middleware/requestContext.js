const crypto = require("crypto");
const logger = require("../utils/logger");
const metrics = require("../utils/metrics");

function requestContext(req, res, next) {
    const incomingId = typeof req.headers["x-request-id"] === "string"
        ? req.headers["x-request-id"].replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64)
        : "";
    const requestId = incomingId || crypto.randomUUID();
    const start = Date.now();

    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);

    res.on("finish", () => {
        const durationMs = Date.now() - start;
        metrics.recordHttpStatus(res.statusCode);
        logger.info("http_request", {
            requestId,
            method: req.method,
            path: req.originalUrl ? req.originalUrl.split("?")[0] : req.url,
            status: res.statusCode,
            durationMs
        });
    });

    next();
}

module.exports = requestContext;
