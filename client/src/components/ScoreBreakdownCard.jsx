import { useState } from "react";
import API from "../api";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileWarning,
  Globe,
  HelpCircle,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

const MODE_LABELS = {
  role_template: "Job Role Profile",
  general_audit: "General Audit (No JD)",
  live_market: "Live Market Role",
  job_description: "Custom Job Description",
};

function DimensionCard({ label, value, subtitle, tone = "default" }) {
  const toneStyles = {
    emerald: "bg-[#DCFCE7]/60 border-[#BBF7D0] text-[#166534]",
    amber: "bg-[#FEF3C7]/70 border-[#FDE68A] text-[#92400E]",
    rose: "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]",
    default: "bg-[#F9F9F7] border-black/[0.06] text-[#1D1D1F]",
  };

  return (
    <div className={`rounded-2xl border p-4 space-y-1.5 ${toneStyles[tone] || toneStyles.default}`}>
      <p className="text-[11px] font-bold uppercase tracking-wider opacity-85">{label}</p>
      <p className="text-2xl font-bold font-mono tabular-nums">{value}</p>
      <p className="text-[11px] opacity-80 leading-snug">{subtitle}</p>
    </div>
  );
}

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

function TagGroup({ title, items, tone = "neutral", emptyMessage, hint }) {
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

      {hint && <p className="text-[11px] text-[#5C5C62]">{hint}</p>}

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

  const isGeneralAudit = result.analysisMode === "general_audit";
  const isLiveMarket = result.analysisMode === "live_market";
  const isNoLiveData = isLiveMarket && result.liveMarketMeta?.status === "no_live_data";

  const isBenchmarkUnavailable =
    isNoLiveData ||
    (!isGeneralAudit &&
      (result.canReliablyEvaluate === false ||
        result.evaluationStatus === "NEEDS_REVIEW" ||
        result.matchScore === null ||
        result.matchScore === undefined));

  const isPartial = !isGeneralAudit && !isBenchmarkUnavailable && result.evaluationStatus === "PARTIAL_EVALUATION";

  const roleMatchValue = isGeneralAudit
    ? null
    : typeof result.roleMatchScore === "number"
      ? result.roleMatchScore
      : !isBenchmarkUnavailable
        ? result.matchScore
        : null;

  const readiness = result.readinessBreakdown || null;
  const resumeQuality =
    typeof result.resumeQualityScore === "number"
      ? result.resumeQualityScore
      : typeof readiness?.resumeQualityScore === "number"
        ? readiness.resumeQualityScore
        : null;
  const evidenceStrength =
    typeof result.evidenceStrengthScore === "number"
      ? result.evidenceStrengthScore
      : typeof readiness?.evidenceStrengthScore === "number"
        ? readiness.evidenceStrengthScore
        : null;
  const generalReadiness =
    typeof result.generalReadinessScore === "number"
      ? result.generalReadinessScore
      : typeof result.readinessScore === "number"
        ? result.readinessScore
        : typeof readiness?.overallScore === "number"
          ? readiness.overallScore
          : null;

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

  const classification = readiness?.skillClassification || {};
  const detectedSkills = Array.isArray(result.detectedSkills) ? result.detectedSkills : [];
  const evidenceBackedSkills = Array.isArray(result.evidenceBackedSkills) && result.evidenceBackedSkills.length > 0
    ? result.evidenceBackedSkills
    : Array.isArray(classification.evidenceBackedSkills)
      ? classification.evidenceBackedSkills
      : [];
  const listedOnlySkills = Array.isArray(result.listedOnlySkills)
    ? result.listedOnlySkills
    : Array.isArray(classification.listedOnlySkills)
      ? classification.listedOnlySkills
      : [];
  const independentlyVerifiedSkills = Array.isArray(result.independentlyVerifiedSkills)
    ? result.independentlyVerifiedSkills
    : [];

  const pillars = readiness?.breakdown || null;
  const maxPoints = readiness?.maxPoints || {
    structureAndContact: 25,
    quantifiableImpact: 25,
    technicalDepthAndEvidence: 30,
    marketFit: 20,
  };
  const improvements = Array.isArray(readiness?.improvements) ? readiness.improvements : [];
  const explanation = result.scoreExplanation || null;
  const expDetails = result.experienceDetails || null;

  const headlineScore = isGeneralAudit
    ? generalReadiness ?? result.matchScore
    : roleMatchValue;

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
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#B54708]">
              {MODE_LABELS[result.analysisMode] || "Job Role Profile"}
            </span>

            {isNoLiveData ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                No live data
              </span>
            ) : isBenchmarkUnavailable ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                Benchmark unavailable
              </span>
            ) : isLiveMarket ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                <Globe className="w-3 h-3" aria-hidden="true" />
                Live market data
              </span>
            ) : isPartial ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                Partial role data
              </span>
            ) : isGeneralAudit ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Independent Quality Audit
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                Skills available
              </span>
            )}
          </div>

          <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#1D1D1F] break-words">
            {result.role || "Selected Target"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {result._id && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#F5F5F2] hover:bg-[#E7E7E2] border border-black/10 text-xs font-semibold text-[#1D1D1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] disabled:opacity-60"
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

      {/* 4 Separated Scoring Dimensions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <DimensionCard
          label="Role Match Score"
          value={
            isGeneralAudit
              ? "N/A"
              : typeof roleMatchValue === "number"
                ? `${roleMatchValue}%`
                : isNoLiveData
                  ? "No data"
                  : "Unavailable"
          }
          subtitle={
            isGeneralAudit
              ? "No target role/JD selected"
              : isBenchmarkUnavailable
                ? "Insufficient concrete role data"
                : `${matchedSkills.length} matched requirement(s)`
          }
          tone={
            isGeneralAudit
              ? "default"
              : isBenchmarkUnavailable
                ? "rose"
                : isPartial
                  ? "amber"
                  : "emerald"
          }
        />

        <DimensionCard
          label="Resume Quality Score"
          value={typeof resumeQuality === "number" ? `${resumeQuality}/100` : `${result.structureScore ?? 0}%`}
          subtitle="Structure, contact header, metrics & timelines"
          tone={typeof resumeQuality === "number" && resumeQuality >= 70 ? "emerald" : "default"}
        />

        <DimensionCard
          label="Evidence Strength"
          value={typeof evidenceStrength === "number" ? `${evidenceStrength}/100` : "Legacy"}
          subtitle={
            evidenceBackedSkills.length > 0 || detectedSkills.length > 0
              ? `${evidenceBackedSkills.length}/${detectedSkills.length} skills backed by project/work proof`
              : "Project and experience context depth"
          }
          tone={
            typeof evidenceStrength === "number" && evidenceStrength >= 65
              ? "emerald"
              : typeof evidenceStrength === "number" && evidenceStrength < 40
                ? "amber"
                : "default"
          }
        />

        <DimensionCard
          label="General Career Readiness"
          value={typeof generalReadiness === "number" ? `${generalReadiness}/100` : "Legacy"}
          subtitle="Holistic structure, proof & technical breadth"
          tone={typeof generalReadiness === "number" && generalReadiness >= 70 ? "emerald" : "default"}
        />
      </div>

      {/* Formula & Limitations Banner */}
      <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-5 space-y-3">
        {isBenchmarkUnavailable && !isGeneralAudit ? (
          <div className="space-y-1.5">
            <p className="text-lg font-bold text-[#B91C1C]">
              {isNoLiveData ? "No live data retrieved" : "Benchmark unavailable for this catalog role"}
            </p>
            <p className="text-sm text-[#5C5C62] max-w-[74ch]">
              {result.scoreFormulaExplanation ||
                "Insufficient verifiable requirements exist to issue a numeric role suitability percentage. Review your Resume Quality and Evidence Strength above, or switch to Custom Job Description or General Audit."}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
              <span className="text-sm font-semibold text-[#1D1D1F]">
                {result.scoreDisplay ||
                  (isGeneralAudit
                    ? `${headlineScore}/100 (General Career Readiness)`
                    : isPartial
                      ? `${headlineScore}% (Concrete skills only)`
                      : `${headlineScore}%`)}
              </span>

              {typeof result.compositeScore === "number" && !isGeneralAudit && (
                <span className="inline-flex items-center rounded-full bg-white border border-black/10 px-2.5 py-0.5 text-xs font-semibold text-[#1D1D1F] tabular-nums">
                  Disclosed Combined Score: {result.compositeScore}/100
                </span>
              )}
            </div>

            {typeof headlineScore === "number" && (
              <div className="w-full h-2.5 bg-black/8 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    isPartial ? "bg-[#F59E0B]" : "bg-[#15803D]"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, Number(headlineScore) || 0))}%` }}
                />
              </div>
            )}

            <div className="space-y-1 text-xs text-[#5C5C62] tabular-nums">
              {result.scoreFormulaExplanation && (
                <p className="text-[#1D1D1F] font-medium">{result.scoreFormulaExplanation}</p>
              )}
              {result.compositeFormula && <p>{result.compositeFormula}</p>}
            </div>
          </>
        )}

        {isLiveMarket && result.liveMarketMeta && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#1D1D1F] pt-1">
            <Globe className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
            <span>
              <strong>{result.liveMarketMeta.dataLabel || (isNoLiveData ? "No live data" : "Live market data")}</strong>
              {result.liveMarketMeta.postingsAnalyzed > 0
                ? ` · Analyzed ${result.liveMarketMeta.postingsAnalyzed} posting(s) from ${(result.liveMarketMeta.providers || []).join(", ")}`
                : ""}
              {result.liveMarketMeta.retrievedAt
                ? ` · Retrieved ${new Date(result.liveMarketMeta.retrievedAt).toLocaleString()}`
                : ""}
            </span>
          </div>
        )}

        {expDetails && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C5C62] pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#B54708]" aria-hidden="true" />
              Experience detected:{" "}
              <strong className="text-[#1D1D1F]">
                {expDetails.estimatedMonths > 0
                  ? `${expDetails.estimatedYears} yr(s) (${expDetails.estimatedMonths} mo)`
                  : "No dated span found"}
              </strong>
            </span>
            <span>· Projects parsed: <strong className="text-[#1D1D1F]">{expDetails.projectCount ?? 0}</strong></span>
            {expDetails.internshipDetected && (
              <span className="rounded-md bg-white border border-black/10 px-2 py-0.5 text-[11px] font-medium text-[#1D1D1F]">
                Internship detected
              </span>
            )}
          </div>
        )}

        {(isPartial || isBenchmarkUnavailable) && (
          <div className="flex items-start gap-2 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E]">
            <FileWarning className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Broad non-technical phrases are excluded from skill ratios, and incomplete roles never receive fabricated match scores.
            </span>
          </div>
        )}

        <p className="text-[11px] text-[#75756E] pt-1">
          {explanation?.disclaimer ||
            "Independent deterministic assessment calculated from your PDF structure and skill evidence. External AI coaching (when consented) never alters ATS scores."}
        </p>
      </div>

      {/* 4-Pillar Meters (General Readiness Breakdown) */}
      {pillars && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5C62]">
              Readiness Pillar Breakdown
            </h3>
            <span className="text-xs font-mono font-semibold text-[#1D1D1F] tabular-nums">
              {generalReadiness ?? readiness.overallScore}/100
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <PillarMeter
              label="Structure & Contact"
              score={pillars.structureAndContact}
              max={maxPoints.structureAndContact}
            />
            <PillarMeter
              label="Impact & Timelines"
              score={pillars.quantifiableImpact}
              max={maxPoints.quantifiableImpact}
            />
            <PillarMeter
              label="Evidence Depth"
              score={pillars.technicalDepthAndEvidence}
              max={maxPoints.technicalDepthAndEvidence}
            />
            <PillarMeter
              label="Technical & Role Fit"
              score={pillars.marketFit}
              max={maxPoints.marketFit}
            />
          </div>
        </div>
      )}

      {/* 3-Tier Skill Classification */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C5C62]">
            Skill Evidence Classification
          </h3>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5C5C62]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#5C5C62]" aria-hidden="true" />
            Independently Verified Skills: {independentlyVerifiedSkills.length} (requires external assessment)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TagGroup
            title="Evidence-Backed Skills (Projects / Experience)"
            hint="Supported inside concrete project or work experience bullets."
            items={evidenceBackedSkills}
            tone="emerald"
            emptyMessage="No skills substantiated inside project or work bullets yet."
          />
          <TagGroup
            title="Listed-Only Skills (Keyword Section Only)"
            hint="Detected on your resume without supporting implementation context."
            items={listedOnlySkills}
            tone="amber"
            emptyMessage="All detected skills appear with project/work context."
          />
        </div>
      </div>

      {/* Role Matched & Missing Skills */}
      {!isGeneralAudit && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TagGroup
            title="Matched Role Requirements"
            items={matchedSkills}
            tone="emerald"
            emptyMessage="No concrete role requirements matched."
          />
          <TagGroup
            title="Missing Role Requirements"
            items={missingSkills}
            tone="rose"
            emptyMessage={
              isBenchmarkUnavailable
                ? "Target benchmark unavailable before listing gaps."
                : "All concrete requirements matched."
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
      )}

      {unverifiable.length > 0 && (
        <div className="space-y-1.5">
          <TagGroup
            title="Broad & Unverifiable Requirements (Excluded From Ratio)"
            items={unverifiable}
            tone="amber"
            emptyMessage="None"
          />
          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#5C5C62]">
            <HelpCircle className="w-3.5 h-3.5 text-[#B54708] shrink-0" aria-hidden="true" />
            Non-specific items are separated so missing concrete tools are never masked by vague requirements.
          </p>
        </div>
      )}

      {/* Detailed Transparent Factor Audit */}
      {explanation && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FactorList
            title="Positive Factors"
            items={explanation.positiveFactors}
            tone="emerald"
          />
          <FactorList
            title="What Reduced Score"
            items={explanation.negativeFactors}
            tone="rose"
          />
          <FactorList
            title="Limitations & Unevaluated"
            items={explanation.unevaluatedFactors}
            tone="amber"
          />
        </div>
      )}

      {improvements.length > 0 && !isGeneralAudit && (
        <div className="rounded-2xl bg-[#F5F5F2] border border-black/[0.06] p-5 space-y-2">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[#B54708]" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#B54708]">
              Actionable Recommendations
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

function FactorList({ title, items, tone }) {
  const list = Array.isArray(items) ? items : [];
  const badge =
    tone === "emerald"
      ? "text-[#166534]"
      : tone === "rose"
        ? "text-[#B91C1C]"
        : "text-[#92400E]";
  return (
    <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2">
      <h3 className={`text-xs font-bold uppercase tracking-wider ${badge}`}>{title}</h3>
      {list.length === 0 ? (
        <p className="text-xs text-[#75756E]">None flagged</p>
      ) : (
        <ul className="space-y-1 text-xs text-[#5C5C62] list-disc list-inside leading-relaxed">
          {list.map((item, idx) => (
            <li key={`${idx}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
