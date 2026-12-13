const express = require("express");
const mongoose = require("mongoose");
const Resume = require("../models/Resume");
const protect = require("../middleware/authMiddleware");
const recommendJobs = require("../utils/recommendJobs");

const router = express.Router();

router.get("/", protect, async (req, res) => {
    try {
        const userId = req.user && (req.user._id || req.user);
        if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const latestResume = await Resume.findOne({ user: userId })
            .sort({ createdAt: -1 })
            .lean();

        if (!latestResume || !Array.isArray(latestResume.detectedSkills) || latestResume.detectedSkills.length === 0) {
            return res.json([]);
        }

        const jobs = await recommendJobs(latestResume.detectedSkills);
        return res.json(jobs);
    } catch (err) {
        console.error("Recommendation route error:", err.message);
        return res.status(500).json({ message: "Failed to fetch job recommendations" });
    }
});

module.exports = router;
