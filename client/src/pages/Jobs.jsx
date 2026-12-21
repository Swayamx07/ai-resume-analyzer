import { useCallback, useEffect, useId, useState } from "react";
import API from "../api";
import JobCard from "../components/JobCard";
import { BlurReveal, HeroBlurMount } from "../components/MotionReveal";
import {
  AlertCircle,
  Bookmark,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Filter,
  Globe,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";

const TABS = [
  { id: "recommended", label: "Recommended Roles", icon: Sparkles },
  { id: "live", label: "Live Job Listings", icon: Globe },
  { id: "saved", label: "Saved Jobs", icon: Bookmark },
];

export default function Jobs() {
  const roleFilterId = useId();
  const skillFilterId = useId();
  const minScoreFilterId = useId();
  const statusFilterId = useId();
  const expFilterId = useId();
  const locFilterId = useId();

  const [activeTab, setActiveTab] = useState("recommended");

  const [recommended, setRecommended] = useState([]);
  const [recLoading, setRecLoading] = useState(true);
  const [recError, setRecError] = useState("");

  const [filters, setFilters] = useState({
    role: "",
    skill: "",
    minScore: "",
    evaluationStatus: "",
    experience: "",
    location: "",
  });

  const [liveJobs, setLiveJobs] = useState([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState("");

  const [savedJobs, setSavedJobs] = useState([]);
  const [savedLoading, setSavedLoading] = useState(true);
  const [savedError, setSavedError] = useState("");
  const [removingId, setRemovingId] = useState(null);

  const fetchRecommended = useCallback(async (activeFilters) => {
    setRecLoading(true);
    setRecError("");
    try {
      const params = { limit: 24 };
      if (activeFilters.role.trim()) params.role = activeFilters.role.trim();
      if (activeFilters.skill.trim()) params.skill = activeFilters.skill.trim();
      if (activeFilters.minScore !== "") params.minScore = activeFilters.minScore;
      if (activeFilters.evaluationStatus) {
        params.evaluationStatus = activeFilters.evaluationStatus;
      }
      if (activeFilters.experience.trim()) {
        params.experience = activeFilters.experience.trim();
      }
      if (activeFilters.location.trim()) {
        params.location = activeFilters.location.trim();
      }

      const res = await API.get("/jobs/recommend", { params });
      setRecommended(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setRecError(err?.response?.data?.message || "Failed to load recommended roles.");
    } finally {
      setRecLoading(false);
    }
  }, []);

  const fetchSavedJobs = useCallback(async () => {
    setSavedLoading(true);
    setSavedError("");
    try {
      const res = await API.get("/saved-jobs");
      setSavedJobs(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setSavedError(err?.response?.data?.message || "Failed to fetch saved jobs.");
    } finally {
      setSavedLoading(false);
    }
  }, []);

  const fetchLiveJobs = useCallback(async () => {
    setLiveLoading(true);
    setLiveError("");
    try {
      const res = await API.get("/jobs/real");
      setLiveJobs(Array.isArray(res.data?.jobs) ? res.data.jobs : []);
    } catch (err) {
      setLiveError(
        err?.response?.data?.message || "Could not load external job listings."
      );
      setLiveJobs([]);
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadInitial = async () => {
      try {
        const [recRes, savedRes] = await Promise.allSettled([
          API.get("/jobs/recommend", { params: { limit: 24 } }),
          API.get("/saved-jobs"),
        ]);

        if (!mounted) return;
        if (recRes.status === "fulfilled") {
          setRecommended(Array.isArray(recRes.value.data) ? recRes.value.data : []);
        } else {
          setRecError(
            recRes.reason?.response?.data?.message || "Failed to load recommended roles."
          );
        }

        if (savedRes.status === "fulfilled") {
          setSavedJobs(Array.isArray(savedRes.value.data) ? savedRes.value.data : []);
        } else {
          setSavedError(
            savedRes.reason?.response?.data?.message || "Failed to fetch saved jobs."
          );
        }
      } finally {
        if (mounted) {
          setRecLoading(false);
          setSavedLoading(false);
        }
      }
    };

    loadInitial();
    return () => {
      mounted = false;
    };
  }, []);

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (tabId === "live" && liveJobs.length === 0 && !liveError) {
      fetchLiveJobs();
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    fetchRecommended(filters);
  };

  const handleFilterReset = () => {
    const clean = {
      role: "",
      skill: "",
      minScore: "",
      evaluationStatus: "",
      experience: "",
      location: "",
    };
    setFilters(clean);
    fetchRecommended(clean);
  };

  const handleDeleteSaved = async (id) => {
    if (!id) return;
    setRemovingId(id);
    setSavedError("");
    try {
      await API.delete(`/saved-jobs/${id}`);
      setSavedJobs((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setSavedError(err?.response?.data?.message || "Could not remove saved job.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <HeroBlurMount blur={10}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#B54708] mb-1.5">
            Career Discovery
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-tight text-[#1D1D1F]">
            Job Matches & Live Feeds
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5C62] max-w-2xl">
            Explore roles ranked by your resume strengths, browse active job openings, and manage your saved shortlist.
          </p>
        </div>

        {/* Accessible Tabs */}
        <div
          role="tablist"
          aria-label="Job views"
          className="inline-flex flex-wrap rounded-2xl bg-white border border-black/[0.06] bento-shadow p-1.5 gap-1 self-start sm:self-auto"
        >
          {TABS.map((tab) => {
            const TabIcon = tab.icon;
            const isSelected = activeTab === tab.id;
            const count =
              tab.id === "recommended"
                ? recommended.length
                : tab.id === "live"
                  ? liveJobs.length
                  : savedJobs.length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] ${
                  isSelected
                    ? "bg-[#131312] text-[#F5F5F0]"
                    : "text-[#5C5C62] hover:text-[#1D1D1F] hover:bg-black/[0.04]"
                }`}
              >
                <TabIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono tabular-nums ${
                    isSelected ? "bg-white/15 text-[#77D896]" : "bg-[#F5F5F2] text-[#5C5C62]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      </HeroBlurMount>

      {/* RECOMMENDED TAB */}
      {activeTab === "recommended" && (
        <div className="space-y-6">
          <BlurReveal delay={0.04} blur={10}>
          <form
            onSubmit={handleFilterSubmit}
            className="rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1D1D1F]">
                <Filter className="w-3.5 h-3.5 text-[#B54708]" aria-hidden="true" />
                Filter Catalog Matches
              </div>
              <button
                type="button"
                onClick={handleFilterReset}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C5C62] hover:text-[#1D1D1F] transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label htmlFor={roleFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                  Role title
                </label>
                <input
                  id={roleFilterId}
                  type="text"
                  placeholder="e.g. Backend"
                  value={filters.role}
                  onChange={(e) => setFilters((p) => ({ ...p, role: e.target.value }))}
                  className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              <div>
                <label htmlFor={skillFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                  Matched skill
                </label>
                <input
                  id={skillFilterId}
                  type="text"
                  placeholder="e.g. Node.js"
                  value={filters.skill}
                  onChange={(e) => setFilters((p) => ({ ...p, skill: e.target.value }))}
                  className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              <div>
                <label htmlFor={minScoreFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                  Min score %
                </label>
                <input
                  id={minScoreFilterId}
                  type="number"
                  min={0}
                  max={100}
                  placeholder="e.g. 40"
                  value={filters.minScore}
                  onChange={(e) => setFilters((p) => ({ ...p, minScore: e.target.value }))}
                  className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              <div>
                <label htmlFor={statusFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                  Verification
                </label>
                <select
                  id={statusFilterId}
                  value={filters.evaluationStatus}
                  onChange={(e) => setFilters((p) => ({ ...p, evaluationStatus: e.target.value }))}
                  className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                >
                  <option value="">All verifiable</option>
                  <option value="COMPLETE_EVALUATION">Complete Evaluation</option>
                  <option value="PARTIAL_EVALUATION">Partial Evaluation</option>
                </select>
              </div>

              <div>
                <label htmlFor={expFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                  Level
                </label>
                <input
                  id={expFilterId}
                  type="text"
                  placeholder="e.g. Junior"
                  value={filters.experience}
                  onChange={(e) => setFilters((p) => ({ ...p, experience: e.target.value }))}
                  className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <label htmlFor={locFilterId} className="block text-[11px] font-semibold text-[#5C5C62] mb-1">
                    Location
                  </label>
                  <input
                    id={locFilterId}
                    type="text"
                    placeholder="Remote"
                    value={filters.location}
                    onChange={(e) => setFilters((p) => ({ ...p, location: e.target.value }))}
                    className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#77D896] hover:bg-[#66CA87] text-[#0D1610] text-xs font-bold px-4 py-2 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
                >
                  Apply
                </button>
              </div>
            </div>
          </form>
          </BlurReveal>

          {recError && (
            <div role="alert" className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#B91C1C] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{recError}</span>
            </div>
          )}

          {recLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} className="h-56 rounded-[24px] bg-white border border-black/[0.06] animate-pulse" />
              ))}
            </div>
          ) : recommended.length === 0 ? (
            <div className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-12 text-center space-y-2">
              <Briefcase className="w-7 h-7 text-[#5C5C62] mx-auto" aria-hidden="true" />
              <p className="text-base font-semibold text-[#1D1D1F]">No matching catalog roles found</p>
              <p className="text-xs text-[#5C5C62] max-w-md mx-auto">
                Upload a resume first or adjust your filter criteria to see tailored role recommendations.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {recommended.map((rec, idx) => (
                <BlurReveal key={rec.roleId || rec.roleKey || idx} delay={Math.min(idx * 0.05, 0.35)} blur={10} className="h-full">
                <article
                  className="h-full flex flex-col justify-between rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-6 hover:-translate-y-0.5 transition-transform"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                          {rec.level || "Catalog Role"}
                        </p>
                        <h2 className="mt-1 text-lg font-bold tracking-tight text-[#1D1D1F] leading-snug">
                          {rec.role || rec.title}
                        </h2>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold font-mono tabular-nums border ${
                          rec.evaluationStatus === "PARTIAL_EVALUATION"
                            ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                            : "bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]"
                        }`}
                      >
                        {rec.matchPercentage}%
                      </span>
                    </div>

                    {rec.matchReason && (
                      <p className="text-xs text-[#5C5C62] leading-relaxed">{rec.matchReason}</p>
                    )}

                    {Array.isArray(rec.matchedSkills) && rec.matchedSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {rec.matchedSkills.slice(0, 5).map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7]/80 border border-[#BBF7D0] px-2 py-0.5 text-[11px] font-medium text-[#166534]"
                          >
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {Array.isArray(rec.missingSkills) && rec.missingSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {rec.missingSkills.slice(0, 4).map((s) => (
                          <span
                            key={s}
                            className="rounded-md bg-[#F5F5F2] border border-black/8 px-2 py-0.5 text-[11px] font-medium text-[#5C5C62]"
                          >
                            Missing: {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-black/[0.06] flex items-center justify-between text-[11px] text-[#5C5C62]">
                    <span className="font-mono">
                      {rec.evaluationStatus === "PARTIAL_EVALUATION" ? "Core Skills Match" : "Full Skills Match"}
                    </span>
                    {rec.salaryRange && <span className="font-medium text-[#1D1D1F]">{rec.salaryRange}</span>}
                  </div>
                </article>
                </BlurReveal>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LIVE FEED TAB */}
      {activeTab === "live" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                Live Openings
              </p>
              <p className="text-sm text-[#1D1D1F] font-semibold">
                Real-time job postings tailored to the core skills on your latest resume.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchLiveJobs}
              disabled={liveLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] text-xs font-semibold px-4 py-2.5 disabled:opacity-60 transition-colors"
            >
              {liveLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Refreshing…
                </>
              ) : (
                "Refresh feed"
              )}
            </button>
          </div>

          {liveError && (
            <div role="alert" className="rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] p-5 text-sm text-[#92400E]">
              {liveError}
            </div>
          )}

          {liveLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-48 rounded-[24px] bg-white border border-black/[0.06] animate-pulse" />
              ))}
            </div>
          ) : liveJobs.length === 0 && !liveError ? (
            <div className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-12 text-center text-sm text-[#5C5C62]">
              No live postings matched right now. Analyze a resume or refresh again.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {liveJobs.map((job, idx) => (
                <BlurReveal key={job.link || idx} delay={Math.min(idx * 0.05, 0.3)} blur={10} className="h-full">
                  <JobCard job={job} onSaved={fetchSavedJobs} />
                </BlurReveal>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SAVED JOBS TAB */}
      {activeTab === "saved" && (
        <div className="space-y-6">
          {savedError && (
            <div role="alert" className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#B91C1C]">
              {savedError}
            </div>
          )}

          {savedLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-44 rounded-[24px] bg-white border border-black/[0.06] animate-pulse" />
              ))}
            </div>
          ) : savedJobs.length === 0 ? (
            <div className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-12 text-center space-y-2">
              <Bookmark className="w-7 h-7 text-[#5C5C62] mx-auto" aria-hidden="true" />
              <p className="text-base font-semibold text-[#1D1D1F]">No saved jobs yet</p>
              <p className="text-xs text-[#5C5C62]">
                Save roles from the Live Job Listings tab to track opportunities privately.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedJobs.map((job, idx) => (
                <BlurReveal key={job._id || job.link} delay={Math.min(idx * 0.05, 0.3)} blur={10} className="h-full">
                <article
                  className="h-full flex flex-col justify-between rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-6"
                >
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708] truncate">
                      {job.company || "Company"}
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] leading-snug">
                      {job.title}
                    </h2>
                    <p className="mt-2 text-xs text-[#5C5C62]">{job.location || "Remote / Flexible"}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-black/[0.06] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(job._id)}
                      disabled={removingId === job._id}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors disabled:opacity-60"
                    >
                      {removingId === job._id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      Remove
                    </button>

                    {job.link && (
                      <a
                        href={job.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] px-3.5 py-2 text-xs font-semibold transition-colors"
                      >
                        Apply
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
                </BlurReveal>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
