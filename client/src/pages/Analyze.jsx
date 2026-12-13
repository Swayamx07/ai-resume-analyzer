import { useEffect, useId, useState } from "react";
import {
    AlertTriangle,
    Briefcase,
    CheckCircle2,
    FileText,
    FileUp,
    Layers,
    RefreshCw,
    Search,
    Sparkles
} from "lucide-react";
import API from "../api";
import HeroBackground from "../components/HeroBackground";
import ScoreBreakdownCard from "../components/ScoreBreakdownCard";

const MODE_ROLE = "role_template";
const MODE_JD = "job_description";

export default function Analyze() {
    const fileInputId = useId();
    const searchInputId = useId();
    const jdTitleId = useId();
    const jdTextId = useId();

    const [analysisMode, setAnalysisMode] = useState(MODE_ROLE);
    const [file, setFile] = useState(null);
    const [role, setRole] = useState("");
    const [selectedJob, setSelectedJob] = useState(null);
    const [jobRoles, setJobRoles] = useState([]);
    const [rolesLoading, setRolesLoading] = useState(true);
    const [rolesError, setRolesError] = useState("");
    const [search, setSearch] = useState("");

    const [customRoleTitle, setCustomRoleTitle] = useState("");
    const [jobDescription, setJobDescription] = useState("");

    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [result, setResult] = useState(null);

    const filteredRoles = jobRoles.filter((job) => {
        const displayName = (job.displayTitle || job.title || "").toLowerCase();
        return displayName.includes(search.trim().toLowerCase());
    });

    useEffect(() => {
        const fetchRoles = async () => {
            setRolesLoading(true);
            try {
                setRolesError("");
                const res = await API.get("/jobs");
                setJobRoles(Array.isArray(res.data) ? res.data : []);
            } catch {
                setRolesError("Could not load job roles. Please refresh or verify backend connectivity.");
            } finally {
                setRolesLoading(false);
            }
        };

        fetchRoles();
    }, []);

    const canSubmit =
        Boolean(file) &&
        (analysisMode === MODE_ROLE
            ? Boolean(role)
            : jobDescription.trim().length >= 20);

    const handleSubmit = async (e) => {
        if (e && typeof e.preventDefault === "function") {
            e.preventDefault();
        }

        if (!file) {
            setSubmitError("Please upload a PDF resume before starting analysis.");
            return;
        }

        if (analysisMode === MODE_ROLE && !role) {
            setSubmitError("Please select a target job role from the consolidated catalogue.");
            return;
        }

        const trimmedJd = jobDescription.trim();
        if (analysisMode === MODE_JD && trimmedJd.length < 20) {
            setSubmitError("Please paste a job description of at least 20 characters.");
            return;
        }

        const formData = new FormData();
        formData.append("resume", file);
        formData.append("analysisMode", analysisMode);

        if (analysisMode === MODE_JD) {
            formData.append("jobDescription", trimmedJd);
            if (customRoleTitle.trim()) {
                formData.append("role", customRoleTitle.trim());
            }
        } else {
            formData.append("role", selectedJob?.displayTitle || selectedJob?.title || role);
            if (selectedJob?._id) {
                formData.append("roleId", selectedJob._id);
            }
            if (selectedJob?.roleKey) {
                formData.append("roleKey", selectedJob.roleKey);
            }
        }

        setLoading(true);
        setSubmitError("");
        setResult(null);

        try {
            const res = await API.post("/analyze", formData);
            setResult(res.data);
        } catch (err) {
            const msg =
                err?.response?.data?.message ||
                "Resume analysis failed. Please verify your PDF and try again.";
            setSubmitError(msg);
        } finally {
            setLoading(false);
        }
    };

    const hasAiFeedback = Boolean(result?.aiFeedback && result.aiFeedback.summary);
    const jdDetails = result?.jdDetails || null;
    const sectionEntries = result?.sectionDetails
        ? Object.entries(result.sectionDetails)
        : [];
    const topRecs = Array.isArray(result?.recommendedJobs) ? result.recommendedJobs.slice(0, 4) : [];

    return (
        <div className="relative space-y-8 max-w-6xl mx-auto">
            <HeroBackground />

            <header className="space-y-2">
                <p className="text-xs font-medium text-sky-400">
                    Deterministic Option S2 ATS + Gemini Coaching
                </p>
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-slate-50">
                    Analyze your Resume
                </h1>
                <p className="text-slate-400 text-sm md:text-base max-w-3xl">
                    Evaluate against our consolidated 351-role catalogue or paste an exact job description.
                    Numerical scores rely strictly on concrete technical skill matches.
                </p>
            </header>

            <form
                onSubmit={handleSubmit}
                className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 md:p-8 space-y-6 shadow-xl"
            >
                {/* MODE SWITCHER */}
                <div className="space-y-2">
                    <span className="block text-xs font-medium text-slate-400">
                        Evaluation Mode
                    </span>
                    <div
                        role="tablist"
                        aria-label="Resume analysis mode"
                        className="inline-flex rounded-xl bg-[#090D16] p-1 border border-slate-400/15"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={analysisMode === MODE_ROLE}
                            onClick={() => {
                                setAnalysisMode(MODE_ROLE);
                                setSubmitError("");
                            }}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                                analysisMode === MODE_ROLE
                                    ? "bg-blue-600 text-white"
                                    : "text-slate-400 hover:text-slate-200"
                            }`}
                        >
                            <Briefcase className="w-4 h-4" aria-hidden="true" />
                            Job Role Profile
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={analysisMode === MODE_JD}
                            onClick={() => {
                                setAnalysisMode(MODE_JD);
                                setSubmitError("");
                            }}
                            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                                analysisMode === MODE_JD
                                    ? "bg-blue-600 text-white"
                                    : "text-slate-400 hover:text-slate-200"
                            }`}
                        >
                            <FileText className="w-4 h-4" aria-hidden="true" />
                            Custom Job Description
                        </button>
                    </div>
                </div>

                {/* RESUME PDF INPUT */}
                <div className="space-y-2">
                    <label
                        htmlFor={fileInputId}
                        className="block text-sm font-medium text-slate-200"
                    >
                        Resume PDF (max 5 MB, max 20 pages)
                    </label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl bg-[#090D16] border border-slate-400/20 p-3">
                        <label
                            htmlFor={fileInputId}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium cursor-pointer shrink-0 transition-colors"
                        >
                            <FileUp className="w-4 h-4 text-sky-400" aria-hidden="true" />
                            <span>{file ? "Replace PDF" : "Choose PDF"}</span>
                        </label>
                        <input
                            id={fileInputId}
                            type="file"
                            accept=".pdf,application/pdf"
                            onChange={(e) => {
                                setFile(e.target.files?.[0] || null);
                                setSubmitError("");
                            }}
                            className="sr-only"
                        />
                        <span className="text-sm text-slate-300 truncate min-w-0">
                            {file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : "No PDF selected yet."}
                        </span>
                    </div>
                </div>

                {analysisMode === MODE_ROLE ? (
                    <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <label
                                htmlFor={searchInputId}
                                className="text-sm font-medium text-slate-200"
                            >
                                Target Role ({jobRoles.length} consolidated roles)
                            </label>
                            {role && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Selected: {role}
                                </span>
                            )}
                        </div>

                        <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                            <input
                                id={searchInputId}
                                type="search"
                                placeholder="Search job role (e.g. Full Stack Developer, Backend, Data Analyst)..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            />
                        </div>

                        {rolesError && (
                            <div
                                role="alert"
                                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                            >
                                {rolesError}
                            </div>
                        )}

                        <div
                            role="listbox"
                            aria-label="Job role catalogue"
                            className="max-h-56 overflow-y-auto border border-slate-400/15 rounded-xl bg-[#090D16] divide-y divide-slate-800/70"
                        >
                            {rolesLoading ? (
                                <p className="p-4 text-sm text-slate-400">Loading consolidated job roles…</p>
                            ) : filteredRoles.length === 0 ? (
                                <p className="p-4 text-sm text-slate-400">No job roles match "{search}".</p>
                            ) : (
                                filteredRoles.map((job) => {
                                    const label = job.displayTitle || job.title;
                                    const isSelected = selectedJob?._id
                                        ? selectedJob._id === job._id
                                        : role === label;
                                    return (
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={isSelected}
                                            key={job._id || job.roleKey || label}
                                            onClick={() => {
                                                setSelectedJob(job);
                                                setRole(label);
                                                setSearch(label);
                                                setSubmitError("");
                                            }}
                                            className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400 ${
                                                isSelected
                                                    ? "bg-blue-500/20 text-sky-200"
                                                    : "text-slate-200 hover:bg-slate-800/60"
                                            }`}
                                        >
                                            <span className="truncate font-medium">{label}</span>
                                            {job.canReliablyEvaluate === false ? (
                                                <span className="shrink-0 text-xs text-amber-300">
                                                    Needs review
                                                </span>
                                            ) : typeof job.verifiableSkillCount === "number" ? (
                                                <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                                                    {job.verifiableSkillCount} verified skills
                                                </span>
                                            ) : null}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor={jdTitleId} className="block text-sm font-medium text-slate-200">
                                Vacancy Title (optional)
                            </label>
                            <input
                                id={jdTitleId}
                                type="text"
                                placeholder="e.g. Senior Backend Engineer (Node.js)"
                                value={customRoleTitle}
                                onChange={(e) => setCustomRoleTitle(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor={jdTextId} className="block text-sm font-medium text-slate-200">
                                    Paste Full Job Description (min 20, max 15,000 characters)
                                </label>
                                <span className="text-xs text-slate-400 tabular-nums">
                                    {jobDescription.trim().length} / 15000
                                </span>
                            </div>
                            <textarea
                                id={jdTextId}
                                rows={7}
                                placeholder="Paste required skills, preferred qualifications, years of experience, and education details…"
                                value={jobDescription}
                                onChange={(e) => {
                                    setJobDescription(e.target.value);
                                    setSubmitError("");
                                }}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-slate-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                            />
                        </div>
                    </div>
                )}

                {submitError && (
                    <div
                        role="alert"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
                    >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                        <span>{submitError}</span>
                    </div>
                )}

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                    {loading ? "Extracting Skills & Computing ATS Score…" : "Run ATS & AI Analysis"}
                </button>
            </form>

            {loading && (
                <div
                    role="status"
                    className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-8 text-center text-slate-300 space-y-2"
                >
                    <p className="text-sm font-medium animate-pulse">
                        Validating PDF structure, extracting verified skills, and requesting Gemini feedback…
                    </p>
                    <p className="text-xs text-slate-400">
                        Your deterministic ATS score is preserved even if the AI model times out.
                    </p>
                </div>
            )}

            {result && (
                <div className="space-y-6">
                    <ScoreBreakdownCard result={result} />

                    {/* DEGRADED AI BANNER */}
                    {!hasAiFeedback && (
                        <div
                            role="alert"
                            className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                        >
                            <div className="space-y-1">
                                <h2 className="text-base font-semibold text-amber-200">
                                    AI Feedback Unavailable (Deterministic ATS Score Saved)
                                </h2>
                                <p className="text-sm text-amber-100/80">
                                    {result.aiError?.message ||
                                        "Gemini feedback could not be generated for this request. Your deterministic ATS score and detected skills remain valid."}
                                </p>
                            </div>
                            {canSubmit && (
                                <button
                                    type="button"
                                    onClick={handleSubmit}
                                    disabled={loading}
                                    className="inline-flex items-center gap-2 shrink-0 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-60"
                                >
                                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                                    Retry AI Feedback
                                </button>
                            )}
                        </div>
                    )}

                    {/* JD EXTRACTED DETAILS */}
                    {result.analysisMode === MODE_JD && jdDetails && (
                        <section
                            aria-label="Job description requirements"
                            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-4"
                        >
                            <h2 className="text-lg font-semibold text-slate-100">
                                Extracted Vacancy Criteria
                            </h2>
                            <div className="grid md:grid-cols-3 gap-4 text-sm">
                                <InfoList
                                    title="Experience Requirements"
                                    items={jdDetails.experienceRequirements}
                                    empty="None explicitly detected"
                                />
                                <InfoList
                                    title="Education Requirements"
                                    items={jdDetails.educationRequirements}
                                    empty="None explicitly detected"
                                />
                                <InfoList
                                    title="Important Keywords"
                                    items={jdDetails.importantKeywords}
                                    empty="No additional keywords"
                                />
                            </div>
                        </section>
                    )}

                    {/* DETECTED SKILLS & RESUME STRUCTURE */}
                    <div className="grid lg:grid-cols-2 gap-6">
                        <PillCard
                            title="All Detected Resume Skills"
                            items={result.detectedSkills}
                            tone="blue"
                            emptyText="No recognized technical skills detected."
                        />

                        <div className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-4">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <Layers className="w-4 h-4 text-sky-400" aria-hidden="true" />
                                    <h2 className="text-lg font-semibold text-slate-100">
                                        Resume Section Structure
                                    </h2>
                                </div>
                                <span className="text-sm font-semibold text-sky-300 tabular-nums">
                                    {typeof result.structureScore === "number" ? `${result.structureScore}%` : "N/A"}
                                </span>
                            </div>

                            {sectionEntries.length === 0 ? (
                                <p className="text-sm text-slate-400">Section breakdown unavailable.</p>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                    {sectionEntries.map(([section, present]) => (
                                        <div
                                            key={section}
                                            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                                                present
                                                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
                                                    : "bg-slate-900/70 border-slate-700/50 text-slate-400"
                                            }`}
                                        >
                                            <span className="capitalize">{section}</span>
                                            <span>{present ? "Present" : "Missing"}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* AI FEEDBACK */}
                    {hasAiFeedback && (
                        <section aria-label="AI Career Feedback" className="space-y-4">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" />
                                <h2 className="text-lg font-semibold text-slate-100">
                                    Qualitative Gemini Feedback
                                </h2>
                            </div>
                            <div className="grid md:grid-cols-2 gap-6">
                                <FeedbackCard title="AI Summary" body={result.aiFeedback.summary} />
                                <FeedbackCard title="Career Advice" body={result.aiFeedback.careerAdvice} />
                                <PillCard
                                    title="AI Highlighted Strengths"
                                    items={result.aiFeedback.strengths}
                                    tone="green"
                                    emptyText="No additional strengths listed."
                                />
                                <PillCard
                                    title="Actionable Suggestions"
                                    items={result.aiFeedback.suggestions}
                                    tone="blue"
                                    emptyText="No suggestions listed."
                                />
                            </div>
                        </section>
                    )}

                    {/* TOP RECOMMENDED ROLES */}
                    {topRecs.length > 0 && (
                        <section
                            aria-label="Matching Job Roles"
                            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-4"
                        >
                            <h2 className="text-lg font-semibold text-slate-100">
                                Best Matching Consolidated Roles
                            </h2>
                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                {topRecs.map((rec, idx) => (
                                    <div
                                        key={rec.roleId || rec.roleKey || idx}
                                        className="rounded-xl bg-[#090D16] border border-slate-400/15 p-4 space-y-2"
                                    >
                                        <p className="text-sm font-semibold text-slate-100 truncate" title={rec.role || rec.title}>
                                            {rec.role || rec.title}
                                        </p>
                                        <p className="text-xl font-bold text-sky-400 tabular-nums">
                                            {typeof rec.matchPercentage === "number"
                                                ? `${rec.matchPercentage}%`
                                                : "Needs review"}
                                        </p>
                                        {rec.matchReason && (
                                            <p className="text-xs text-slate-400 line-clamp-2">
                                                {rec.matchReason}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            )}
        </div>
    );
}

function FeedbackCard({ title, body }) {
    return (
        <div className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-2">
            <h3 className="text-base font-semibold text-slate-100">{title}</h3>
            <p className="text-slate-300 text-sm leading-relaxed">{body}</p>
        </div>
    );
}

function PillCard({ title, items, tone, emptyText }) {
    const toneClasses = {
        blue: "bg-blue-500/15 text-sky-300 border-blue-500/25",
        green: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
        red: "bg-rose-500/15 text-rose-300 border-rose-500/25"
    };
    const list = Array.isArray(items) ? items : [];

    return (
        <div className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-100">{title}</h3>
            {list.length === 0 ? (
                <p className="text-sm text-slate-400">{emptyText || "None"}</p>
            ) : (
                <div className="flex flex-wrap gap-2">
                    {list.map((item, i) => (
                        <span
                            key={`${item}-${i}`}
                            className={`px-2.5 py-1 text-xs font-medium border rounded-full ${toneClasses[tone] || toneClasses.blue}`}
                        >
                            {item}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

function InfoList({ title, items, empty }) {
    const list = Array.isArray(items) ? items : [];
    return (
        <div className="rounded-xl bg-[#090D16] border border-slate-400/15 p-4 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">{title}</h3>
            {list.length === 0 ? (
                <p className="text-xs text-slate-500">{empty}</p>
            ) : (
                <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                    {list.map((item, idx) => (
                        <li key={`${item}-${idx}`}>{item}</li>
                    ))}
                </ul>
            )}
        </div>
    );
}
