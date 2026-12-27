const Resume = require("../models/Resume");

async function createAnalysisRecord(data) {
    return Resume.create(data);
}

async function findByUserId(userId, options = {}) {
    const { page, limit, summary = false } = options;
    const query = Resume.find({ user: userId }).sort({ createdAt: -1 });

    if (summary) {
        query.select("-sectionDetails -recommendedJobs");
    }

    if (Number.isInteger(page) && page > 0 && Number.isInteger(limit) && limit > 0) {
        const safeLimit = Math.min(limit, 100);
        const skip = (page - 1) * safeLimit;
        const [items, total] = await Promise.all([
            query.skip(skip).limit(safeLimit).lean(),
            Resume.countDocuments({ user: userId })
        ]);
        return {
            items,
            page,
            limit: safeLimit,
            total,
            totalPages: Math.max(1, Math.ceil(total / safeLimit))
        };
    }

    return query.lean();
}

async function findByIdForUser(resumeId, userId) {
    return Resume.findOne({ _id: resumeId, user: userId }).lean();
}

async function findLatestSkillsByUserId(userId) {
    const latest = await Resume.findOne({ user: userId })
        .select("detectedSkills createdAt")
        .sort({ createdAt: -1 })
        .lean();
    return latest && Array.isArray(latest.detectedSkills) ? latest.detectedSkills : [];
}

async function updateCoachingForUser(resumeId, userId, updatePayload) {
    const setFields = updatePayload && typeof updatePayload === "object" && "aiFeedback" in updatePayload
        ? updatePayload
        : { aiFeedback: updatePayload };

    return Resume.findOneAndUpdate(
        { _id: resumeId, user: userId },
        { $set: setFields },
        { returnDocument: "after" }
    ).lean();
}

module.exports = {
    createAnalysisRecord,
    findByUserId,
    findByIdForUser,
    findLatestSkillsByUserId,
    updateCoachingForUser
};
