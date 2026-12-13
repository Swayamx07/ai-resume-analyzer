import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileWarning, Info } from "lucide-react";
import API from "../api";

export default function ScoreBreakdownCard({ result }) {
    const [downloading, setDownloading] = useState(false);
    const [downloadError, setDownloadError] = useState("");

    if (!result) return null;

    const isReviewOnly =
        result.canReliablyEvaluate === false ||
        result.evaluationStatus === "NEEDS_REVIEW" ||
        result.matchScore === null ||
        result.matchScore === undefined;

    const isPartial = !isReviewOnly && result.evaluationStatus === "PARTIAL_EVALUATION";

    const matchedSkills = Array.isArray(result.matchedSkills) ? result.matchedSkills : [];
    const missingSkills = Array.isArray(result.missingSkills) ? result.missingSkills : [];
    const matchedOptional = Array.isArray(result.matchedOptionalSkills) ? result.matchedOptionalSkills : [];
    const missingOptional = Array.isArray(result.missingOptionalSkills) ? result.missingOptionalSkills : [];
    const unverifiable = Array.isArray(result.unverifiableRequirements) ? result.unverifiableRequirements : [];

    const handleDownloadPdf = async () => {
        if (!result._id) return;
        setDownloading(true);
        setDownloadError("");
        try {
            const response = await API.get(`/resumes/${result._id}/report`, {
                responseType: "blob"
            });
            const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
            const link = document.createElement("a");
            link.href = blobUrl;
            link.setAttribute("download", `ats-report-${result._id}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(blobUrl);
        } catch {
            setDownloadError("Could not download PDF report. Please try again.");
        } finally {
            setDownloading(false);
        }
    };

    return (
        <section
            aria-label="Explainable ATS Score Breakdown"
            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 md:p-8 space-y-6"
        >
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-medium text-slate-400">
                            {result.analysisMode === "job_description" ? "Custom Job Description" : "Consolidated Role Profile"}
                        </span>
                        {isReviewOnly ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                Needs Review
                            </span>
                        ) : isPartial ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                <Info className="w-3.5 h-3.5" aria-hidden="true" />
                                Verified Skills Only (Partial)
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Complete Evaluation
                            </span>
                        )}
                    </div>

                    <h2 className="text-2xl font-semibold text-slate-50 break-words">
                        {result.role || "Selected Target"}
                    </h2>

                    {result.roleKey && (
                        <p className="text-xs text-slate-400">
                            Role key: <code className="text-slate-300">{result.roleKey}</code>
                            {Array.isArray(result.roleSourceRows) && result.roleSourceRows.length > 0 && (
                                <span> (CSV rows {result.roleSourceRows.join(", ")})</span>
                            )}
                        </p>
                    )}
                </div>

                {result._id && (
                    <button
                        type="button"
                        onClick={handleDownloadPdf}
                        disabled={downloading}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/50 text-sm font-medium text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60 shrink-0"
                    >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        {downloading ? "Preparing PDF…" : "Download PDF Report"}
                    </button>
                )}
            </div>

            {downloadError && (
                <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
                    {downloadError}
                </div>
            )}

            {/* Score Metric & Formula */}
            <div className="rounded-xl bg-[#090d16]/80 border border-slate-700/60 p-5 md:p-6 space-y-4">
                {isReviewOnly ? (
                    <div className="space-y-2">
                        <p className="text-2xl md:text-3xl font-bold text-amber-300">
                            Requirements need review
                        </p>
                        <p className="text-sm text-slate-300 max-w-[68ch]">
                            {result.scoreFormulaExplanation ||
                                "This target has zero concrete technical skills that can be reliably verified by keyword extraction. Generic items are preserved below for human review."}
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
                            <div className="flex items-baseline gap-3">
                                <span className="text-5xl font-bold tracking-tight text-sky-400 tabular-nums">
                                    {result.matchScore}%
                                </span>
                                <span className="text-sm font-medium text-slate-300">
                                    {isPartial ? "Verified skills match (partial evaluation)" : "Deterministic skill match"}
                                </span>
                            </div>
                            {typeof result.structureScore === "number" && (
                                <span className="text-sm text-slate-400 tabular-nums">
                                    Structure completeness: <strong className="text-slate-200">{result.structureScore}%</strong>
                                </span>
                            )}
                        </div>

                        <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-[width] duration-300 ${
                                    isPartial ? "bg-amber-400" : "bg-sky-500"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, Number(result.matchScore) || 0))}%` }}
                            />
                        </div>

                        <p className="text-sm text-slate-300 tabular-nums">
                            {result.scoreFormulaExplanation ||
                                `${result.matchedVerifiableCount ?? matchedSkills.length} of ${result.verifiableSkillCount ?? (matchedSkills.length + missingSkills.length)} verifiable concrete requirements matched${
                                    unverifiable.length > 0 ? ` (${unverifiable.length} unverifiable excluded from denominator)` : ""
                                }.`}
                        </p>
                    </>
                )}

                {(isPartial || isReviewOnly) && (
                    <div className="flex items-start gap-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 px-3.5 py-2.5 text-xs text-amber-200">
                        <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
                        <span>
                            Evaluation limitation: generic or broad phrases cannot be auto-matched by category inference and are excluded from the numeric score.
                        </span>
                    </div>
                )}
            </div>

            {/* Requirement Breakdown Lists */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <TagGroup
                    title="Matched Verifiable Skills"
                    items={matchedSkills}
                    tone="emerald"
                    emptyMessage="No matched verifiable requirements."
                />
                <TagGroup
                    title="Missing Verifiable Skills"
                    items={missingSkills}
                    tone="rose"
                    emptyMessage={isReviewOnly ? "Role requirements need review before listing missing skills." : "All verifiable requirements matched."}
                />
                {(matchedOptional.length > 0 || missingOptional.length > 0) && (
                    <>
                        <TagGroup
                            title="Matched Preferred Skills"
                            items={matchedOptional}
                            tone="sky"
                            emptyMessage="None matched."
                        />
                        <TagGroup
                            title="Missing Preferred Skills"
                            items={missingOptional}
                            tone="slate"
                            emptyMessage="All preferred skills matched."
                        />
                    </>
                )}
            </div>

            {unverifiable.length > 0 && (
                <TagGroup
                    title="Unverifiable / Generic Requirements (Excluded from Score)"
                    items={unverifiable}
                    tone="amber"
                    emptyMessage="None"
                />
            )}
        </section>
    );
}

function TagGroup({ title, items, tone, emptyMessage }) {
    const toneClasses = {
        emerald: "bg-emerald-500/10 text-emerald-300 border-emerald-500/25",
        rose: "bg-rose-500/10 text-rose-300 border-rose-500/25",
        amber: "bg-amber-500/10 text-amber-300 border-amber-500/25",
        sky: "bg-sky-500/10 text-sky-300 border-sky-500/25",
        slate: "bg-slate-700/40 text-slate-300 border-slate-600/40"
    };

    return (
        <div className="rounded-xl bg-[#090d16]/60 border border-slate-700/50 p-4 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
            {items.length === 0 ? (
                <p className="text-xs text-slate-400">{emptyMessage}</p>
            ) : (
                <div className="flex flex-wrap gap-1.5">
                    {items.map((item, idx) => (
                        <span
                            key={`${item}-${idx}`}
                            className={`px-2.5 py-1 text-xs font-medium rounded-full border ${toneClasses[tone]}`}
                        >
                            {item}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
