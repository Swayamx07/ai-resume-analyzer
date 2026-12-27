import { useState } from "react";
import API from "../api";
import { Download, Eye, FileText, Loader2 } from "lucide-react";

const MODE_LABELS = {
  role_template: "Role Profile",
  general_audit: "General Audit (No JD)",
  live_market: "Live Market Role",
  job_description: "Job Description",
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function StatusChip({ status, reviewOnly, mode }) {
  if (reviewOnly || status === "NEEDS_REVIEW") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
        {mode === "live_market" ? "No live data" : "Benchmark unavailable"}
      </span>
    );
  }
  if (status === "PARTIAL_EVALUATION") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
        Partial role data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
      {mode === "general_audit" ? "Quality audit" : "Skills available"}
    </span>
  );
}

export default function ResumeHistoryTable({ resumes = [], totalCount, onInspect }) {
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  const handleDownloadPdf = async (resumeId) => {
    if (!resumeId) return;
    setDownloadingId(resumeId);
    setDownloadError("");
    try {
      const response = await API.get(`/resumes/${resumeId}/report`, {
        responseType: "blob",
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

  if (resumes.length === 0) {
    return (
      <div className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-10 text-center text-sm text-[#5C5C62]">
        No resume history yet. Run your first analysis to start building history.
      </div>
    );
  }

  return (
    <section
      aria-label="Resume Analyses Table"
      className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-black/[0.06] flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708] mb-0.5">
            Saved Snapshots
          </p>
          <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
            Saved Resume Analyses ({typeof totalCount === "number" ? totalCount : resumes.length})
          </h2>
          <p className="text-xs text-[#5C5C62] mt-0.5">
            Every saved evaluation preserves the exact score and coaching captured at the time you ran it.
          </p>
        </div>
      </div>

      {downloadError && (
        <div role="alert" className="px-6 py-3 bg-[#FEF2F2] border-b border-[#FECACA] text-xs font-medium text-[#B91C1C]">
          {downloadError}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-black/[0.06] bg-[#F9F9F7] text-[11px] font-bold uppercase tracking-wider text-[#5C5C62]">
              <th className="py-3.5 px-6">File</th>
              <th className="py-3.5 px-4">Target / Mode</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4 text-right">Score</th>
              <th className="py-3.5 px-4">Date</th>
              <th className="py-3.5 px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05] text-sm">
            {resumes.map((r) => {
              const isReviewOnly =
                r.evaluationStatus === "NEEDS_REVIEW" ||
                r.canReliablyEvaluate === false ||
                r.matchScore === null ||
                r.matchScore === undefined;
              const parsedDate = new Date(r.createdAt);
              const dateLabel = !Number.isNaN(parsedDate.getTime())
                ? dateFormatter.format(parsedDate)
                : "—";

              return (
                <tr key={r._id || `${r.fileName}-${r.createdAt}`} className="hover:bg-[#F9F9F7]/70 transition-colors">
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#F5F5F2] border border-black/[0.06] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-[#1D1D1F]" aria-hidden="true" />
                      </span>
                      <span className="font-semibold text-[#1D1D1F] max-w-[200px] truncate" title={r.fileName}>
                        {r.fileName || "Resume.pdf"}
                      </span>
                    </div>
                  </td>

                  <td className="py-4 px-4">
                    <p className="font-medium text-[#1D1D1F] max-w-[220px] truncate" title={r.role}>
                      {r.role || "Selected Target"}
                    </p>
                    <p className="text-[11px] font-semibold text-[#B54708]">
                      {MODE_LABELS[r.analysisMode] || "Role Profile"}
                    </p>
                  </td>

                  <td className="py-4 px-4">
                    <StatusChip status={r.evaluationStatus} reviewOnly={isReviewOnly} mode={r.analysisMode} />
                  </td>

                  <td className="py-4 px-4 text-right font-mono font-bold tabular-nums text-[#1D1D1F]">
                    {isReviewOnly ? "—" : `${r.matchScore}%`}
                  </td>

                  <td className="py-4 px-4 text-xs text-[#5C5C62] whitespace-nowrap tabular-nums">
                    {dateLabel}
                  </td>

                  <td className="py-4 px-6">
                    <div className="flex items-center justify-end gap-2">
                      {typeof onInspect === "function" && (
                        <button
                          type="button"
                          onClick={() => onInspect(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F5F2] hover:bg-[#E7E7E2] border border-black/8 px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Breakdown
                        </button>
                      )}
                      {r._id && (
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(r._id)}
                          disabled={downloadingId === r._id}
                          aria-label={`Download PDF report for ${r.fileName || "resume"}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
                        >
                          {downloadingId === r._id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          PDF
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
