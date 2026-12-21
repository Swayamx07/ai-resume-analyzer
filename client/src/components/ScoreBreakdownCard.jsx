import { useState } from "react";
import API from "../api";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileWarning,
  Globe,
  HelpCircle,
  Info,
  Loader2,
  ShieldAlert,
} from "lucide-react";

const MODE_LABELS = {
  role_template: "Target Role Profile",
  general_audit: "General ATS Readiness Audit",
  live_market: "Live Market Benchmark",
  job_description: "Custom Job Description",
};

function PillarMeter({ label, score, max }) {
  const safeScore = typeof score === "number" && Number.isFinite(score) ? score : 0;
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((safeScore / max) * 100))) : 0;

  return (
    <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-[#1D1D1F]">{label}</span>
        <span className="text-xs font-mono font-bold tabular-nums text-[#1D1D1F]">
          {safeScore}
          <span className="text-[#5C5C62] font-normal">/{max}</span>
        </span>
      </div>
      <div className="h-2 rounded-full bg-black/8 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#15803D] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function TagGroup({ title, items, tone = "neutral", emptyMessage }) {
  const list = Array.isArray(items) ? items : [];

  const toneClasses = {
    emerald: "bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]",
    rose: "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]",
    amber: "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]",
    sky: "bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]",
    slate: "bg-[#F5F5F2] border-black/10 text-[#1D1D1F]",
  };

  return (
    <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5C62]">{title}</h3>
        <span className="text-xs font-mono text-[#5C5C62] tabular-nums">{list.length}</span>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-[#75756E]">{emptyMessage}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {list.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${toneClasses[tone] || toneClasses.slate}`}
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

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
  const isGeneralAudit = result.analysisMode === "general_audit";
  const isLiveMarket = result.analysisMode === "live_market";

  const matchedSkills = Array.isArray(result.matchedSkills) ? result.matchedSkills : [];
  const missingSkills = Array.isArray(result.missingSkills) ? result.missingSkills : [];
  const matchedOptional = Array.isArray(result.matchedOptionalSkills)
    ? result.matchedOptionalSkills
    : [];
  const missingOptional = Array.isArray(result.missingOptionalSkills)
    ? result.missingOptionalSkills
    : [];
  const unverifiable = Array.isArray(result.unverifiableRequirements)
    ? result.unverifiableRequirements
    : [];

  const readiness = result.readinessBreakdown || null;
  const pillars = readiness?.breakdown || null;
  const maxPoints = readiness?.maxPoints || {
    structureAndContact: 25,
    quantifiableImpact: 25,
    technicalDepthAndEvidence: 30,
    marketFit: 20,
  };
  const improvements = Array.isArray(readiness?.improvements) ? readiness.improvements : [];

  const primaryScore = isReviewOnly ? null : result.matchScore;

  const handleDownloadPdf = async () => {
    if (!result._id) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await API.get(`/resumes/${result._id}/report`, {
        responseType: "blob",
      });
      const blobUrl = window.URL.createObjectURL(
        new Blob([response.data], { type: "application/pdf" })
      );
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
      className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-6"
    >
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-black/[0.06]">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#B54708]">
              {MODE_LABELS[result.analysisMode] || "Target Role Profile"}
            </span>

            {isReviewOnly ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                Needs Review
              </span>
            ) : isPartial ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                Verified Skills Only (Partial)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Complete Evaluation
              </span>
            )}
          </div>

          <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#1D1D1F] break-words">
            {result.role || "Selected Target"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className={`rounded-2xl border px-5 py-3.5 flex items-baseline gap-3 min-w-[148px] justify-between ${
              isReviewOnly
                ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                : isPartial
                  ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                  : "bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]"
            }`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wider">
              {isReviewOnly ? "Status" : isGeneralAudit ? "Readiness" : "ATS Match"}
            </span>
            {isReviewOnly ? (
              <span className="text-sm font-bold">Needs review</span>
            ) : (
              <span className="text-3xl font-bold tabular-nums">
                {primaryScore}%
              </span>
            )}
          </div>

          {result._id && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-[#F5F5F2] hover:bg-[#E7E7E2] border border-black/10 text-xs font-semibold text-[#1D1D1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] disabled:opacity-60"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Preparing PDF…
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Download PDF Report
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {downloadError && (
        <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm text-[#B91C1C]">
          {downloadError}
        </div>
      )}

      {/* Score Formula & Bar */}
      <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-5 space-y-3.5">
        {isReviewOnly ? (
          <div className="space-y-1.5">
            <p className="text-xl font-bold text-[#B54708]">Requirements need review</p>
            <p className="text-sm text-[#5C5C62] max-w-[68ch]">
              {result.scoreFormulaExplanation ||
                "This target has zero concrete technical skills that can be reliably verified by keyword extraction. Generic items are preserved below for human review."}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-sm font-semibold text-[#1D1D1F]">
                  {result.scoreDisplay ||
                    (isPartial
                      ? "Verified skills match (partial evaluation)"
                      : "Skill alignment match")}
                </span>
                {typeof result.compositeScore === "number" && !isGeneralAudit && (
                  <span className="inline-flex items-center rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-xs font-semibold text-[#166534] tabular-nums">
                    Composite Readiness: {result.compositeScore}/100
                  </span>
                )}
              </div>

              {typeof result.structureScore === "number" && (
                <span className="text-xs text-[#5C5C62] tabular-nums">
                  Structure completeness:{" "}
                  <strong className="text-[#1D1D1F]">{result.structureScore}%</strong>
                </span>
              )}
            </div>

            <div className="w-full h-2.5 bg-black/8 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  isPartial ? "bg-[#F59E0B]" : "bg-[#15803D]"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, Number(primaryScore) || 0))}%` }}
              />
            </div>

            <div className="space-y-1 text-xs text-[#5C5C62] tabular-nums">
              <p className="text-[#1D1D1F] font-medium">
                {result.scoreFormulaExplanation ||
                  `${result.matchedVerifiableCount ?? matchedSkills.length} of ${
                    result.verifiableSkillCount ?? matchedSkills.length + missingSkills.length
                  } concrete technical requirements matched${
                    unverifiable.length > 0
                      ? ` (${unverifiable.length} general traits kept separate for review)`
                      : ""
                  }.`}
              </p>
              {result.compositeFormula && <p>{result.compositeFormula}</p>}
            </div>
          </>
        )}

        {isLiveMarket && result.liveMarketMeta && (
          <div className="flex items-center gap-2 text-xs font-medium text-[#166534] pt-1">
            <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Benchmarked across {result.liveMarketMeta.postingsAnalyzed} active market job posting(s).
            </span>
          </div>
        )}

        {(isPartial || isReviewOnly) && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E]">
            <FileWarning className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Evaluation limitation: generic or broad phrases cannot be auto-matched by category inference and are excluded from the numeric score.
            </span>
          </div>
        )}
      </div>

      {/* General Readiness 4-Pillar Meters */}
      {pillars && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5C62]">
              4-Pillar ATS Readiness Breakdown
            </h3>
            <span className="text-xs font-mono font-semibold text-[#1D1D1F] tabular-nums">
              {readiness.overallScore}/100
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <PillarMeter
              label="Structure & Contact"
              score={pillars.structureAndContact}
              max={maxPoints.structureAndContact}
            />
            <PillarMeter
              label="Quantifiable Impact"
              score={pillars.quantifiableImpact}
              max={maxPoints.quantifiableImpact}
            />
            <PillarMeter
              label="Technical Depth"
              score={pillars.technicalDepthAndEvidence}
              max={maxPoints.technicalDepthAndEvidence}
            />
            <PillarMeter
              label="Market Fit"
              score={pillars.marketFit}
              max={maxPoints.marketFit}
            />
          </div>
        </div>
      )}

      {/* Matched & Missing Skills */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <TagGroup
          title={isGeneralAudit ? "Verified Detected Skills" : "Matched Verifiable Skills"}
          items={matchedSkills}
          tone="emerald"
          emptyMessage="No matched verifiable requirements."
        />
        <TagGroup
          title={isGeneralAudit ? "Readiness Improvement Signals" : "Missing Verifiable Skills"}
          items={missingSkills}
          tone="rose"
          emptyMessage={
            isReviewOnly
              ? "Role requirements need review before listing missing skills."
              : "All verifiable requirements matched."
          }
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
        <div className="space-y-1.5">
          <TagGroup
            title="General & Soft Requirements (For Review)"
            items={unverifiable}
            tone="amber"
            emptyMessage="None"
          />
          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#5C5C62]">
            <HelpCircle className="w-3.5 h-3.5 text-[#B54708] shrink-0" aria-hidden="true" />
            General phrases are kept separate so your numeric percentage only reflects concrete technical skills.
          </p>
        </div>
      )}

      {improvements.length > 0 && !isGeneralAudit && (
        <div className="rounded-2xl bg-[#F5F5F2] border border-black/[0.06] p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#B54708]" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#B54708]">
              Recommended Next Improvements
            </h3>
          </div>
          <ul className="space-y-1.5 text-sm text-[#1D1D1F]">
            {improvements.map((tip, idx) => (
              <li key={`${idx}-${tip}`} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#EB3E2D] shrink-0" aria-hidden="true" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
