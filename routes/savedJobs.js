const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const SavedJob = require("../models/SavedJob");


// SAVE JOB
router.post("/", protect, async (req, res) => {
    try {
        const { title, company, location, link } = req.body;
        const userId = req.user._id || req.user;

        const exists = await SavedJob.findOne({
            user: userId,
            link
        });

        if (exists) {
            return res.json({ msg: "Already saved", message: "Already saved" });
        }

        const job = await SavedJob.create({
            user: userId,
            title,
            company,
            location,
            link
        });

        res.json(job);
    } catch (err) {
        console.error("Save job error:", err);
        res.status(500).json({ message: "Failed to save job" });
    }
});


// GET SAVED JOBS
router.get("/", protect, async (req, res) => {
    try {
        const userId = req.user._id || req.user;
        const jobs = await SavedJob.find({ user: userId })
            .sort({ createdAt: -1 });

        res.json(jobs);
    } catch (err) {
        console.error("Get saved jobs error:", err);
        res.status(500).json({ message: "Failed to fetch saved jobs" });
    }
});


// DELETE (UNSAVE)
router.delete("/:id", protect, async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid job ID format" });
        }

        const userId = req.user._id || req.user;
        const deletedJob = await SavedJob.findOneAndDelete({
            _id: id,
            user: userId
        });

        if (!deletedJob) {
            return res.status(404).json({ message: "Saved job not found or unauthorized" });
        }

        res.json({ message: "Removed", msg: "Removed" });
    } catch (err) {
        console.error("Delete saved job error:", err);
        res.status(500).json({ message: "Failed to remove saved job" });
    }
});

module.exports = router;