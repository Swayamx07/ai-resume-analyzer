const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const SavedJob = require("../models/SavedJob");

function getAuthenticatedUserId(req) {
    const rawId = req.user && (req.user._id || req.user);
    if (!rawId || !mongoose.Types.ObjectId.isValid(String(rawId))) {
        return null;
    }
    return rawId;
}

function isValidHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

// SAVE JOB
router.post("/", protect, async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { title, company = "", location = "", link } = req.body || {};

        if (typeof title !== "string" || !title.trim() || title.trim().length > 200) {
            return res.status(400).json({ message: "Valid job title is required" });
        }
        if (typeof company !== "string" || company.length > 200) {
            return res.status(400).json({ message: "Invalid company format" });
        }
        if (typeof location !== "string" || location.length > 200) {
            return res.status(400).json({ message: "Invalid location format" });
        }
        if (typeof link !== "string" || link.trim().length > 1000 || !isValidHttpUrl(link)) {
            return res.status(400).json({ message: "Valid http/https job link is required" });
        }

        const normalizedLink = link.trim();
        const exists = await SavedJob.findOne({
            user: userId,
            link: normalizedLink
        });

        if (exists) {
            return res.json({ msg: "Already saved", message: "Already saved" });
        }

        const job = await SavedJob.create({
            user: userId,
            title: title.trim(),
            company: company.trim(),
            location: location.trim(),
            link: normalizedLink
        });

        return res.status(201).json(job);
    } catch (err) {
        console.error("Save job error:", err.message);
        return res.status(500).json({ message: "Failed to save job" });
    }
});

// GET SAVED JOBS
router.get("/", protect, async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const jobs = await SavedJob.find({ user: userId })
            .sort({ createdAt: -1 });

        return res.json(jobs);
    } catch (err) {
        console.error("Get saved jobs error:", err.message);
        return res.status(500).json({ message: "Failed to fetch saved jobs" });
    }
});

// DELETE (UNSAVE)
router.delete("/:id", protect, async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid job ID format" });
        }

        const deletedJob = await SavedJob.findOneAndDelete({
            _id: id,
            user: userId
        });

        if (!deletedJob) {
            return res.status(404).json({ message: "Saved job not found or unauthorized" });
        }

        return res.json({ message: "Removed", msg: "Removed" });
    } catch (err) {
        console.error("Delete saved job error:", err.message);
        return res.status(500).json({ message: "Failed to remove saved job" });
    }
});

module.exports = router;
