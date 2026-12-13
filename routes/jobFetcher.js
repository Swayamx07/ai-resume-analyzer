const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const Resume = require("../models/Resume");
const axios = require("axios");

router.get("/real", protect, async (req, res) => {
    try {
        const userId = req.user && (req.user._id || req.user);
        if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const latest = await Resume.findOne({ user: userId })
            .sort({ createdAt: -1 })
            .lean();

        if (!latest || !Array.isArray(latest.detectedSkills) || latest.detectedSkills.length === 0) {
            return res.json({ jobs: [] });
        }

        const appId = typeof process.env.ADZUNA_ID === "string" ? process.env.ADZUNA_ID.trim() : "";
        const appKey = typeof process.env.ADZUNA_KEY === "string" ? process.env.ADZUNA_KEY.trim() : "";
        if (!appId || !appKey) {
            return res.status(503).json({ message: "External job search provider is not configured" });
        }

        const skills = latest.detectedSkills
            .filter((s) => typeof s === "string" && s.trim())
            .slice(0, 3)
            .join(" ");

        if (!skills) {
            return res.json({ jobs: [] });
        }

        const location = "India";
        const response = await axios.get("https://api.adzuna.com/v1/api/jobs/in/search/1", {
            params: {
                app_id: appId,
                app_key: appKey,
                what: skills,
                where: location
            },
            timeout: 8000
        });

        const rawResults = Array.isArray(response?.data?.results) ? response.data.results : [];
        const jobs = rawResults.map((job) => ({
            title: typeof job?.title === "string" ? job.title : "Untitled Role",
            company: typeof job?.company?.display_name === "string" ? job.company.display_name : "Unknown Company",
            location: typeof job?.location?.display_name === "string" ? job.location.display_name : location,
            link: typeof job?.redirect_url === "string" ? job.redirect_url : ""
        }));

        return res.json({ jobs });
    } catch (err) {
        const status = err?.response?.status || "unknown";
        console.error(`External job fetch failed (status=${status}):`, err.message);
        return res.status(502).json({ message: "Job Fetch Failed" });
    }
});

module.exports = router;
