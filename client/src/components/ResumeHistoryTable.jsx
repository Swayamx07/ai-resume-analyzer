import { useState } from "react";
import { Download, Eye } from "lucide-react";
import API from "../api";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric"
});

function ResumeHistoryTable({ resumes, onInspect }) {
    const [downloadingId, setDownloadingId] = useState(null);
    const [downloadError, setDownloadError] = useState("");

    const handleDownloadPdf = async (resumeId) => {
        if (!resumeId) return;
        setDownloadingId(resumeId);
        setDownloadError("");
        try {
            const response = await API.get(`/resumes/${resumeId}/report`, {
                responseType: "blob"
            });
            const blobUrl = window.URL.createObjectURL(
                new Blob([response.data], { type: "application/pdf" })
            );
            const link = document.createElement("a");
            link.href = blobUrl;
            link.setAttribute("download", `ats-report-${resumeId}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(blobUrl);
        } catch {
            setDownloadError("Could not download PDF report. Please try again.");
        } finally {
            setDownloadingId(null);
        }
    };

    return (
        <section
            aria-label="Resume Analyses Table"
            className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 space-y-4"
        >
            <div>
                <h2 className="text-xl font-semibold text-slate-100">
                    Saved Resume Analyses ({resumes.length})
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                    Historical analyses retain their original recorded scores and role evaluations.
                </p>
            </div>

            {downloadError && (
                <p role="alert" className="text-xs text-rose-300">
                    {downloadError}
                </p>
            )}

            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-slate-700/80 text-slate-400 text-xs uppercase tracking-wider">
                            <th className="py-3 pr-4">File</th>
                            <th className="py-3 pr-4">Target / Mode</th>
                            <th className="py-3 pr-4">Score & Status</th>
                            <th className="py-3 pr-4">Date</th>
                            <th className="py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                        {resumes.map((r) => {
                            const isReviewOnly =
                                r.evaluationStatus === "NEEDS_REVIEW" ||
                                r.canReliablyEvaluate === false ||
                                r.matchScore === null ||
                                r.matchScore === undefined;
                            const isPartial = !isReviewOnly && r.evaluationStatus === "PARTIAL_EVALUATION";
                            const parsedDate = new Date(r.createdAt);

                            return (
                                <tr key={r._id || `${r.fileName}-${r.createdAt}`} className="hover:bg-slate-800/35">
                                    <td className="py-3.5 pr-4 font-medium text-slate-200 max-w-[200px] truncate" title={r.fileName}>
                                        {r.fileName || "Resume.pdf"}
                                    </td>

                                    <td className="py-3.5 pr-4 text-slate-300">
                                        <div className="max-w-[220px] truncate" title={r.role}>
                                            {r.role || "Selected Target"}
                                        </div>
                                        <span className="text-[11px] text-slate-500">
                                            {r.analysisMode === "job_description" ? "Job Description" : "Role Profile"}
                                        </span>
                                    </td>

                                    <td className="py-3.5 pr-4 tabular-nums">
                                        {isReviewOnly ? (
                                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                                Needs review
                                            </span>
                                        ) : isPartial ? (
                                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                                {r.matchScore}% (Verified only)
                                            </span>
                                        ) : (
                                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                                {r.matchScore}%
                                            </span>
                                        )}
                                    </td>

                                    <td className="py-3.5 pr-4 text-slate-400 whitespace-nowrap tabular-nums">
                                        {!Number.isNaN(parsedDate.getTime())
                                            ? dateFormatter.format(parsedDate)
                                            : "—"}
                                    </td>

                                    <td className="py-3.5 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-2">
                                            {typeof onInspect === "function" && (
                                                <button
                                                    type="button"
                                                    onClick={() => onInspect(r)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                                >
                                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>Breakdown</span>
                                                </button>
                                            )}

                                            {r._id && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadPdf(r._id)}
                                                    disabled={downloadingId === r._id}
                                                    aria-label={`Download PDF report for ${r.fileName || "resume"}`}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-xs font-medium text-sky-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
                                                >
                                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>{downloadingId === r._id ? "…" : "PDF"}</span>
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {resumes.length === 0 && (
                    <p className="text-slate-400 mt-4 text-sm">No resume history yet.</p>
                )}
            </div>
        </section>
    );
}

export default ResumeHistoryTable;
