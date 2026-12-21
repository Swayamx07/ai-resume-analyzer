const axios = require("axios");
const jobRoleRepository = require("../repositories/jobRoleRepository");
const resumeRepository = require("../repositories/resumeRepository");
const recommendJobs = require("../utils/recommendJobs");
const { stripHtmlTags } = require("../utils/liveMarketRoles");

async function listRoles() {
    return jobRoleRepository.listRolesForCatalogue();
}

async function getRoleByKey(roleKey) {
    return jobRoleRepository.findByKey(roleKey);
}

async function getRecommendationsForUser(userId, options = {}) {
    const detectedSkills = await resumeRepository.findLatestSkillsByUserId(userId);
    if (!detectedSkills.length) {
        return [];
    }
    const limit = options.limit || 6;
    return recommendJobs(detectedSkills, limit, options);
}

async function fetchExternalJobsForUser(userId) {
    const detectedSkills = await resumeRepository.findLatestSkillsByUserId(userId);
    if (!detectedSkills.length) {
        return { status: 200, body: { jobs: [] } };
    }

    const appId = typeof process.env.ADZUNA_ID === "string" ? process.env.ADZUNA_ID.trim() : "";
    const appKey = typeof process.env.ADZUNA_KEY === "string" ? process.env.ADZUNA_KEY.trim() : "";
    if (!appId || !appKey) {
        return { status: 503, body: { message: "External job search provider is not configured" } };
    }

    const skills = detectedSkills
        .filter((s) => typeof s === "string" && s.trim())
        .slice(0, 3)
        .join(" ");

    if (!skills) {
        return { status: 200, body: { jobs: [] } };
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
        link: typeof job?.redirect_url === "string" ? job.redirect_url : "",
        description: stripHtmlTags(job?.description || "").slice(0, 600)
    }));

    return { status: 200, body: { jobs } };
}

module.exports = {
    listRoles,
    getRoleByKey,
    getRecommendationsForUser,
    fetchExternalJobsForUser
};
