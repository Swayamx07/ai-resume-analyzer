import { useEffect, useId, useState } from "react";
import { ArrowLeftRight, GitCompare, X } from "lucide-react";
import API from "../api";
import ResumeHistoryTable from "../components/ResumeHistoryTable";
import ScoreBreakdownCard from "../components/ScoreBreakdownCard";
import ScoreTrendChart from "../components/ScoreTrendChart";

export default function History() {
    const baseSelectId = useId();
    const targetSelectId = useId();

    const [resumes, setResumes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [selectedResume, setSelectedResume] = useState(null);

    const [baseId, setBaseId] = useState("");
    const [targetId, setTargetId] = useState("");
    const [comparing, setComparing] = useState(false);
    const [compareError, setCompareError] = useState("");
    const [comparison, setComparison] = useState(null);

    useEffect(() => {
        const fetchResumes = async () => {
            setLoading(true);
            setLoadError("");
            try {
                const res = await API.get("/resumes");
                const list = Array.isArray(res.data) ? res.data : [];
                setResumes(list);
                if (list.length >= 2) {
                    setTargetId(list[0]._id);
                    setBaseId(list[1]._id);
                }
            } catch {
                setLoadError("Failed to load your resume history. Please refresh and try again.");
            } finally {
                setLoading(false);
            }
        };

        fetchResumes();
    }, []);

    useEffect(() => {
        if (!selectedResume) return undefined;
        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                setSelectedResume(null);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [selectedResume]);

    const handleCompare = async (e) => {
        e.preventDefault();
        if (!baseId || !targetId) {
            setCompareError("Select both a baseline and a target analysis to compare.");
            return;
        }
        if (baseId === targetId) {
            setCompareError("Please choose two distinct analyses to compare.");
            return;
        }

        setComparing(true);
        setCompareError("");
        setComparison(null);

        try {
            const res = await API.get(
                `/resumes/compare?baseId=${encodeURIComponent(baseId)}&targetId=${encodeURIComponent(targetId)}`
            );
            setComparison(res.data);
        } catch (err) {
            setCompareError(
                err?.response?.data?.message || "Could not compare the selected analyses."
            );
        } finally {
            setComparing(false);
        }
    };

    return (
        <div className="space-y-8 max-w-6xl mx-auto">
            <header className="space-y-2">
                <p className="text-xs font-medium text-sky-400">
                    Immutable Analysis Archive
                </p>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-50">
                    Resume History & Comparison
                </h1>
                <p className="text-slate-400 text-sm md:text-base max-w-3xl">
                    Review historical ATS breakdowns, export PDF reports, or compare two iterations side by side
                    without altering preserved scores.
                </p>
            </header>

            {loading && (
                <div
                    role="status"
                    className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-10 text-center"
                >
                    <p className="text-slate-300 text-sm animate-pulse">Loading resume history…</p>
                </div>
            )}

            {!loading && loadError && (
                <div
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200"
                >
                    {loadError}
                </div>
            )}

            {!loading && !loadError && resumes.length === 0 && (
                <div className="bg-[#111827]/90 border border-dashed border-slate-400/20 rounded-2xl p-12 text-center space-y-2">
                    <h2 className="text-xl font-semibold text-slate-100">
                        No Resume History
                    </h2>
                    <p className="text-slate-400 text-sm">
                        Analyze your first resume to start tracking ATS performance and skill progression.
                    </p>
                </div>
            )}

            {!loading && resumes.length > 0 && (
                <div className="space-y-6">
                    {/* COMPARE TWO ANALYSES PANEL */}
                    {resumes.length >= 2 && (
                        <section
                            aria-label="Compare Resume Analyses"
                            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-5"
                        >
                            <div className="flex items-center gap-2">
                                <GitCompare className="w-5 h-5 text-sky-400" aria-hidden="true" />
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-100">
                                        Compare Two Analyses
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        Inspect newly acquired skills, resolved gaps, and score changes across versions.
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={handleCompare} className="grid md:grid-cols-3 gap-4 items-end">
                                <div className="space-y-1">
                                    <label htmlFor={baseSelectId} className="text-xs text-slate-400">
                                        Baseline Analysis (Older)
                                    </label>
                                    <select
                                        id={baseSelectId}
                                        value={baseId}
                                        onChange={(e) => setBaseId(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                    >
                                        {resumes.map((r) => (
                                            <option key={r._id} value={r._id}>
                                                {formatOptionLabel(r)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1">
                                    <label htmlFor={targetSelectId} className="text-xs text-slate-400">
                                        Target Analysis (Newer)
                                    </label>
                                    <select
                                        id={targetSelectId}
                                        value={targetId}
                                        onChange={(e) => setTargetId(e.target.value)}
                                        className="w-full px-3 py-2.5 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                    >
                                        {resumes.map((r) => (
                                            <option key={r._id} value={r._id}>
                                                {formatOptionLabel(r)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    type="submit"
                                    disabled={comparing}
                                    className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                >
                                    <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                                    <span>{comparing ? "Comparing…" : "Compare Versions"}</span>
                                </button>
                            </form>

                            {compareError && (
                                <p role="alert" className="text-xs text-rose-300">
                                    {compareError}
                                </p>
                            )}

                            {comparison && (
                                <div className="rounded-xl bg-[#090D16] border border-slate-400/15 p-5 space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                                        <div className="space-y-1 text-xs text-slate-400">
                                            <p>
                                                <span className="text-slate-200 font-medium">Base:</span>{" "}
                                                {comparison.base?.fileName} ({comparison.base?.role})
                                            </p>
                                            <p>
                                                <span className="text-slate-200 font-medium">Target:</span>{" "}
                                                {comparison.target?.fileName} ({comparison.target?.role})
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-6 tabular-nums">
                                            <div className="text-right">
                                                <p className="text-xs text-slate-400">ATS Score Change</p>
                                                <p
                                                    className={`text-lg font-bold ${
                                                        typeof comparison.scoreDelta === "number"
                                                            ? comparison.scoreDelta > 0
                                                                ? "text-emerald-400"
                                                                : comparison.scoreDelta < 0
                                                                    ? "text-rose-400"
                                                                    : "text-slate-200"
                                                            : "text-amber-300"
                                                    }`}
                                                >
                                                    {formatDelta(comparison.scoreDelta)}
                                                </p>
                                            </div>

                                            <div className="text-right">
                                                <p className="text-xs text-slate-400">Structure Change</p>
                                                <p className="text-lg font-bold text-sky-400">
                                                    {formatDelta(comparison.structureDelta)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {comparison.sameTargetRole === false && (
                                        <p className="text-xs text-amber-300">
                                            Note: These analyses targeted different job roles, so score delta reflects distinct role requirements.
                                        </p>
                                    )}

                                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                                        <DiffList
                                            title="Newly Acquired Skills"
                                            items={comparison.newlyAcquiredSkills}
                                            tone="emerald"
                                        />
                                        <DiffList
                                            title="Resolved Skill Gaps"
                                            items={comparison.resolvedMissingSkills}
                                            tone="sky"
                                        />
                                        <DiffList
                                            title="Remaining Gaps"
                                            items={comparison.remainingMissingSkills}
                                            tone="rose"
                                        />
                                        <DiffList
                                            title="Skills Removed / Absent"
                                            items={comparison.removedSkills}
                                            tone="slate"
                                        />
                                    </div>

                                    {comparison.historicalPreservationNotice && (
                                        <p className="text-[11px] text-slate-500">
                                            {comparison.historicalPreservationNotice}
                                        </p>
                                    )}
                                </div>
                            )}
                        </section>
                    )}

                    <ResumeHistoryTable resumes={resumes} onInspect={setSelectedResume} />
                    <ScoreTrendChart resumes={resumes} />
                </div>
            )}

            {/* BREAKDOWN MODAL */}
            {selectedResume && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Analysis Breakdown"
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm overflow-y-auto p-4 sm:p-8 flex items-start justify-center"
                >
                    <div className="w-full max-w-4xl space-y-4 my-auto">
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setSelectedResume(null)}
                                aria-label="Close breakdown modal"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 border border-slate-600/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            >
                                <X className="w-4 h-4" aria-hidden="true" />
                                Close
                            </button>
                        </div>
                        <ScoreBreakdownCard result={selectedResume} />
                    </div>
                </div>
            )}
        </div>
    );
}

function formatOptionLabel(r) {
    const score =
        r.evaluationStatus === "NEEDS_REVIEW" || r.matchScore === null || r.matchScore === undefined
            ? "Needs review"
            : `${r.matchScore}%`;
    return `${r.fileName || "Resume"} · ${r.role || "Role"} (${score})`;
}

function formatDelta(delta) {
    if (typeof delta !== "number" || Number.isNaN(delta)) return "N/A";
    if (delta > 0) return `+${delta} pts`;
    if (delta < 0) return `${delta} pts`;
    return "0 pts";
}

function DiffList({ title, items, tone }) {
    const list = Array.isArray(items) ? items : [];
    const tones = {
        emerald: "text-emerald-300",
        sky: "text-sky-300",
        rose: "text-rose-300",
        slate: "text-slate-300"
    };

    return (
        <div className="rounded-lg bg-[#111827] border border-slate-400/15 p-3 space-y-1.5">
            <h3 className="font-semibold text-slate-200">{title}</h3>
            {list.length === 0 ? (
                <p className="text-slate-500">None</p>
            ) : (
                <ul className={`space-y-0.5 ${tones[tone] || tones.slate}`}>
                    {list.map((skill, idx) => (
                        <li key={`${skill}-${idx}`}>• {skill}</li>
                    ))}
                </ul>
            )}
        </div>
    );
}
