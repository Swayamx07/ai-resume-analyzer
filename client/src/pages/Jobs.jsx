import { useCallback, useEffect, useId, useState } from "react";
import { BookmarkCheck, Briefcase, ExternalLink, Filter, Globe, Trash2 } from "lucide-react";
import API from "../api";
import JobCard from "../components/JobCard";

const TAB_RECOMMENDED = "recommended";
const TAB_LIVE = "live";
const TAB_SAVED = "saved";

export default function Jobs() {
    const roleFilterId = useId();
    const skillFilterId = useId();
    const minScoreFilterId = useId();
    const statusFilterId = useId();
    const experienceFilterId = useId();
    const locationFilterId = useId();

    const [activeTab, setActiveTab] = useState(TAB_RECOMMENDED);

    // Role Recommendations state
    const [recommendations, setRecommendations] = useState([]);
    const [recLoading, setRecLoading] = useState(true);
    const [recError, setRecError] = useState("");
    const [filters, setFilters] = useState({
        role: "",
        skill: "",
        minScore: "",
        evaluationStatus: "",
        experience: "",
        location: ""
    });

    // Live Adzuna Search state
    const [liveJobs, setLiveJobs] = useState([]);
    const [liveLoading, setLiveLoading] = useState(false);
    const [liveError, setLiveError] = useState("");
    const [liveFetched, setLiveFetched] = useState(false);

    // Saved Jobs state
    const [savedJobs, setSavedJobs] = useState([]);
    const [savedLoading, setSavedLoading] = useState(true);
    const [savedError, setSavedError] = useState("");
    const [deletingId, setDeletingId] = useState(null);

    const fetchRecommendations = useCallback(async (activeFilters) => {
        setRecLoading(true);
        setRecError("");
        try {
            const params = new URLSearchParams({ limit: "24" });
            if (activeFilters.role.trim()) params.set("role", activeFilters.role.trim());
            if (activeFilters.skill.trim()) params.set("skill", activeFilters.skill.trim());
            if (activeFilters.minScore.trim()) params.set("minScore", activeFilters.minScore.trim());
            if (activeFilters.evaluationStatus) params.set("evaluationStatus", activeFilters.evaluationStatus);
            if (activeFilters.experience.trim()) params.set("experience", activeFilters.experience.trim());
            if (activeFilters.location.trim()) params.set("location", activeFilters.location.trim());

            const res = await API.get(`/jobs/recommend?${params.toString()}`);
            setRecommendations(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            setRecError(
                err?.response?.data?.message ||
                    "Failed to load tailored role recommendations."
            );
        } finally {
            setRecLoading(false);
        }
    }, []);

    const fetchLiveJobs = useCallback(async () => {
        setLiveLoading(true);
        setLiveError("");
        try {
            const res = await API.get("/jobs/real");
            setLiveJobs(Array.isArray(res.data?.jobs) ? res.data.jobs : []);
            setLiveFetched(true);
        } catch (err) {
            setLiveError(
                err?.response?.data?.message ||
                    "Live external job feed is unavailable right now."
            );
        } finally {
            setLiveLoading(false);
        }
    }, []);

    const fetchSavedJobs = useCallback(async () => {
        setSavedLoading(true);
        setSavedError("");
        try {
            const res = await API.get("/saved-jobs");
            setSavedJobs(Array.isArray(res.data) ? res.data : []);
        } catch {
            setSavedError("Could not load your saved jobs.");
        } finally {
            setSavedLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        const initLoad = async () => {
            const [recResult, savedResult] = await Promise.allSettled([
                API.get("/jobs/recommend?limit=24"),
                API.get("/saved-jobs")
            ]);

            if (!active) return;

            if (recResult.status === "fulfilled") {
                setRecommendations(Array.isArray(recResult.value.data) ? recResult.value.data : []);
            } else {
                setRecError(
                    recResult.reason?.response?.data?.message ||
                        "Failed to load tailored role recommendations."
                );
            }
            setRecLoading(false);

            if (savedResult.status === "fulfilled") {
                setSavedJobs(Array.isArray(savedResult.value.data) ? savedResult.value.data : []);
            } else {
                setSavedError("Could not load your saved jobs.");
            }
            setSavedLoading(false);
        };

        initLoad();
        return () => {
            active = false;
        };
    }, []);

    const handleTabChange = (tab) => {
        setActiveTab(tab);
        if (tab === TAB_LIVE && !liveFetched && !liveLoading) {
            fetchLiveJobs();
        }
        if (tab === TAB_SAVED) {
            fetchSavedJobs();
        }
    };

    const handleFilterSubmit = (e) => {
        e.preventDefault();
        fetchRecommendations(filters);
    };

    const handleResetFilters = () => {
        const cleared = {
            role: "",
            skill: "",
            minScore: "",
            evaluationStatus: "",
            experience: "",
            location: ""
        };
        setFilters(cleared);
        fetchRecommendations(cleared);
    };

    const handleRemoveSaved = async (id) => {
        setDeletingId(id);
        setSavedError("");
        try {
            await API.delete(`/saved-jobs/${id}`);
            setSavedJobs((prev) => prev.filter((item) => item._id !== id));
        } catch (err) {
            setSavedError(err?.response?.data?.message || "Failed to remove saved job.");
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="space-y-8 max-w-6xl mx-auto">
            <header className="space-y-2">
                <p className="text-xs font-medium text-sky-400">
                    Explainable Career Matching
                </p>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-50">
                    Jobs & Recommendations
                </h1>
                <p className="text-slate-400 text-sm md:text-base max-w-3xl">
                    Explore explainable consolidated role matches built from your latest verified resume skills,
                    query live external job boards, or manage saved opportunities.
                </p>
            </header>

            {/* TABS */}
            <div
                role="tablist"
                aria-label="Job discovery views"
                className="inline-flex flex-wrap rounded-xl bg-[#111827]/90 p-1 border border-slate-400/15 gap-1"
            >
                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === TAB_RECOMMENDED}
                    onClick={() => handleTabChange(TAB_RECOMMENDED)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        activeTab === TAB_RECOMMENDED
                            ? "bg-blue-600 text-white"
                            : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                >
                    <Briefcase className="w-4 h-4" aria-hidden="true" />
                    Recommended Roles
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === TAB_LIVE}
                    onClick={() => handleTabChange(TAB_LIVE)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        activeTab === TAB_LIVE
                            ? "bg-blue-600 text-white"
                            : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                >
                    <Globe className="w-4 h-4" aria-hidden="true" />
                    Live Market Search
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === TAB_SAVED}
                    onClick={() => handleTabChange(TAB_SAVED)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        activeTab === TAB_SAVED
                            ? "bg-blue-600 text-white"
                            : "text-slate-300 hover:bg-slate-800/70"
                    }`}
                >
                    <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Saved Jobs</span>
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-200 tabular-nums">
                        {savedJobs.length}
                    </span>
                </button>
            </div>

            {/* RECOMMENDED ROLES TAB */}
            {activeTab === TAB_RECOMMENDED && (
                <div className="space-y-6">
                    <form
                        onSubmit={handleFilterSubmit}
                        className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-5 space-y-4"
                    >
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                            <Filter className="w-4 h-4 text-sky-400" aria-hidden="true" />
                            Filter Recommendations
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div className="space-y-1">
                                <label htmlFor={roleFilterId} className="text-xs text-slate-400">
                                    Job Role Keyword
                                </label>
                                <input
                                    id={roleFilterId}
                                    type="text"
                                    value={filters.role}
                                    onChange={(e) => setFilters((prev) => ({ ...prev, role: e.target.value }))}
                                    placeholder="e.g. Developer, Analyst"
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                />
                            </div>

                            <div className="space-y-1">
                                <label htmlFor={skillFilterId} className="text-xs text-slate-400">
                                    Required Skill
                                </label>
                                <input
                                    id={skillFilterId}
                                    type="text"
                                    value={filters.skill}
                                    onChange={(e) => setFilters((prev) => ({ ...prev, skill: e.target.value }))}
                                    placeholder="e.g. React, Python, SQL"
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                />
                            </div>

                            <div className="space-y-1">
                                <label htmlFor={minScoreFilterId} className="text-xs text-slate-400">
                                    Minimum Match (%)
                                </label>
                                <input
                                    id={minScoreFilterId}
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={filters.minScore}
                                    onChange={(e) => setFilters((prev) => ({ ...prev, minScore: e.target.value }))}
                                    placeholder="e.g. 50"
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                />
                            </div>

                            <div className="space-y-1">
                                <label htmlFor={statusFilterId} className="text-xs text-slate-400">
                                    Evaluation Status
                                </label>
                                <select
                                    id={statusFilterId}
                                    value={filters.evaluationStatus}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, evaluationStatus: e.target.value }))
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                >
                                    <option value="">All Evaluable Roles</option>
                                    <option value="COMPLETE_EVALUATION">Complete Evaluation Only</option>
                                    <option value="PARTIAL_EVALUATION">Partial Evaluation Only</option>
                                </select>
                            </div>

                            <div className="space-y-1">
                                <label htmlFor={experienceFilterId} className="text-xs text-slate-400">
                                    Seniority / Experience
                                </label>
                                <input
                                    id={experienceFilterId}
                                    type="text"
                                    value={filters.experience}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, experience: e.target.value }))
                                    }
                                    placeholder="e.g. Junior, Senior"
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                />
                            </div>

                            <div className="space-y-1">
                                <label htmlFor={locationFilterId} className="text-xs text-slate-400">
                                    Location
                                </label>
                                <input
                                    id={locationFilterId}
                                    type="text"
                                    value={filters.location}
                                    onChange={(e) => setFilters((prev) => ({ ...prev, location: e.target.value }))}
                                    placeholder="e.g. Remote, Bangalore"
                                    className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="submit"
                                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            >
                                Apply Filters
                            </button>
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            >
                                Reset
                            </button>
                        </div>
                    </form>

                    {recLoading ? (
                        <p className="text-sm text-slate-400 animate-pulse">
                            Computing explainable skill matches…
                        </p>
                    ) : recError ? (
                        <div
                            role="alert"
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
                        >
                            {recError}
                        </div>
                    ) : recommendations.length === 0 ? (
                        <div className="bg-[#111827]/90 border border-dashed border-slate-400/20 rounded-2xl p-8 text-center space-y-2">
                            <p className="text-base font-semibold text-slate-200">
                                No matching recommendations found
                            </p>
                            <p className="text-sm text-slate-400">
                                Analyze a resume first or relax your filter thresholds.
                            </p>
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-5">
                            {recommendations.map((rec, idx) => (
                                <article
                                    key={rec.roleId || rec.roleKey || idx}
                                    className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <h2 className="text-base font-semibold text-slate-100 break-words">
                                                    {rec.role || rec.title}
                                                </h2>
                                                {rec.level && (
                                                    <p className="text-xs text-slate-400">{rec.level}</p>
                                                )}
                                            </div>
                                            <span className="shrink-0 text-xl font-bold text-sky-400 tabular-nums">
                                                {typeof rec.matchPercentage === "number"
                                                    ? `${rec.matchPercentage}%`
                                                    : "Review"}
                                            </span>
                                        </div>

                                        {rec.evaluationStatus === "PARTIAL_EVALUATION" && (
                                            <span className="inline-block text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                                Verified skills only (partial)
                                            </span>
                                        )}

                                        {rec.matchReason && (
                                            <p className="text-xs text-slate-300">{rec.matchReason}</p>
                                        )}
                                    </div>

                                    <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
                                        {Array.isArray(rec.matchedSkills) && rec.matchedSkills.length > 0 && (
                                            <p className="text-emerald-300">
                                                <span className="text-slate-400">Matched: </span>
                                                {rec.matchedSkills.slice(0, 6).join(", ")}
                                            </p>
                                        )}
                                        {Array.isArray(rec.missingSkills) && rec.missingSkills.length > 0 && (
                                            <p className="text-rose-300">
                                                <span className="text-slate-400">Missing: </span>
                                                {rec.missingSkills.slice(0, 5).join(", ")}
                                            </p>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* LIVE MARKET SEARCH TAB */}
            {activeTab === TAB_LIVE && (
                <div className="space-y-5">
                    <div className="flex items-center justify-between gap-4">
                        <p className="text-sm text-slate-400">
                            External openings fetched via the backend Adzuna job query for your latest detected skills.
                        </p>
                        <button
                            type="button"
                            onClick={fetchLiveJobs}
                            disabled={liveLoading}
                            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100 transition-colors shrink-0 disabled:opacity-60"
                        >
                            {liveLoading ? "Refreshing…" : "Refresh Live Feed"}
                        </button>
                    </div>

                    {liveLoading ? (
                        <p className="text-sm text-slate-400 animate-pulse">Fetching live jobs…</p>
                    ) : liveError ? (
                        <div
                            role="alert"
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
                        >
                            {liveError}
                        </div>
                    ) : liveJobs.length === 0 ? (
                        <p className="text-sm text-slate-400">
                            No live external openings matched. Analyze a resume first or check API configuration.
                        </p>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-5">
                            {liveJobs.map((job, idx) => (
                                <JobCard
                                    key={job.link || idx}
                                    job={job}
                                    onSaved={fetchSavedJobs}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* SAVED JOBS TAB */}
            {activeTab === TAB_SAVED && (
                <div className="space-y-4">
                    {savedError && (
                        <div
                            role="alert"
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
                        >
                            {savedError}
                        </div>
                    )}

                    {savedLoading ? (
                        <p className="text-sm text-slate-400 animate-pulse">Loading saved jobs…</p>
                    ) : savedJobs.length === 0 ? (
                        <div className="bg-[#111827]/90 border border-dashed border-slate-400/20 rounded-2xl p-8 text-center space-y-2">
                            <p className="text-base font-semibold text-slate-200">
                                No saved jobs yet
                            </p>
                            <p className="text-sm text-slate-400">
                                Bookmark opportunities from the Live Market Search tab to track them here.
                            </p>
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-5">
                            {savedJobs.map((job) => (
                                <article
                                    key={job._id}
                                    className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-5 flex flex-col justify-between gap-4"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <h2 className="text-base font-semibold text-slate-100 break-words">
                                            {job.title}
                                        </h2>
                                        <p className="text-sm text-slate-300 truncate">
                                            {job.company || "Company"}
                                        </p>
                                        <p className="text-xs text-slate-400 truncate">
                                            {job.location || "Remote / Flexible"}
                                        </p>
                                    </div>

                                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveSaved(job._id)}
                                            disabled={deletingId === job._id}
                                            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition-colors disabled:opacity-60"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>{deletingId === job._id ? "Removing…" : "Remove"}</span>
                                        </button>

                                        {job.link && (
                                            <a
                                                href={job.link}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                            >
                                                <span>Open Listing</span>
                                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                            </a>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
