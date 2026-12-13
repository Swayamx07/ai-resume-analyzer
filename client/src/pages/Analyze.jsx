import { useEffect, useState } from "react";
import API from "../api";
import HeroBackground from "../components/HeroBackground";

export default function Analyze() {

    const [file, setFile] = useState(null);
    const [role, setRole] = useState("");
    const [selectedJob, setSelectedJob] = useState(null);
    const [jobRoles, setJobRoles] = useState([]);
    const [rolesError, setRolesError] = useState("");
    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [result, setResult] = useState(null);
    const [search, setSearch] = useState("");

    const filteredRoles = jobRoles.filter((job) => {
        const displayName = (job.displayTitle || job.title || "").toLowerCase();
        return displayName.includes(search.toLowerCase());
    });

    useEffect(() => {
        const fetchRoles = async () => {
            try {
                setRolesError("");
                const res = await API.get("/jobs");
                setJobRoles(Array.isArray(res.data) ? res.data : []);
            } catch (err) {
                console.error("Failed to fetch job roles:", err);
                setRolesError("Could not load job roles. Please refresh or check backend connectivity.");
            }
        };

        fetchRoles();
    }, []);

    const handleSubmit = async () => {
        if (!file || !role) {
            setSubmitError("Please upload a PDF resume and select a target job role before analyzing.");
            return;
        }

        const formData = new FormData();
        formData.append("resume", file);
        formData.append("role", selectedJob?.displayTitle || selectedJob?.title || role);
        if (selectedJob?._id) {
            formData.append("roleId", selectedJob._id);
        }
        if (selectedJob?.roleKey) {
            formData.append("roleKey", selectedJob.roleKey);
        }

        setLoading(true);
        setSubmitError("");
        setResult(null);

        try {
            const res = await API.post("/analyze", formData);
            setResult(res.data);
        } catch (err) {
            const msg = err?.response?.data?.message || "Resume analysis failed. Please verify your PDF and try again.";
            setSubmitError(msg);
        } finally {
            setLoading(false);
        }
    };

    const hasAiFeedback = Boolean(result?.aiFeedback && result.aiFeedback.summary);

    return (
        <div className="relative min-h-screen px-6 py-8">

            <HeroBackground />

            <div className="max-w-6xl mx-auto">

                {/* HERO */}
                <div className="text-center space-y-5 mb-10 mt-4">

                    <h1 className="text-5xl md:text-6xl font-semibold tracking-tight leading-tight">
                        Analyze your Resume
                        <br />
                        <span className="text-gray-400">
                            with AI intelligence
                        </span>
                    </h1>

                    <p className="text-gray-400 text-lg max-w-3xl mx-auto">
                        Upload resume → get deterministic ATS score → review skill gaps → discover jobs
                    </p>

                </div>

                {/* FORM */}
                <div className="
                    w-full
                    bg-[#111114]
                    border border-white/10
                    rounded-2xl
                    p-6
                    space-y-4
                    shadow-xl
                ">

                    {/* FILE */}
                    <input
                        type="file"
                        accept=".pdf"
                        onChange={(e) => {
                            setFile(e.target.files[0] || null);
                            setSubmitError("");
                        }}
                        className="
                            w-full
                            p-3
                            rounded-lg
                            bg-[#0b0b0f]
                            border border-white/10
                            text-sm
                        "
                    />

                    {/* SEARCH */}
                    <input
                        type="text"
                        placeholder="Search job role..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="
                            w-full
                            p-3
                            rounded-lg
                            bg-[#0b0b0f]
                            border border-white/10
                            text-sm
                        "
                    />

                    {rolesError && (
                        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                            {rolesError}
                        </div>
                    )}

                    {/* ROLE LIST */}
                    <div className="
                        max-h-52
                        overflow-y-auto
                        border border-white/10
                        rounded-lg
                        bg-[#0b0b0f]
                    ">

                        {filteredRoles.map((job) => {
                            const label = job.displayTitle || job.title;
                            const isSelected = selectedJob?._id
                                ? selectedJob._id === job._id
                                : role === label;
                            return (
                                <div
                                    key={job._id || job.roleKey || label}
                                    onClick={() => {
                                        setSelectedJob(job);
                                        setRole(label);
                                        setSearch(label);
                                        setSubmitError("");
                                    }}
                                    className={`
                                        px-4
                                        py-3
                                        cursor-pointer
                                        hover:bg-white/5
                                        text-sm
                                        transition
                                        flex items-center justify-between gap-2
                                        ${isSelected ? "bg-blue-500/15 text-blue-300" : ""}
                                    `}
                                >
                                    <span>{label}</span>
                                    {job.canReliablyEvaluate === false ? (
                                        <span className="text-xs text-amber-400">
                                            Needs review
                                        </span>
                                    ) : typeof job.verifiableSkillCount === "number" ? (
                                        <span className="text-xs text-gray-500">
                                            {job.verifiableSkillCount} verified skills
                                        </span>
                                    ) : null}
                                </div>
                            );
                        })}

                    </div>

                    {/* SELECTED ROLE */}
                    {role && (
                        <p className="text-sm text-green-400">
                            Selected Role: {role}
                        </p>
                    )}

                    {submitError && (
                        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                            {submitError}
                        </div>
                    )}

                    {/* BUTTON */}
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading}
                        className="
                            w-full
                            py-3
                            rounded-xl
                            bg-blue-600
                            hover:bg-blue-500
                            disabled:opacity-60
                            disabled:cursor-not-allowed
                            transition
                            font-medium
                            text-white
                        "
                    >
                        {loading ? "Analyzing Resume & Generating AI Feedback..." : "Analyze Resume"}
                    </button>

                </div>

                {/* LOADING */}
                {loading && (
                    <div role="status" className="mt-12 text-center text-gray-400 animate-pulse">
                        Extracting skills, scoring requirements, and generating AI feedback...
                    </div>
                )}

                {/* RESULTS */}
                {result && (
                    <div className="mt-12 space-y-6">

                        {/* SCORE */}
                        <div className="
                            bg-[#111114]
                            border border-white/10
                            rounded-2xl
                            p-10
                            text-center
                        ">

                            <p className="text-gray-400 text-sm">
                                {result.evaluationStatus === "PARTIAL_EVALUATION"
                                    ? "Verified Skills Match (Partial Evaluation)"
                                    : "ATS Match Score"}
                            </p>

                            {result.canReliablyEvaluate === false || result.evaluationStatus === "NEEDS_REVIEW" ? (
                                <div className="mt-4 space-y-2">
                                    <h2 className="text-3xl md:text-4xl font-bold text-amber-400">
                                        Requirements need review
                                    </h2>
                                    <p className="text-sm text-gray-400 max-w-xl mx-auto">
                                        This role has zero verifiable technical skills; generic requirements
                                        {result.unverifiableRequirements?.length > 0
                                            ? ` (${result.unverifiableRequirements.join(", ")})`
                                            : ""}
                                        {" "}cannot be reliably evaluated with keyword matching.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <h2 className="text-6xl font-bold mt-3 text-blue-500">
                                        {result.matchScore}%
                                    </h2>
                                    {result.evaluationStatus === "PARTIAL_EVALUATION" && (
                                        <p className="text-sm text-amber-300 mt-1 font-medium">
                                            Verified skills only — partial evaluation
                                        </p>
                                    )}

                                    <div className="
                                        w-full
                                        bg-white/10
                                        h-2
                                        rounded-full
                                        mt-5
                                        overflow-hidden
                                    ">
                                        <div
                                            className="bg-blue-500 h-full"
                                            style={{ width: `${result.matchScore}%` }}
                                        />
                                    </div>

                                    {typeof result.verifiableSkillCount === "number" && (
                                        <p className="text-xs text-gray-400 mt-3">
                                            {result.matchedVerifiableCount ?? 0} of {result.verifiableSkillCount} verifiable skills matched
                                            {result.unverifiableCount > 0
                                                ? ` · ${result.unverifiableCount} unverifiable requirement(s) excluded from score`
                                                : ""}
                                        </p>
                                    )}

                                    {result.needsDataReview && result.unverifiableRequirements?.length > 0 && (
                                        <p className="text-xs text-amber-400/90 mt-2">
                                            Unverifiable requirements needing review: {result.unverifiableRequirements.join(", ")}
                                        </p>
                                    )}
                                </>
                            )}

                        </div>

                        {/* DEGRADED AI MODE BANNER */}
                        {!hasAiFeedback && (
                            <div
                                role="alert"
                                className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                            >
                                <div className="space-y-1">
                                    <h3 className="text-base font-semibold text-amber-300">
                                        AI Feedback Unavailable (Deterministic ATS Score Saved)
                                    </h3>
                                    <p className="text-sm text-amber-100/80">
                                        {result.aiError?.message || "Gemini feedback could not be generated for this request. Your deterministic ATS score and detected skills remain valid."}
                                    </p>
                                </div>
                                {file && role && (
                                    <button
                                        type="button"
                                        onClick={handleSubmit}
                                        disabled={loading}
                                        className="shrink-0 px-4 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-sm font-medium transition disabled:opacity-60"
                                    >
                                        Retry AI Feedback
                                    </button>
                                )}
                            </div>
                        )}

                        {/* DETERMINISTIC SKILLS GRID */}
                        <div className="grid md:grid-cols-2 gap-6">

                            <SkillsCard
                                title="Detected Skills"
                                color="blue"
                                data={result.detectedSkills}
                                emptyText="No matching technical skills detected."
                            />

                            <SkillsCard
                                title="Missing Verifiable Skills"
                                color="red"
                                data={result.missingSkills}
                                emptyText={
                                    result.evaluationStatus === "NEEDS_REVIEW"
                                        ? "Role requirements need review before listing missing technical skills."
                                        : "No missing verifiable technical skills."
                                }
                            />

                        </div>

                        {/* AI FEEDBACK GRID (only when valid AI output is present) */}
                        {hasAiFeedback && (
                            <div className="grid md:grid-cols-2 gap-6">

                                <Card title="AI Summary">
                                    {result.aiFeedback.summary}
                                </Card>

                                <Card title="Career Advice">
                                    {result.aiFeedback.careerAdvice}
                                </Card>

                                <SkillsCard
                                    title="AI Highlighted Strengths"
                                    color="green"
                                    data={result.aiFeedback.strengths}
                                    emptyText="No additional strengths listed."
                                />

                                <SkillsCard
                                    title="Actionable Suggestions"
                                    color="blue"
                                    data={result.aiFeedback.suggestions}
                                    emptyText="No suggestions listed."
                                />

                            </div>
                        )}

                    </div>
                )}

            </div>

        </div>
    );
}

function Card({ title, children }) {
    return (
        <div className="
            bg-[#111114]
            border border-white/10
            rounded-2xl
            p-6
        ">
            <h3 className="text-lg font-semibold mb-2">
                {title}
            </h3>

            <p className="text-gray-400 text-sm leading-relaxed">
                {children}
            </p>
        </div>
    );
}

function SkillsCard({ title, data, color, emptyText }) {

    const colors = {
        blue: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        green: "bg-green-500/10 text-green-400 border-green-500/20",
        red: "bg-red-500/10 text-red-400 border-red-500/20"
    };

    const items = Array.isArray(data) ? data : [];

    return (
        <div className="
            bg-[#111114]
            border border-white/10
            rounded-2xl
            p-6
        ">

            <h3 className="text-lg font-semibold mb-3">
                {title}
            </h3>

            {items.length === 0 ? (
                <p className="text-sm text-gray-500">{emptyText || "None"}</p>
            ) : (
                <div className="flex flex-wrap gap-2">

                    {items.map((item, i) => (
                        <span
                            key={i}
                            className={`
                                px-3
                                py-1
                                text-sm
                                border
                                rounded-full
                                ${colors[color]}
                            `}
                        >
                            {item}
                        </span>
                    ))}

                </div>
            )}

        </div>
    );
}
