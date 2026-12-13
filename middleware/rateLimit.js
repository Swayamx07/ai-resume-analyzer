function createRateLimiter({ windowMs = 60_000, max = 60, keyGenerator, message = "Too many requests, please try again later." } = {}) {
    const hits = new Map();

    // Periodic prune to avoid unbounded memory growth on long-running processes
    const pruneInterval = setInterval(() => {
        const now = Date.now();
        for (const [k, entry] of hits.entries()) {
            if (entry.resetAt <= now) {
                hits.delete(k);
            }
        }
    }, Math.max(windowMs, 30_000));
    if (typeof pruneInterval.unref === "function") pruneInterval.unref();

    const middleware = (req, res, next) => {
        if (process.env.DISABLE_RATE_LIMIT === "1") {
            return next();
        }

        const now = Date.now();
        const key = typeof keyGenerator === "function"
            ? keyGenerator(req)
            : `${req.ip || req.socket?.remoteAddress || "unknown"}:${req.baseUrl || ""}`;

        let entry = hits.get(key);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count++;
        const remaining = Math.max(0, max - entry.count);
        const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

        res.setHeader("RateLimit-Limit", String(max));
        res.setHeader("RateLimit-Remaining", String(remaining));
        res.setHeader("RateLimit-Reset", String(retryAfterSeconds));

        if (entry.count > max) {
            res.setHeader("Retry-After", String(retryAfterSeconds));
            return res.status(429).json({
                message,
                code: "RATE_LIMIT_EXCEEDED",
                retryAfterSeconds
            });
        }

        return next();
    };

    middleware.reset = () => hits.clear();
    return middleware;
}

module.exports = {
    createRateLimiter
};
