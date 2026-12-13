import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Bookmark, FileCheck2, Gauge, Sparkles, Upload } from "lucide-react";
import API from "../api";

function DashboardHome() {
    const [stats, setStats] = useState({
        resumeCount: 0,
        latestScore: "—",
        topJob: "N/A"
    });
    const [recentResumes, setRecentResumes] = useState([]);
    const [savedJobs, setSavedJobs] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const [resumesRes, jobsRes, savedJobsRes] = await Promise.allSettled([
                    API.get("/resumes"),
                    API.get("/jobs/recommend"),
                    API.get("/saved-jobs")
                ]);

                if (resumesRes.status === "fulfilled") {
                    const resumesData = Array.isArray(resumesRes.value.data) ? resumesRes.value.data : [];
                    setRecentResumes(resumesData.slice(0, 4));
                    const latest = resumesData[0];
                    const isLatestReviewOnly =
                        latest &&
                        (latest.evaluationStatus === "NEEDS_REVIEW" ||
                            latest.canReliablyEvaluate === false ||
                            latest.matchScore === null ||
                            latest.matchScore === undefined);

                    setStats((prev) => ({
                        ...prev,
                        resumeCount: resumesData.length,
                        latestScore: !latest
                            ? "—"
                            : isLatestReviewOnly
                                ? "Needs review"
                                : `${latest.matchScore}%`
                    }));
                }

                if (jobsRes.status === "fulfilled") {
                    const jobs = Array.isArray(jobsRes.value.data) ? jobsRes.value.data : [];
                    setStats((prev) => ({
                        ...prev,
                        topJob: jobs[0]?.role || "N/A"
                    }));
                }

                if (savedJobsRes.status === "fulfilled") {
                    setSavedJobs(Array.isArray(savedJobsRes.value.data) ? savedJobsRes.value.data : []);
                }
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    return (
        <div className="space-y-8">
            <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6">
                <div className="space-y-1.5">
                    <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50 text-balance">
                        Career Intelligence Workspace
                    </h2>
                    <p className="text-sm text-slate-400 max-w-[65ch]">
                        Upload a PDF resume, inspect deterministic Option S2 skill alignment, compare evaluations, and export PDF reports.
                    </p>
                </div>

                <Link
                    to="/analyze"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 shrink-0"
                >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>Analyze Resume</span>
                </Link>
            </section>

            {/* KPI Cards */}
            <section aria-label="Key Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <StatCard
                    title="Resumes Analyzed"
                    value={loading ? "…" : stats.resumeCount}
                    iconNode={<FileCheck2 className="w-4 h-4 text-sky-400" aria-hidden="true" />}
                    accentClass="text-sky-400"
                />
                <StatCard
                    title="Latest Verified Score"
                    value={loading ? "…" : stats.latestScore}
                    iconNode={<Gauge className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
                    accentClass="text-emerald-400"
                />
                <StatCard
                    title="Top Role Fit"
                    value={loading ? "…" : stats.topJob}
                    iconNode={<Sparkles className="w-4 h-4 text-blue-400" aria-hidden="true" />}
                    accentClass="text-blue-400"
                    compact
                />
                <StatCard
                    title="Saved Jobs"
                    value={loading ? "…" : savedJobs.length}
                    iconNode={<Bookmark className="w-4 h-4 text-amber-300" aria-hidden="true" />}
                    accentClass="text-amber-300"
                />
            </section>

            {/* Main Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <section className="xl:col-span-2 bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-semibold text-slate-50">Recent Evaluations</h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Preserved historical scores and target profiles
                            </p>
                        </div>
                        <Link
                            to="/history"
                            className="inline-flex items-center gap-1 text-sm font-medium text-sky-400 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                        >
                            <span>View History</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                    </div>

                    {loading ? (
                        <p className="text-sm text-slate-400 py-8 text-center">Loading evaluations…</p>
                    ) : recentResumes.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center space-y-3">
                            <p className="text-sm text-slate-400">No resume evaluations recorded yet.</p>
                            <Link
                                to="/analyze"
                                className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-400 hover:underline"
                            >
                                Run your first analysis
                            </Link>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-800">
                            {recentResumes.map((item) => {
                                const needsReview =
                                    item.evaluationStatus === "NEEDS_REVIEW" ||
                                    item.canReliablyEvaluate === false ||
                                    item.matchScore === null;
                                return (
                                    <div key={item._id} className="py-3.5 flex items-center justify-between gap-4">
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium text-slate-100 truncate">
                                                {item.role || "Target Role"}
                                            </p>
                                            <p className="text-xs text-slate-400 truncate">
                                                {item.fileName} · {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(item.createdAt))}
                                            </p>
                                        </div>
                                        <span
                                            className={`shrink-0 text-sm font-semibold tabular-nums ${
                                                needsReview
                                                    ? "text-amber-300"
                                                    : item.evaluationStatus === "PARTIAL_EVALUATION"
                                                        ? "text-sky-300"
                                                        : "text-emerald-400"
                                            }`}
                                        >
                                            {needsReview
                                                ? "Needs review"
                                                : item.evaluationStatus === "PARTIAL_EVALUATION"
                                                    ? `${item.matchScore}% (Verified)`
                                                    : `${item.matchScore}%`}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-semibold text-slate-50">Saved Jobs</h3>
                            <p className="text-xs text-slate-400 mt-0.5">Bookmarked external opportunities</p>
                        </div>
                        <Link
                            to="/jobs"
                            className="inline-flex items-center gap-1 text-sm font-medium text-sky-400 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                        >
                            <span>Manage</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                    </div>

                    {loading ? (
                        <p className="text-sm text-slate-400 py-8 text-center">Loading saved jobs…</p>
                    ) : savedJobs.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center">
                            <p className="text-sm text-slate-400">No saved jobs yet.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {savedJobs.slice(0, 4).map((job) => (
                                <div
                                    key={job._id || job.link}
                                    className="rounded-xl border border-slate-700/60 bg-[#090d16]/70 p-3.5 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-slate-100 truncate">{job.title}</p>
                                        <p className="text-xs text-slate-400 truncate">{job.company || "Company"}</p>
                                    </div>
                                    {job.link && (
                                        <a
                                            href={job.link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="shrink-0 text-xs font-medium text-sky-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                                        >
                                            Open
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

function StatCard({ title, value, iconNode, accentClass, compact = false }) {
    return (
        <div className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-400">{title}</p>
                {iconNode}
            </div>
            <p className={`font-semibold tracking-tight tabular-nums break-words ${compact ? "text-xl" : "text-3xl"} ${accentClass}`}>
                {value}
            </p>
        </div>
    );
}

export default DashboardHome;
