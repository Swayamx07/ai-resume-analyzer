const mongoose = require("mongoose");
const savedJobService = require("../services/savedJobService");

function getAuthenticatedUserId(req) {
    const rawId = req.user && (req.user._id || req.user);
    if (!rawId || !mongoose.Types.ObjectId.isValid(String(rawId))) {
        return null;
    }
    return rawId;
}

exports.saveJob = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const outcome = await savedJobService.saveJobForUser(userId, req.body);
        return res.status(outcome.status).json(outcome.body);
    } catch (err) {
        console.error("Save job error:", err.message);
        return res.status(500).json({ message: "Failed to save job" });
    }
};

exports.listSavedJobs = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const page = req.query.page ? Number.parseInt(String(req.query.page), 10) : null;
        const limit = req.query.limit ? Number.parseInt(String(req.query.limit), 10) : (page ? 20 : null);
        if ((page !== null && (!Number.isInteger(page) || page < 1)) ||
            (limit !== null && (!Number.isInteger(limit) || limit < 1))) {
            return res.status(400).json({ message: "Invalid pagination parameters" });
        }

        const jobs = await savedJobService.listSavedJobsForUser(userId, { page, limit });
        return res.json(jobs);
    } catch (err) {
        console.error("Get saved jobs error:", err.message);
        return res.status(500).json({ message: "Failed to fetch saved jobs" });
    }
};

exports.removeSavedJob = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid job ID format" });
        }

        const outcome = await savedJobService.removeSavedJobForUser(id, userId);
        return res.status(outcome.status).json(outcome.body);
    } catch (err) {
        console.error("Delete saved job error:", err.message);
        return res.status(500).json({ message: "Failed to remove saved job" });
    }
};
