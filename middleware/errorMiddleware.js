const logger = require("../utils/logger");

class AppError extends Error {
    constructor(message, status = 500, code = "INTERNAL_ERROR") {
        super(message);
        this.name = "AppError";
        this.status = status;
        this.code = code;
    }
}

function notFoundHandler(req, res) {
    return res.status(404).json({
        message: "Route not found",
        code: "NOT_FOUND",
        requestId: req.requestId
    });
}

function errorHandler(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    let status = err?.status || err?.statusCode || 500;
    let code = err?.code || "INTERNAL_ERROR";
    let message = err?.message || "Internal server error";

    if (err?.type === "entity.too.large") {
        status = 413;
        code = "PAYLOAD_TOO_LARGE";
        message = "Request payload exceeds size limit";
    } else if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        status = 400;
        code = "INVALID_JSON";
        message = "Malformed JSON request body";
    } else if (message === "Not allowed by CORS") {
        status = 403;
        code = "CORS_FORBIDDEN";
    }

    if (status >= 500) {
        logger.error("unhandled_server_error", {
            requestId: req.requestId,
            status,
            code,
            message
        });
        message = "Internal server error";
    }

    return res.status(status).json({
        message,
        code,
        ...(req.requestId ? { requestId: req.requestId } : {})
    });
}

module.exports = {
    AppError,
    notFoundHandler,
    errorHandler
};
