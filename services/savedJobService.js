const savedJobRepository = require("../repositories/savedJobRepository");

function isValidHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

async function saveJobForUser(userId, payload) {
    const { title, company = "", location = "", link } = payload || {};

    if (typeof title !== "string" || !title.trim() || title.trim().length > 200) {
        return { status: 400, body: { message: "Valid job title is required" } };
    }
    if (typeof company !== "string" || company.length > 200) {
        return { status: 400, body: { message: "Invalid company format" } };
    }
    if (typeof location !== "string" || location.length > 200) {
        return { status: 400, body: { message: "Invalid location format" } };
    }
    if (typeof link !== "string" || link.trim().length > 1000 || !isValidHttpUrl(link)) {
        return { status: 400, body: { message: "Valid http/https job link is required" } };
    }

    const normalizedLink = link.trim();
    const exists = await savedJobRepository.findByUserAndLink(userId, normalizedLink);
    if (exists) {
        return { status: 200, body: { msg: "Already saved", message: "Already saved" } };
    }

    const job = await savedJobRepository.createSavedJob({
        user: userId,
        title: title.trim(),
        company: company.trim(),
        location: location.trim(),
        link: normalizedLink
    });
    return { status: 201, body: job };
}

async function listSavedJobsForUser(userId, options) {
    return savedJobRepository.listByUser(userId, options);
}

async function removeSavedJobForUser(id, userId) {
    const deleted = await savedJobRepository.deleteByIdForUser(id, userId);
    if (!deleted) {
        return { status: 404, body: { message: "Saved job not found or unauthorized" } };
    }
    return { status: 200, body: { message: "Removed", msg: "Removed" } };
}

module.exports = {
    saveJobForUser,
    listSavedJobsForUser,
    removeSavedJobForUser,
    isValidHttpUrl
};
