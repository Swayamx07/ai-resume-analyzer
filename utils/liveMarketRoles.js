const { analyzeJobDescription } = require("./jdAnalyzer");
const extractSkillsFromText = require("./skillExtractor");
const { resolveCanonicalSkill, getCanonicalKey, isGenericRequirement } = require("./skillResolver");

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_CACHE_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 5000;

const marketCache = new Map();

function stripHtmlTags(raw) {
    if (!raw || typeof raw !== "string") return "";
    return raw
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(?:p|li|div|h[1-6]|tr)>/gi, "\n")
        .replace(/<li[^>]*>/gi, "\n- ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, "\"")
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&nbsp;/gi, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/[ \t]*\n[ \t]*/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function normalizeCacheKey(title) {
    return String(title || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function getTitleMatchTokens(roleTitle) {
    const stopWords = new Set(["and", "or", "for", "the", "of", "in", "entry", "level", "junior", "senior", "mid"]);
    return normalizeCacheKey(roleTitle)
        .split(" ")
        .filter((w) => w.length >= 2 && !stopWords.has(w));
}

function postingMatchesTitle(postingTitle, roleTokens) {
    if (!postingTitle || roleTokens.length === 0) return true;
    const normTitle = normalizeCacheKey(postingTitle);
    const hits = roleTokens.filter((t) => normTitle.includes(t)).length;
    return hits >= Math.min(2, roleTokens.length) || hits === roleTokens.length;
}

async function fetchJsonWithTimeout(url, fetcher, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
    try {
        const res = await fetcher(url, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal
        });
        if (!res || !res.ok) {
            return null;
        }
        return await res.json();
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function buildMarketConsensusRole(roleTitle, postings = []) {
    const cleanPostings = (postings || [])
        .filter((p) => p && typeof p.description === "string" && stripHtmlTags(p.description).length >= 40)
        .slice(0, 12);

    if (cleanPostings.length === 0) {
        return null;
    }

    const skillCounts = new Map();
    const displayByKey = new Map();
    const preferredCounts = new Map();
    const providers = new Set();

    for (const posting of cleanPostings) {
        if (posting.provider) providers.add(posting.provider);
        const plainDesc = stripHtmlTags(posting.description);

        let parsedReq = [];
        let parsedPref = [];
        try {
            const jd = analyzeJobDescription(plainDesc);
            parsedReq = jd.requiredSkills || [];
            parsedPref = jd.preferredSkills || [];
        } catch {
            parsedReq = extractSkillsFromText(plainDesc);
        }

        const seenReq = new Set();
        for (const s of parsedReq) {
            if (isGenericRequirement(s)) continue;
            const key = getCanonicalKey(s);
            if (!key || seenReq.has(key)) continue;
            seenReq.add(key);
            if (!displayByKey.has(key)) {
                displayByKey.set(key, resolveCanonicalSkill(s) || s);
            }
            skillCounts.set(key, (skillCounts.get(key) || 0) + 1);
        }

        const seenPref = new Set();
        for (const s of parsedPref) {
            if (isGenericRequirement(s)) continue;
            const key = getCanonicalKey(s);
            if (!key || seenReq.has(key) || seenPref.has(key)) continue;
            seenPref.add(key);
            if (!displayByKey.has(key)) {
                displayByKey.set(key, resolveCanonicalSkill(s) || s);
            }
            preferredCounts.set(key, (preferredCounts.get(key) || 0) + 1);
        }
    }

    const postingsAnalyzed = cleanPostings.length;
    const threshold = postingsAnalyzed >= 6
        ? Math.max(2, Math.ceil(postingsAnalyzed * 0.25))
        : postingsAnalyzed >= 3
            ? 2
            : 1;

    const sortedReqKeys = Array.from(skillCounts.entries())
        .sort((a, b) => b[1] - a[1]);

    let requiredKeys = sortedReqKeys
        .filter(([, count]) => count >= threshold)
        .map(([key]) => key)
        .slice(0, 15);

    if (requiredKeys.length === 0 && sortedReqKeys.length > 0) {
        requiredKeys = sortedReqKeys.slice(0, 8).map(([key]) => key);
    }

    if (requiredKeys.length === 0) {
        return null;
    }

    const requiredSet = new Set(requiredKeys);
    const optionalKeys = [];
    for (const [key] of sortedReqKeys) {
        if (!requiredSet.has(key) && optionalKeys.length < 8) {
            optionalKeys.push(key);
        }
    }
    for (const [key] of Array.from(preferredCounts.entries()).sort((a, b) => b[1] - a[1])) {
        if (!requiredSet.has(key) && !optionalKeys.includes(key) && optionalKeys.length < 8) {
            optionalKeys.push(key);
        }
    }

    return {
        title: roleTitle,
        requiredSkills: requiredKeys.map((k) => displayByKey.get(k) || k),
        optionalSkills: optionalKeys.map((k) => displayByKey.get(k) || k),
        unverifiableRequirements: [],
        sourceMeta: {
            mode: "live_market_consensus",
            status: "live_market_data",
            dataLabel: "Live market data",
            retrievedAt: new Date().toISOString(),
            providers: Array.from(providers),
            postingsAnalyzed,
            consensusThreshold: threshold,
            sampleRoles: cleanPostings.slice(0, 3).map((p) => ({
                title: String(p.title || "Open Role").slice(0, 100),
                company: String(p.company || "Employer").slice(0, 80)
            }))
        }
    };
}

function buildNoLiveDataMeta(reason = "No matching live job postings were returned for this role.") {
    return {
        mode: "live_market_unavailable",
        status: "no_live_data",
        dataLabel: "No live data",
        retrievedAt: new Date().toISOString(),
        providers: [],
        postingsAnalyzed: 0,
        consensusThreshold: 0,
        sampleRoles: [],
        message: reason
    };
}

async function fetchMarketRoleRequirements(roleTitle, options = {}) {
    const cleanTitle = String(roleTitle || "").trim();
    const cacheKey = normalizeCacheKey(cleanTitle);
    if (!cacheKey) return null;

    // Never make real external HTTP calls inside automated tests unless fetcher is injected
    const hasCustomFetcher = typeof options.fetcher === "function";
    if (process.env.NODE_ENV === "test" && !hasCustomFetcher) {
        return null;
    }

    const now = Date.now();
    const cached = marketCache.get(cacheKey);
    if (!options.bypassCache && cached && cached.expiresAt > now) {
        return cached.value;
    }

    const fetcher = hasCustomFetcher ? options.fetcher : fetch;
    const roleTokens = getTitleMatchTokens(cleanTitle);
    const collected = [];

    // 1. Adzuna India API (when configured)
    const appId = typeof process.env.ADZUNA_ID === "string" ? process.env.ADZUNA_ID.trim() : "";
    const appKey = typeof process.env.ADZUNA_KEY === "string" ? process.env.ADZUNA_KEY.trim() : "";
    if (appId && appKey) {
        const adzunaUrl =
            `https://api.adzuna.com/v1/api/jobs/in/search/1?app_id=${encodeURIComponent(appId)}` +
            `&app_key=${encodeURIComponent(appKey)}&what=${encodeURIComponent(cleanTitle)}&results_per_page=12`;
        const data = await fetchJsonWithTimeout(adzunaUrl, fetcher);
        const results = Array.isArray(data?.results) ? data.results : [];
        for (const item of results) {
            if (item?.description && postingMatchesTitle(item.title, roleTokens)) {
                collected.push({
                    provider: "Adzuna",
                    title: item.title,
                    company: item.company?.display_name || "Company",
                    description: item.description
                });
            }
        }
    }

    // 2. Remotive free public API fallback (keyless)
    if (collected.length < 3) {
        const remotiveUrl = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(cleanTitle)}&limit=15`;
        const data = await fetchJsonWithTimeout(remotiveUrl, fetcher);
        const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
        for (const item of jobs) {
            if (item?.description && postingMatchesTitle(item.title, roleTokens)) {
                collected.push({
                    provider: "Remotive",
                    title: item.title,
                    company: item.company_name || "Company",
                    description: item.description
                });
            }
        }
    }

    // 3. Arbeitnow free public API fallback (keyless)
    if (collected.length < 3) {
        const arbeitnowUrl = "https://www.arbeitnow.com/api/job-board-api";
        const data = await fetchJsonWithTimeout(arbeitnowUrl, fetcher);
        const jobs = Array.isArray(data?.data) ? data.data : [];
        for (const item of jobs) {
            if (item?.description && postingMatchesTitle(item.title, roleTokens)) {
                collected.push({
                    provider: "Arbeitnow",
                    title: item.title,
                    company: item.company_name || "Company",
                    description: item.description
                });
            }
        }
    }

    const consensus = buildMarketConsensusRole(cleanTitle, collected);
    if (consensus) {
        if (marketCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = marketCache.keys().next().value;
            marketCache.delete(oldestKey);
        }
        marketCache.set(cacheKey, { value: consensus, expiresAt: now + CACHE_TTL_MS });
    }
    return consensus;
}

function clearMarketCache() {
    marketCache.clear();
}

module.exports = {
    fetchMarketRoleRequirements,
    buildMarketConsensusRole,
    buildNoLiveDataMeta,
    stripHtmlTags,
    clearMarketCache
};
