const mongoose = require("mongoose");
const jobService = require("../services/jobService");

function getAuthenticatedUserId(req) {
    const rawId = req.user && (req.user._id || req.user);
    if (!rawId || !mongoose.Types.ObjectId.isValid(String(rawId))) {
        return null;
    }
    return rawId;
}

exports.listRoles = async (req, res) => {
    try {
        const formatted = await jobService.listRoles();
        return res.json(formatted);
    } catch (err) {
        return res.status(500).json({ message: "Failed to fetch roles" });
    }
};

exports.getRoleByKey = async (req, res) => {
    try {
        const roleKey = String(req.params.roleKey || "").trim().toLowerCase();
        if (!roleKey || roleKey.length > 120) {
            return res.status(400).json({ message: "Invalid role key" });
        }
        const role = await jobService.getRoleByKey(roleKey);
        if (!role) {
            return res.status(404).json({ message: "Role not found" });
        }
        return res.json(role);
    } catch (err) {
        return res.status(500).json({ message: "Failed to fetch role details" });
    }
};

exports.recommendForUser = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const limit = req.query.limit ? Number.parseInt(String(req.query.limit), 10) : 6;
        const filters = {
            role: typeof req.query.role === "string" ? req.query.role : undefined,
            skill: typeof req.query.skill === "string" ? req.query.skill : undefined,
            evaluationStatus: typeof req.query.evaluationStatus === "string" ? req.query.evaluationStatus : undefined,
            experience: typeof req.query.experience === "string" ? req.query.experience : undefined,
            location: typeof req.query.location === "string" ? req.query.location : undefined,
            minScore: req.query.minScore !== undefined && req.query.minScore !== "" ? Number(req.query.minScore) : undefined
        };

        const jobs = await jobService.getRecommendationsForUser(userId, { limit, filters });
        return res.json(jobs);
    } catch (error) {
        console.error("Job recommendation error:", error.message);
        return res.status(500).json({ message: "Failed to recommend jobs" });
    }
};

exports.fetchExternalJobs = async (req, res) => {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ message: "Authentication required" });
        }

        const location = typeof req.query.location === "string" ? req.query.location.trim().slice(0, 80) : "";
        const refresh = req.query.refresh === "true" || req.query.refresh === "1";
        const outcome = await jobService.fetchExternalJobsForUser(userId, {
            location,
            bypassCache: refresh
        });
        return res.status(outcome.status).json(outcome.body);
    } catch (err) {
        const status = err?.response?.status || "unknown";
        console.error(`External job fetch failed (status=${status}):`, err.message);
        return res.status(502).json({ message: "Job Fetch Failed" });
    }
};
