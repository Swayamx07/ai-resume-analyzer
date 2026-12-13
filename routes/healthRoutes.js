const express = require("express");
const mongoose = require("mongoose");
const metrics = require("../utils/metrics");

const router = express.Router();

router.get("/test", (req, res) => {
    res.send("TEST WORKING");
});

router.get("/test-analyze", (req, res) => {
    res.send("Analyze route file is active");
});

router.get("/health", (req, res) => {
    return res.status(200).json({
        status: "ok",
        service: "ai-resume-analyzer-api",
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString()
    });
});

router.get("/ready", async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
            return res.status(503).json({
                status: "not_ready",
                db: "disconnected",
                metrics: metrics.getSnapshot()
            });
        }

        await mongoose.connection.db.admin().ping();
        return res.status(200).json({
            status: "ready",
            db: "connected",
            metrics: metrics.getSnapshot()
        });
    } catch (err) {
        return res.status(503).json({
            status: "not_ready",
            db: "error",
            metrics: metrics.getSnapshot()
        });
    }
});

module.exports = router;
