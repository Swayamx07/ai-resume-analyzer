const SavedJob = require("../models/SavedJob");

async function findByUserAndLink(userId, link) {
    return SavedJob.findOne({ user: userId, link }).lean();
}

async function createSavedJob(data) {
    return SavedJob.create(data);
}

async function listByUser(userId, options = {}) {
    const { page, limit } = options;
    const query = SavedJob.find({ user: userId }).sort({ createdAt: -1 });

    if (Number.isInteger(page) && page > 0 && Number.isInteger(limit) && limit > 0) {
        const safeLimit = Math.min(limit, 100);
        const skip = (page - 1) * safeLimit;
        const [items, total] = await Promise.all([
            query.skip(skip).limit(safeLimit).lean(),
            SavedJob.countDocuments({ user: userId })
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

async function deleteByIdForUser(id, userId) {
    return SavedJob.findOneAndDelete({ _id: id, user: userId });
}

module.exports = {
    findByUserAndLink,
    createSavedJob,
    listByUser,
    deleteByIdForUser
};
