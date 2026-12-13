const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const recommendJobs = require("../utils/recommendJobs");
const Resume = require("../models/Resume");
const JobRole = require("../models/JobRole");

router.get("/", async (req, res) => {
    try {
        const roles = await JobRole.find()
            .select(
                "roleKey title displayTitle sourceRows requiredSkills verifiableSkillCount unverifiableRequirements needsDataReview canReliablyEvaluate"
            )
            .sort({ displayTitle: 1, title: 1 })
            .lean();

        const formatted = roles.map((r) => ({
            _id: r._id,
            roleKey: r.roleKey,
            title: r.displayTitle || r.title,
            displayTitle: r.displayTitle || r.title,
            sourceRows: r.sourceRows || [],
            skillCount: Array.isArray(r.requiredSkills) ? r.requiredSkills.length : 0,
            verifiableSkillCount: r.verifiableSkillCount || 0,
            unverifiableCount: Array.isArray(r.unverifiableRequirements) ? r.unverifiableRequirements.length : 0,
            needsDataReview: Boolean(r.needsDataReview),
            canReliablyEvaluate: r.canReliablyEvaluate !== false
        }));

        res.json(formatted);
    } catch (err) {
        res.status(500).json({ message: "Failed to fetch roles" });
    }
});

router.get("/by-key/:roleKey", async (req, res) => {
    try {
        const roleKey = String(req.params.roleKey || "").trim().toLowerCase();
        if (!roleKey || roleKey.length > 120) {
            return res.status(400).json({ message: "Invalid role key" });
        }
        const role = await JobRole.findOne({ roleKey }).lean();
        if (!role) {
            return res.status(404).json({ message: "Role not found" });
        }
        return res.json(role);
    } catch (err) {
        return res.status(500).json({ message: "Failed to fetch role details" });
    }
});

router.get("/recommend", protect, async (req, res) => {
    try {
        const userId = req.user && (req.user._id || req.user);
        if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const latestResume = await Resume.findOne({ user: userId })
            .sort({ createdAt: -1 });

        if (!latestResume || !latestResume.detectedSkills || latestResume.detectedSkills.length === 0) {
            return res.json([]);
        }

        const jobs = await recommendJobs(latestResume.detectedSkills);
        return res.json(jobs);

    } catch (error) {
        console.error("Job recommendation error:", error.message);
        return res.status(500).json({ message: "Failed to recommend jobs" });
    }
});

module.exports = router;
