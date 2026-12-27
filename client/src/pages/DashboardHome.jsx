import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import API from "../api";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Briefcase,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { BlurReveal, HeroBlurMount } from "../components/MotionReveal";

function getStoredUserName() {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "there";
    const parsed = JSON.parse(raw);
    return parsed?.name?.split(" ")[0] || "there";
  } catch {
    return "there";
  }
}

function StatusPill({ status, reviewOnly }) {
  if (reviewOnly || status === "NEEDS_REVIEW") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
        Unavailable
      </span>
    );
  }
  if (status === "PARTIAL_EVALUATION") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
        Partial Data
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
      Matched
    </span>
  );
}

function StatCard({ eyebrow, title, value, subtitle, iconNode, to }) {
  return (
    <Link
      to={to}
      className="group flex flex-col justify-between rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-6 hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">{eyebrow}</p>
          <p className="mt-1 text-xs font-medium text-[#5C5C62]">{title}</p>
        </div>
        <span className="w-9 h-9 rounded-xl bg-[#F5F5F2] border border-black/[0.06] flex items-center justify-center text-[#1D1D1F]">
          {iconNode}
        </span>
      </div>

      <div className="mt-6 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-bold tracking-tight text-[#1D1D1F] tabular-nums truncate">
            {value}
          </p>
          <p className="mt-1 text-xs text-[#5C5C62] truncate">{subtitle}</p>
        </div>
        <span className="w-8 h-8 rounded-full bg-[#EFEFF2] group-hover:bg-[#1D1D1F] text-[#1D1D1F] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

export default function DashboardHome() {
  const [resumes, setResumes] = useState([]);
  const [totalResumesCount, setTotalResumesCount] = useState(0);
  const [recommended, setRecommended] = useState([]);
  const [savedJobs, setSavedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userName] = useState(getStoredUserName);

  useEffect(() => {
    let mounted = true;
    const fetchAll = async () => {
      try {
        const [resResumes, resJobs, resSaved] = await Promise.allSettled([
          API.get("/resumes", { params: { page: 1, limit: 6, summary: true } }),
          API.get("/jobs/recommend"),
          API.get("/saved-jobs"),
        ]);

        if (!mounted) return;
        if (resResumes.status === "fulfilled") {
          const payload = resResumes.value.data;
          if (Array.isArray(payload)) {
            setResumes(payload);
            setTotalResumesCount(payload.length);
          } else {
            const list = Array.isArray(payload?.items) ? payload.items : [];
            setResumes(list);
            setTotalResumesCount(typeof payload?.total === "number" ? payload.total : list.length);
          }
        }
        if (resJobs.status === "fulfilled") {
          const payload = resJobs.value.data;
          setRecommended(Array.isArray(payload) ? payload : []);
        }
        if (resSaved.status === "fulfilled") {
          const payload = resSaved.value.data;
          setSavedJobs(
            Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : []
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchAll();
    return () => {
      mounted = false;
    };
  }, []);

  const latestResume = resumes[0] || null;
  const topRecommendation = recommended[0] || null;

  const isLatestReviewOnly =
    latestResume &&
    (latestResume.evaluationStatus === "NEEDS_REVIEW" ||
      latestResume.canReliablyEvaluate === false ||
      latestResume.matchScore === null ||
      latestResume.matchScore === undefined);

  const latestScoreDisplay = (() => {
    if (!latestResume) return "—";
    if (isLatestReviewOnly) return "Review";
    return `${latestResume.matchScore}%`;
  })();

  const latestScoreSubtitle = latestResume
    ? `${latestResume.role || "Target Role"}`
    : "Upload a PDF to get started";

  return (
    <div className="space-y-8">
      {/* Studio Greeting Header */}
      <HeroBlurMount blur={10} delay={0.03}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B54708] mb-1.5">
              Career Studio Overview
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-tight text-[#1D1D1F]">
              Welcome back, <span className="italic">{userName}</span>.
            </h1>
            <p className="mt-1.5 text-sm text-[#5C5C62]">
              Track your resume scores, uncover skill gaps, and match your experience with open roles.
            </p>
          </div>

          <Link
            to="/analyze"
            className="inline-flex items-center gap-2 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] text-sm font-semibold px-5 py-3 shadow-sm transition-colors self-start sm:self-auto"
          >
            <Sparkles className="w-4 h-4 text-[#77D896]" aria-hidden="true" />
            New Resume Analysis
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </HeroBlurMount>

      {/* Primary Coral Action Card + 3 White KPI Bento Cards */}
      <BlurReveal delay={0.06} blur={10}>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <Link
          to="/analyze"
          className="group flex flex-col justify-between rounded-[24px] bg-[#EB3E2D] text-white p-6 shadow-md shadow-[#EB3E2D]/15 hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/85">
              Quick Launch
            </p>
            <h2 className="mt-1.5 text-xl font-bold tracking-tight leading-snug">
              Analyze a new draft in seconds.
            </h2>
            <p className="mt-2 text-xs text-white/85 leading-relaxed">
              Run a General Audit, match curated roles, check live market demand, or scan a custom job posting.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              ATS Studio
            </span>
            <span className="w-9 h-9 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
        </Link>

        <StatCard
          eyebrow="Latest Score"
          title="Most recent evaluation"
          value={loading ? "…" : latestScoreDisplay}
          subtitle={loading ? "Loading resume data…" : latestScoreSubtitle}
          iconNode={<TrendingUp className="w-4 h-4" aria-hidden="true" />}
          to="/history"
        />

        <StatCard
          eyebrow="Archive"
          title="Resumes analyzed"
          value={loading ? "…" : totalResumesCount}
          subtitle="Derived score & skill snapshots"
          iconNode={<FileText className="w-4 h-4" aria-hidden="true" />}
          to="/history"
        />

        <StatCard
          eyebrow="Opportunities"
          title="Saved jobs & top fit"
          value={loading ? "…" : savedJobs.length}
          subtitle={
            topRecommendation
              ? `Top role: ${topRecommendation.role || topRecommendation.title}`
              : "Explore recommended roles"
          }
          iconNode={<Bookmark className="w-4 h-4" aria-hidden="true" />}
          to="/jobs"
        />
        </div>
      </BlurReveal>

      {/* Main Content Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <BlurReveal delay={0.1} blur={12} className="lg:col-span-7 flex">
          <section className="w-full rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                Timeline
              </p>
              <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                Recent evaluations
              </h2>
            </div>
            <Link
              to="/history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] transition-colors"
            >
              View History
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-16 rounded-2xl bg-[#F5F5F2] animate-pulse" />
              ))}
            </div>
          ) : resumes.length === 0 ? (
            <div className="flex-1 rounded-2xl border border-dashed border-black/15 bg-[#F9F9F7] p-8 text-center flex flex-col items-center justify-center">
              <div className="w-11 h-11 rounded-2xl bg-white border border-black/10 flex items-center justify-center mb-3">
                <Layers className="w-5 h-5 text-[#5C5C62]" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#1D1D1F]">No resume evaluations recorded yet</p>
              <p className="mt-1 text-xs text-[#5C5C62] max-w-xs">
                Upload your first PDF resume to see a clear skill breakdown and personalized suggestions.
              </p>
              <Link
                to="/analyze"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#77D896] hover:bg-[#66CA87] text-[#0D1610] text-xs font-semibold px-4 py-2 transition-colors"
              >
                Run your first analysis
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {resumes.slice(0, 4).map((item) => {
                const needsReview =
                  item.evaluationStatus === "NEEDS_REVIEW" ||
                  item.canReliablyEvaluate === false ||
                  item.matchScore === null ||
                  item.matchScore === undefined;
                const formattedDate = item.createdAt
                  ? new Intl.DateTimeFormat("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  }).format(new Date(item.createdAt))
                  : "Recent";

                return (
                  <div
                    key={item._id}
                    className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                        {item.role || "Target Role"}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5C5C62]">
                        <span className="truncate max-w-[200px]">{item.fileName || "Resume.pdf"}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {formattedDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <StatusPill status={item.evaluationStatus} reviewOnly={needsReview} />
                      <span className="min-w-[46px] text-right font-mono text-sm font-bold tabular-nums text-[#1D1D1F]">
                        {needsReview ? "—" : `${item.matchScore}%`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </section>
        </BlurReveal>

        {/* Saved Jobs */}
        <BlurReveal delay={0.16} blur={12} className="lg:col-span-5 flex">
          <section className="w-full rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                Shortlist
              </p>
              <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                Saved jobs
              </h2>
            </div>
            <Link
              to="/jobs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] transition-colors"
            >
              Manage
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-14 rounded-2xl bg-[#F5F5F2] animate-pulse" />
              ))}
            </div>
          ) : savedJobs.length === 0 ? (
            <div className="flex-1 rounded-2xl border border-dashed border-black/15 bg-[#F9F9F7] p-8 text-center flex flex-col items-center justify-center">
              <div className="w-11 h-11 rounded-2xl bg-white border border-black/10 flex items-center justify-center mb-3">
                <Briefcase className="w-5 h-5 text-[#5C5C62]" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[#1D1D1F]">No saved jobs yet</p>
              <p className="mt-1 text-xs text-[#5C5C62] max-w-xs">
                Browse live listings or role recommendations and bookmark roles you want to track.
              </p>
              <Link
                to="/jobs"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] text-xs font-semibold px-4 py-2 transition-colors"
              >
                Explore jobs
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {savedJobs.slice(0, 4).map((job) => (
                <div
                  key={job._id || job.link || job.title}
                  className="rounded-2xl bg-[#F9F9F7] border border-black/[0.05] px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                      {job.title}
                    </p>
                    <p className="text-xs text-[#5C5C62] truncate">
                      {job.company || "Company"}
                    </p>
                  </div>

                  {job.link ? (
                    <a
                      href={job.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white border border-black/10 hover:bg-[#131312] hover:text-white px-3 py-1 text-xs font-semibold text-[#1D1D1F] transition-colors"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="shrink-0 rounded-full bg-white border border-black/10 px-2.5 py-0.5 text-[11px] font-medium text-[#5C5C62]">
                      Saved
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          </section>
        </BlurReveal>
      </div>
    </div>
  );
}
