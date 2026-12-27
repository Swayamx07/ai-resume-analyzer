const axios = require("axios");
const mongoose = require("mongoose");
const jobRoleRepository = require("../repositories/jobRoleRepository");
const resumeRepository = require("../repositories/resumeRepository");
const recommendJobs = require("../utils/recommendJobs");
const extractSkillsFromText = require("../utils/skillExtractor");
const { stripHtmlTags } = require("../utils/liveMarketRoles");
const {
    isGenericRequirement,
    getCanonicalKey,
    buildCandidateSkillIndex,
    doesCandidateSatisfyTarget
} = require("../utils/skillResolver");

const ADZUNA_SEARCH_URL = "https://api.adzuna.com/v1/api/jobs/in/search/1";
const REMOTIVE_SEARCH_URL = "https://remotive.com/api/remote-jobs";
const MIN_TARGET_RESULTS = 8;
const MAX_RETURNED_JOBS = 20;

const AMBIGUOUS_SHORT_TOKENS = new Set(["c", "r", "go", "os", "ai", "ml", "ui", "ux", "cn", "db", "qa"]);
const ACADEMIC_OR_BROAD_PHRASES = new Set([
    "operating systems",
    "computer networks",
    "software engineering",
    "data structures",
    "algorithms",
    "database management",
    "web development",
    "software development"
]);

function toAdzunaToken(skill) {
    const clean = String(skill || "").trim();
    if (!clean) return "";
    if (clean.toLowerCase() === "go") return "Golang";
    return clean;
}

function selectSearchSkills(detectedSkills = [], prioritizedRoleSkills = []) {
    const orderedCandidates = [
        ...(Array.isArray(prioritizedRoleSkills) ? prioritizedRoleSkills : []),
        ...(Array.isArray(detectedSkills) ? detectedSkills : [])
    ];

    const seenKeys = new Set();
    const concreteClean = [];
    const fallbackClean = [];

    for (const rawSkill of orderedCandidates) {
        if (typeof rawSkill !== "string") continue;
        const trimmed = rawSkill.trim();
        if (!trimmed) continue;

        const key = getCanonicalKey(trimmed) || trimmed.toLowerCase();
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        fallbackClean.push(trimmed);
        if (!isGenericRequirement(trimmed)) {
            concreteClean.push(trimmed);
        }
    }

    const basePool = concreteClean.length > 0 ? concreteClean : fallbackClean;
    const highSignal = [];
    const secondary = [];
    const trailing = [];

    for (const skill of basePool) {
        const lower = skill.toLowerCase();
        const isSingleTokenTech = /^[a-z0-9.+#-]{2,}$/i.test(skill) && !AMBIGUOUS_SHORT_TOKENS.has(lower);
        if (isSingleTokenTech) {
            highSignal.push(skill);
        } else if (!ACADEMIC_OR_BROAD_PHRASES.has(lower) && !AMBIGUOUS_SHORT_TOKENS.has(lower)) {
            secondary.push(skill);
        } else {
            trailing.push(skill);
        }
    }

    return {
        highSignal,
        orderedSearchSkills: [...highSignal, ...secondary, ...trailing],
        allClean: fallbackClean
    };
}

function mapAdzunaPosting(job, fallbackLocation = "India") {
    return {
        title: (typeof job?.title === "string" && job.title.trim() ? job.title.trim() : "Untitled Role").slice(0, 200),
        company: (typeof job?.company?.display_name === "string" && job.company.display_name.trim()
            ? job.company.display_name.trim()
            : "Unknown Company").slice(0, 200),
        location: (typeof job?.location?.display_name === "string" && job.location.display_name.trim()
            ? job.location.display_name.trim()
            : fallbackLocation).slice(0, 200),
        link: (typeof job?.redirect_url === "string" ? job.redirect_url.trim() : "").slice(0, 1000),
        description: stripHtmlTags(job?.description || "").slice(0, 600)
    };
}

function mapRemotivePosting(job) {
    return {
        title: (typeof job?.title === "string" && job.title.trim() ? job.title.trim() : "Untitled Role").slice(0, 200),
        company: (typeof job?.company_name === "string" && job.company_name.trim()
            ? job.company_name.trim()
            : "Unknown Company").slice(0, 200),
        location: (typeof job?.candidate_required_location === "string" && job.candidate_required_location.trim()
            ? job.candidate_required_location.trim()
            : "Remote").slice(0, 200),
        link: (typeof job?.url === "string" ? job.url.trim() : "").slice(0, 1000),
        description: stripHtmlTags(job?.description || "").slice(0, 600)
    };
}

function appendUniqueJobs(targetList, seenKeys, incomingJobs) {
    for (const item of incomingJobs) {
        if (!item || !item.title) continue;
        const dedupeKey = item.link
            ? item.link.toLowerCase()
            : `${item.title.toLowerCase()}::${item.company.toLowerCase()}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        targetList.push(item);
    }
}

function rankPostingsBySkills(jobs, detectedSkills, searchTerms = []) {
    if (!Array.isArray(jobs) || jobs.length === 0) return [];
    const candidateIndex = buildCandidateSkillIndex(detectedSkills);
    const normalizedTitleHints = searchTerms
        .map((t) => String(t || "").trim().toLowerCase())
        .filter((t) => t.length >= 2 && !AMBIGUOUS_SHORT_TOKENS.has(t));

    return jobs
        .map((job, originalIndex) => {
            const combinedText = `${job.title || ""}\n${job.description || ""}`;
            const postingSkills = extractSkillsFromText(combinedText);
            let skillOverlap = 0;
            for (const skill of postingSkills) {
                if (doesCandidateSatisfyTarget(skill, candidateIndex)) {
                    skillOverlap++;
                }
            }

            const titleLower = (job.title || "").toLowerCase();
            let titleHints = 0;
            for (const term of normalizedTitleHints) {
                if (titleLower.includes(term)) {
                    titleHints++;
                }
            }

            return {
                job,
                originalIndex,
                relevanceScore: skillOverlap * 3 + titleHints * 2
            };
        })
        .sort((a, b) => {
            if (b.relevanceScore !== a.relevanceScore) {
                return b.relevanceScore - a.relevanceScore;
            }
            return a.originalIndex - b.originalIndex;
        })
        .slice(0, MAX_RETURNED_JOBS)
        .map(({ job }) => job);
}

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

async function fetchExternalJobsForUser(userId, options = {}) {
    const detectedSkills = await resumeRepository.findLatestSkillsByUserId(userId);
    if (!detectedSkills.length) {
        return { status: 200, body: { jobs: [] } };
    }

    const appId = typeof process.env.ADZUNA_ID === "string" ? process.env.ADZUNA_ID.trim() : "";
    const appKey = typeof process.env.ADZUNA_KEY === "string" ? process.env.ADZUNA_KEY.trim() : "";
    if (!appId || !appKey) {
        return { status: 503, body: { message: "External job search provider is not configured" } };
    }

    const httpGet = typeof options.httpGet === "function" ? options.httpGet : axios.get;
    const roleRecommender = typeof options.recommendRoles === "function"
        ? options.recommendRoles
        : async (skills) => {
            if (mongoose.connection.readyState !== 1) return [];
            return recommendJobs(skills, 2);
        };

    let topRole = null;
    try {
        const recs = await roleRecommender(detectedSkills);
        if (Array.isArray(recs) && recs.length > 0) {
            topRole = recs[0];
        }
    } catch {
        topRole = null;
    }

    const topRoleTitle = typeof topRole?.role === "string"
        ? topRole.role.trim()
        : typeof topRole?.title === "string"
            ? topRole.title.trim()
            : "";
    const prioritizedRoleSkills = Array.isArray(topRole?.matchedSkills) ? topRole.matchedSkills : [];

    const { highSignal, orderedSearchSkills, allClean } = selectSearchSkills(
        detectedSkills,
        prioritizedRoleSkills
    );
    if (allClean.length === 0) {
        return { status: 200, body: { jobs: [] } };
    }

    // Build progressive Adzuna attempts so multi-skill AND queries never collapse live listings to 0.
    const adzunaAttempts = [];
    const seenSignatures = new Set();
    const queueAttempt = (params) => {
        const signature = JSON.stringify(params);
        if (!seenSignatures.has(signature)) {
            seenSignatures.add(signature);
            adzunaAttempts.push(params);
        }
    };

    if (highSignal.length >= 2) {
        queueAttempt({ what: `${toAdzunaToken(highSignal[0])} ${toAdzunaToken(highSignal[1])}` });
    }
    if (topRoleTitle) {
        queueAttempt({ what: topRoleTitle });
    }

    const orSource = highSignal.length > 0 ? highSignal : orderedSearchSkills;
    const orTokens = orSource.map(toAdzunaToken).filter(Boolean).slice(0, 5);
    if (orTokens.length >= 2) {
        queueAttempt({ what_or: orTokens.join(" ") });
    } else if (orTokens.length === 1) {
        queueAttempt({ what: orTokens[0] });
    } else if (allClean.length > 0) {
        queueAttempt({ what_or: allClean.slice(0, 3).map(toAdzunaToken).filter(Boolean).join(" ") });
    }

    const collected = [];
    const seenKeys = new Set();
    let successfulResponses = 0;
    let lastError = null;

    for (const attemptParams of adzunaAttempts) {
        if (collected.length >= MIN_TARGET_RESULTS) break;

        try {
            const response = await httpGet(ADZUNA_SEARCH_URL, {
                params: {
                    app_id: appId,
                    app_key: appKey,
                    results_per_page: MAX_RETURNED_JOBS,
                    ...attemptParams
                },
                timeout: 8000
            });
            successfulResponses++;
            const rawResults = Array.isArray(response?.data?.results) ? response.data.results : [];
            appendUniqueJobs(collected, seenKeys, rawResults.map((job) => mapAdzunaPosting(job, "India")));
        } catch (err) {
            lastError = err;
            const status = err?.response?.status;
            if (successfulResponses === 0 && (status === 401 || status === 403 || status === 429)) {
                break;
            }
        }
    }

    if (successfulResponses === 0 && lastError) {
        throw lastError;
    }

    // Secondary Remotive fallback when Adzuna responded cleanly but returned zero matches
    if (collected.length === 0) {
        const remotiveTerm = topRoleTitle || highSignal[0] || orderedSearchSkills[0] || "";
        if (remotiveTerm) {
            try {
                const remotiveRes = await httpGet(REMOTIVE_SEARCH_URL, {
                    params: { search: remotiveTerm, limit: 15 },
                    timeout: 5000
                });
                const remotiveJobs = Array.isArray(remotiveRes?.data?.jobs) ? remotiveRes.data.jobs : [];
                appendUniqueJobs(collected, seenKeys, remotiveJobs.map(mapRemotivePosting));
            } catch {
                // Keep empty list when optional fallback is unavailable
            }
        }
    }

    const titleHintTerms = [
        ...orTokens,
        ...(topRoleTitle ? [topRoleTitle] : [])
    ];
    const rankedJobs = rankPostingsBySkills(collected, detectedSkills, titleHintTerms);

    return { status: 200, body: { jobs: rankedJobs } };
}

module.exports = {
    listRoles,
    getRoleByKey,
    getRecommendationsForUser,
    fetchExternalJobsForUser,
    selectSearchSkills,
    rankPostingsBySkills
};
