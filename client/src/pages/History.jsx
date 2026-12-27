import { useEffect, useId, useState } from "react";
import API from "../api";
import ScoreTrendChart from "../components/ScoreTrendChart";
import ResumeHistoryTable from "../components/ResumeHistoryTable";
import ScoreBreakdownCard from "../components/ScoreBreakdownCard";
import CoachingFeedbackSection from "../components/CoachingFeedbackSection";
import { BlurReveal, HeroBlurMount } from "../components/MotionReveal";
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Info,
  Loader2,
  X,
} from "lucide-react";

const PAGE_SIZE = 15;

export default function History() {
  const baseSelectId = useId();
  const targetSelectId = useId();

  const [resumes, setResumes] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [baseId, setBaseId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState("");
  const [comparison, setComparison] = useState(null);

  const [inspectedResume, setInspectedResume] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshingCoaching, setRefreshingCoaching] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadPage = async () => {
      try {
        const res = await API.get("/resumes", {
          params: { page, limit: PAGE_SIZE, summary: true },
        });
        if (!mounted) return;
        const payload = res.data;
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : [];
        setResumes(list);
        setTotalPages(typeof payload?.totalPages === "number" ? payload.totalPages : 1);
        setTotalCount(typeof payload?.total === "number" ? payload.total : list.length);
        setError("");
        if (list.length >= 2) {
          setBaseId((prev) => prev || list[1]._id);
          setTargetId((prev) => prev || list[0]._id);
        }
      } catch (err) {
        if (!mounted) return;
        setError(err?.response?.data?.message || "Failed to load resume history.");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadPage();
    return () => {
      mounted = false;
    };
  }, [page]);

  useEffect(() => {
    if (!inspectedResume) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setInspectedResume(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspectedResume]);

  const handleInspectRow = async (summaryRow) => {
    if (!summaryRow?._id) return;
    setInspectedResume(summaryRow);
    setDetailLoading(true);
    try {
      const res = await API.get(`/resumes/${summaryRow._id}`);
      if (res?.data) {
        setInspectedResume(res.data);
      }
    } catch {
      // Keep summary data visible if detail request fails
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRefreshModalCoaching = async ({ aiConsent = true, useGroq = true } = {}) => {
    if (!inspectedResume?._id) return;
    setRefreshingCoaching(true);
    try {
      const res = await API.post(`/resumes/${inspectedResume._id}/refresh-coaching`, {
        aiConsent: Boolean(aiConsent),
        useGroq: Boolean(useGroq),
      });
      if (res?.data) {
        setInspectedResume(res.data);
        setResumes((prev) =>
          prev.map((item) =>
            item._id === res.data._id
              ? {
                  ...item,
                  aiFeedback: res.data.aiFeedback,
                  aiProvider: res.data.aiProvider,
                  aiModel: res.data.aiModel,
                  aiProcessingStatus: res.data.aiProcessingStatus,
                }
              : item
          )
        );
      }
    } finally {
      setRefreshingCoaching(false);
    }
  };

  const handleCompare = async (e) => {
    e.preventDefault();
    if (!baseId || !targetId || baseId === targetId) {
      setCompareError("Select two distinct resume snapshots to compare.");
      return;
    }

    setComparing(true);
    setCompareError("");
    setComparison(null);

    try {
      const res = await API.get("/resumes/compare", {
        params: { baseId, targetId },
      });
      setComparison(res.data);
    } catch (err) {
      setCompareError(
        err?.response?.data?.message || "Could not compare selected evaluations."
      );
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-8">
      <HeroBlurMount blur={10}>
        <header className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-[#B54708]">
            Evaluation Archive
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-tight text-[#1D1D1F]">
            Resume History & Comparisons
          </h1>
          <p className="text-sm text-[#5C5C62] max-w-2xl">
            Review derived score snapshots, compare versions side by side, and export formatted PDF reports—original resumes and PII are never stored.
          </p>
        </header>
      </HeroBlurMount>

      {error && (
        <div role="alert" className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#B91C1C] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          <div className="h-64 rounded-[28px] bg-white border border-black/[0.06] animate-pulse" />
          <div className="h-48 rounded-[28px] bg-white border border-black/[0.06] animate-pulse" />
        </div>
      ) : (
        <>
          <BlurReveal delay={0.04} blur={10}>
            <ScoreTrendChart resumes={resumes} />
          </BlurReveal>

          {resumes.length >= 2 && (
            <BlurReveal delay={0.08} blur={10}>
              <section
                aria-label="Compare resume evaluations"
                className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-6"
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708] mb-1">
                    Snapshot Diff
                  </p>
                  <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                    Compare two evaluations
                  </h2>
                </div>

                <form onSubmit={handleCompare} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5 space-y-1.5">
                    <label htmlFor={baseSelectId} className="block text-xs font-semibold text-[#1D1D1F]">
                      Baseline Evaluation
                    </label>
                    <select
                      id={baseSelectId}
                      value={baseId}
                      onChange={(e) => setBaseId(e.target.value)}
                      className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3.5 py-2.5 text-xs sm:text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                    >
                      {resumes.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.role || "Target Role"} — {r.fileName || "Resume.pdf"} (
                          {typeof r.matchScore === "number" ? `${r.matchScore}%` : "Unavailable"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-5 space-y-1.5">
                    <label htmlFor={targetSelectId} className="block text-xs font-semibold text-[#1D1D1F]">
                      Target Evaluation
                    </label>
                    <select
                      id={targetSelectId}
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full rounded-xl bg-[#F5F5F2] border border-black/10 px-3.5 py-2.5 text-xs sm:text-sm text-[#1D1D1F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                    >
                      {resumes.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.role || "Target Role"} — {r.fileName || "Resume.pdf"} (
                          {typeof r.matchScore === "number" ? `${r.matchScore}%` : "Unavailable"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={comparing || !baseId || !targetId || baseId === targetId}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#131312] hover:bg-[#272724] disabled:opacity-50 text-[#F5F5F0] text-xs font-semibold py-2.5 px-4 transition-colors"
                    >
                      {comparing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          Comparing…
                        </>
                      ) : (
                        <>
                          <GitCompare className="w-4 h-4 text-[#77D896]" aria-hidden="true" />
                          Compare
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {compareError && (
                  <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                    {compareError}
                  </p>
                )}

                {comparison && (
                  <div className="space-y-5 pt-4 border-t border-black/[0.06]">
                    <div className="grid sm:grid-cols-3 gap-4">
                      <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C5C62]">
                          Baseline
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#1D1D1F] truncate">
                          {comparison.base?.role}
                        </p>
                        <p className="text-xs text-[#5C5C62] truncate">{comparison.base?.fileName}</p>
                        <p className="mt-2 font-mono text-lg font-bold text-[#1D1D1F] tabular-nums">
                          {comparison.base?.scoreDisplay}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-[#DCFCE7]/65 border border-[#BBF7D0] text-[#1D1D1F] p-4 flex flex-col justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#166534]">
                          Score Delta
                        </p>
                        <div className="flex items-center gap-2 my-1">
                          <span className="font-mono text-2xl font-bold text-[#166534] tabular-nums">
                            {comparison.scoreDelta === null
                              ? "N/A"
                              : comparison.scoreDelta > 0
                                ? `+${comparison.scoreDelta}%`
                                : `${comparison.scoreDelta}%`}
                          </span>
                          <ArrowRight className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                        </div>
                        <p className="text-xs text-[#5C5C62] tabular-nums">
                          Structure delta: {comparison.structureDelta > 0 ? `+${comparison.structureDelta}` : comparison.structureDelta}%
                        </p>
                      </div>

                      <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                          Target
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#1D1D1F] truncate">
                          {comparison.target?.role}
                        </p>
                        <p className="text-xs text-[#5C5C62] truncate">{comparison.target?.fileName}</p>
                        <p className="mt-2 font-mono text-lg font-bold text-[#1D1D1F] tabular-nums">
                          {comparison.target?.scoreDisplay}
                        </p>
                      </div>
                    </div>

                    {comparison.historicalPreservationNotice && (
                      <div
                        className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2 ${
                          comparison.sameTargetRole
                            ? "bg-[#DCFCE7]/60 border-[#BBF7D0] text-[#166534]"
                            : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                        }`}
                      >
                        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{comparison.historicalPreservationNotice}</span>
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <DiffPillGroup
                        title="Newly Acquired Skills"
                        items={comparison.newlyAcquiredSkills}
                        tone="green"
                        empty="None detected"
                      />
                      <DiffPillGroup
                        title="Resolved Skill Gaps"
                        items={comparison.resolvedMissingSkills}
                        tone="green"
                        empty="None resolved"
                      />
                      <DiffPillGroup
                        title="Remaining Gaps"
                        items={comparison.remainingMissingSkills}
                        tone="red"
                        empty="Zero gaps left"
                      />
                      <DiffPillGroup
                        title="Removed Skills"
                        items={comparison.removedSkills}
                        tone="neutral"
                        empty="None removed"
                      />
                    </div>
                  </div>
                )}
              </section>
            </BlurReveal>
          )}

          <BlurReveal delay={0.12} blur={10}>
            <ResumeHistoryTable
              resumes={resumes}
              totalCount={totalCount}
              onInspect={handleInspectRow}
            />
          </BlurReveal>

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-black/[0.06] bento-shadow px-5 py-3.5 text-xs">
              <span className="text-[#5C5C62] tabular-nums">
                Page <strong className="text-[#1D1D1F]">{page}</strong> of{" "}
                <strong className="text-[#1D1D1F]">{totalPages}</strong> · {totalCount} saved analyses
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#F5F5F2] hover:bg-[#E7E7E2] disabled:opacity-45 px-3 py-2 font-semibold text-[#1D1D1F] transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  disabled={page >= totalPages}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#131312] hover:bg-[#272724] disabled:opacity-45 px-3 py-2 font-semibold text-[#F5F5F0] transition-colors"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Breakdown Inspection Modal */}
      {inspectedResume && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resume breakdown inspection"
          onClick={() => setInspectedResume(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm overflow-y-auto p-4 sm:p-8 flex items-start justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl relative my-4"
          >
            <button
              type="button"
              onClick={() => setInspectedResume(null)}
              aria-label="Close breakdown modal"
              className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-[#131312] text-[#F5F5F0] hover:bg-[#272724] flex items-center justify-center shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#77D896]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            {detailLoading && (
              <div className="mb-3 rounded-xl bg-white/95 border border-black/10 px-4 py-2 text-xs text-[#5C5C62] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Loading complete saved analysis details…
              </div>
            )}

            <div className="space-y-6">
              <ScoreBreakdownCard result={inspectedResume} />
              <CoachingFeedbackSection
                result={inspectedResume}
                onRefreshCoaching={handleRefreshModalCoaching}
                refreshingCoaching={refreshingCoaching}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DiffPillGroup({ title, items = [], tone, empty }) {
  const toneClasses = {
    green: "bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]",
    red: "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]",
    neutral: "bg-[#F5F5F2] border-black/10 text-[#1D1D1F]",
  };

  return (
    <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C5C62]">{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-[#75756E]">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((skill, idx) => (
            <span
              key={`${skill}-${idx}`}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${toneClasses[tone]}`}
            >
              {skill}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
