require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const connectDB = require("./config/db");
const requestContext = require("./middleware/requestContext");
const { createRateLimiter } = require("./middleware/rateLimit");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const jobRoutes = require("./routes/jobRoutes");
const recommendationRoutes = require("./routes/recommendationRoutes");
const jobFetcher = require("./routes/jobFetcher");
const savedJobsRoutes = require("./routes/savedJobs");
const healthRoutes = require("./routes/healthRoutes");
const docsRoutes = require("./routes/docsRoutes");
const createResumeRouter = require("./routes/resumeRoutes");

function resolveAllowedOrigins() {
    const devOrigins = [
        "http://localhost:5173",
        "http://localhost:4173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:4173"
    ];
    const productionOrigins = (process.env.CORS_ORIGIN || "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);
    if (process.env.NODE_ENV === "production" && productionOrigins.length === 0) {
        console.warn("CORS configuration warning: NODE_ENV=production without CORS_ORIGIN; browser requests will be rejected.");
    }
    return process.env.NODE_ENV === "production" ? productionOrigins : devOrigins;
}

function createApp(options = {}) {
    connectDB.attachDbListeners();
    const app = express();
    const trustProxy = process.env.TRUST_PROXY === "1" || process.env.NODE_ENV === "production";
    app.set("trust proxy", trustProxy ? 1 : false);
    const allowedOrigins = Array.isArray(options.allowedOrigins)
        ? options.allowedOrigins
        : resolveAllowedOrigins();

    app.use(helmet());
    app.use(requestContext);

    app.use(
        cors({
            origin(origin, callback) {
                if (!origin || allowedOrigins.includes(origin)) {
                    callback(null, true);
                    return;
                }
                callback(new Error("Not allowed by CORS"));
            },
            credentials: true
        })
    );

    app.use(express.json({ limit: options.jsonLimit || "256kb" }));
    app.use(express.urlencoded({ extended: false, limit: options.jsonLimit || "256kb" }));

    const rateConfig = options.rateLimits || {};
    const apiLimiter = createRateLimiter({
        windowMs: rateConfig.api?.windowMs ?? 60_000,
        max: rateConfig.api?.max ?? 120,
        message: "Too many API requests, please slow down."
    });
    const authLimiter = createRateLimiter({
        windowMs: rateConfig.auth?.windowMs ?? 15 * 60_000,
        max: rateConfig.auth?.max ?? 25,
        message: "Too many authentication attempts, please try again later."
    });
    const analyzeLimiter = createRateLimiter({
        windowMs: rateConfig.analyze?.windowMs ?? 15 * 60_000,
        max: rateConfig.analyze?.max ?? 30,
        message: "Too many resume analysis requests, please try again later."
    });

    app.use("/api", apiLimiter);
    app.use("/api", healthRoutes);
    app.use("/api/docs", docsRoutes);
    app.use("/api/auth", authLimiter, authRoutes);
    app.use("/api/saved-jobs", savedJobsRoutes);
    app.use("/api/jobs", jobRoutes);
    app.use("/api/jobs", jobFetcher);
    app.use("/api/recommendations", recommendationRoutes);
    app.use("/api", createResumeRouter({ analyzeLimiter }));

    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

const app = createApp();
app.createApp = createApp;

if (process.env.NODE_ENV !== "test" && require.main === module) {
    connectDB();
    const PORT = process.env.PORT || 4000;
    app.listen(PORT, (err) => {
        if (err) {
            console.error(`Failed to bind port ${PORT} (${err.code || "LISTEN_ERROR"}): ${err.message}`);
            process.exit(1);
        }
        console.log(`🚀 Server running on port ${PORT}`);
    });
}

module.exports = app;
