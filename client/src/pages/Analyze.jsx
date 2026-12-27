import { useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Briefcase,
  CheckCircle2,
  FileText,
  FileUp,
  Gauge,
  Globe,
  Layers,
  Lock,
  Search,
} from "lucide-react";
import API from "../api";
import ScoreBreakdownCard from "../components/ScoreBreakdownCard";
import CoachingFeedbackSection from "../components/CoachingFeedbackSection";
import { BlurReveal, HeroBlurMount } from "../components/MotionReveal";

const MODE_ROLE = "role_template";
const MODE_JD = "job_description";
const MODE_GENERAL = "general_audit";
const MODE_MARKET = "live_market";

function getRoleDataBadge(job, isSelected) {
  const status = job?.dataStatus || (job?.canReliablyEvaluate === false ? "Benchmark unavailable" : "Skills available");
  if (status === "Benchmark unavailable") {
    return {
      text: "Benchmark unavailable",
      cls: isSelected ? "text-[#FCA5A5]" : "text-[#B91C1C]",
    };
  }
  if (status === "Partial role data") {
    return {
      text: `Partial (${job.verifiableSkillCount ?? job.skillCount ?? 0} skills)`,
      cls: isSelected ? "text-[#FDE68A]" : "text-[#B54708]",
    };
  }
  return {
    text: `Skills available (${job.verifiableSkillCount ?? job.skillCount ?? 0})`,
    cls: isSelected ? "text-[#77D896]" : "text-[#15803D]",
  };
}

export default function Analyze() {
  const fileInputId = useId();
  const searchInputId = useId();
  const jdTitleId = useId();
  const jdTextId = useId();
  const marketRoleId = useId();
  const generalFocusId = useId();
  const aiConsentId = useId();

  const [analysisMode, setAnalysisMode] = useState(MODE_ROLE);
  const [aiConsent, setAiConsent] = useState(false);
  const [file, setFile] = useState(null);
  const [role, setRole] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobRoles, setJobRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState("");
  const [search, setSearch] = useState("");

  const [customRoleTitle, setCustomRoleTitle] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [marketRoleTitle, setMarketRoleTitle] = useState("");
  const [generalFocusTitle, setGeneralFocusTitle] = useState("");

  const [loading, setLoading] = useState(false);
  const [refreshingCoaching, setRefreshingCoaching] = useState(false);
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

  const handleSubmit = async (e) => {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }

    if (!file) {
      setSubmitError("Please upload a PDF resume before starting analysis.");
      return;
    }

    if (analysisMode === MODE_ROLE && !role) {
      setSubmitError("Please select a target job role from the list.");
      return;
    }

    const trimmedMarketRole = marketRoleTitle.trim();
    if (analysisMode === MODE_MARKET && trimmedMarketRole.length < 2) {
      setSubmitError("Please enter a target job title for Live Market analysis.");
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
    formData.append("aiConsent", aiConsent ? "true" : "false");

    if (analysisMode === MODE_JD) {
      formData.append("jobDescription", trimmedJd);
      if (customRoleTitle.trim()) {
        formData.append("role", customRoleTitle.trim());
      }
    } else if (analysisMode === MODE_GENERAL) {
      if (generalFocusTitle.trim()) {
        formData.append("role", generalFocusTitle.trim());
      }
    } else if (analysisMode === MODE_MARKET) {
      formData.append("role", trimmedMarketRole);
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

  // In-place AI/local coaching regeneration (never re-uploads PDF or creates duplicate DB rows)
  const handleRefreshCoachingInPlace = async ({ aiConsent: nextConsent = true, useGroq = true } = {}) => {
    if (!result?._id) return;
    setRefreshingCoaching(true);
    setSubmitError("");
    try {
      const res = await API.post(`/resumes/${result._id}/refresh-coaching`, {
        aiConsent: Boolean(nextConsent),
        useGroq: Boolean(useGroq),
      });
      if (res?.data) {
        setResult((prev) => ({
          ...(prev || {}),
          aiFeedback: res.data.aiFeedback,
          aiConsentGiven: res.data.aiConsentGiven,
          aiProvider: res.data.aiProvider,
          aiModel: res.data.aiModel,
          aiGeneratedAt: res.data.aiGeneratedAt,
          aiProcessingStatus: res.data.aiProcessingStatus,
          aiStatusDetail: res.data.aiStatusDetail,
          aiError: res.data.aiError || null,
          privacyGuarantee: res.data.privacyGuarantee || prev?.privacyGuarantee,
        }));
      }
    } catch (err) {
      setSubmitError(err?.response?.data?.message || "Could not refresh coaching.");
    } finally {
      setRefreshingCoaching(false);
    }
  };

  const jdDetails = result?.jdDetails || null;
  const sectionEntries = result?.sectionDetails ? Object.entries(result.sectionDetails) : [];
  const topRecs = Array.isArray(result?.recommendedJobs) ? result.recommendedJobs.slice(0, 4) : [];

  const tabClass = (isActive) =>
    `inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] ${
      isActive
        ? "bg-[#131312] text-[#F5F5F0] shadow-sm"
        : "text-[#5C5C62] hover:text-[#1D1D1F] hover:bg-black/[0.04]"
    }`;

  return (
    <div className="space-y-8">
      <HeroBlurMount blur={10}>
        <header className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#B54708]">
              Privacy-First Evaluation Studio
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
              <Lock className="w-3 h-3" aria-hidden="true" />
              Privacy-First · PDF Deleted Immediately · Consent Required for Groq AI
            </span>
          </div>
          <h1 className="font-editorial text-4xl sm:text-5xl font-normal tracking-tight text-[#1D1D1F]">
            Analyze your Resume
          </h1>
          <p className="text-[#5C5C62] text-sm md:text-base max-w-3xl">
            Score your PDF locally using deterministic rules across curated role profiles, a general audit without a JD, live job market postings, or a specific job description. Temporary PDFs are deleted immediately after text extraction.
          </p>
        </header>
      </HeroBlurMount>

      <BlurReveal delay={0.05} blur={10}>
        <form
          onSubmit={handleSubmit}
          className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-6"
        >
          {/* MODE SWITCHER */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#5C5C62]">
              Evaluation Mode
            </span>
            <div
              role="tablist"
              aria-label="Resume analysis mode"
              className="inline-flex flex-wrap rounded-2xl bg-[#F5F5F2] p-1.5 border border-black/[0.06] gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={analysisMode === MODE_ROLE}
                onClick={() => {
                  setAnalysisMode(MODE_ROLE);
                  setSubmitError("");
                }}
                className={tabClass(analysisMode === MODE_ROLE)}
              >
                <Briefcase className="w-4 h-4" aria-hidden="true" />
                Job Role Profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analysisMode === MODE_GENERAL}
                onClick={() => {
                  setAnalysisMode(MODE_GENERAL);
                  setSubmitError("");
                }}
                className={tabClass(analysisMode === MODE_GENERAL)}
              >
                <Gauge className="w-4 h-4" aria-hidden="true" />
                General Audit (No JD)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analysisMode === MODE_MARKET}
                onClick={() => {
                  setAnalysisMode(MODE_MARKET);
                  setSubmitError("");
                }}
                className={tabClass(analysisMode === MODE_MARKET)}
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
                Live Market Role
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analysisMode === MODE_JD}
                onClick={() => {
                  setAnalysisMode(MODE_JD);
                  setSubmitError("");
                }}
                className={tabClass(analysisMode === MODE_JD)}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                Custom Job Description
              </button>
            </div>
          </div>

          {/* RESUME PDF INPUT */}
          <div className="space-y-2">
            <label htmlFor={fileInputId} className="block text-sm font-semibold text-[#1D1D1F]">
              Resume PDF <span className="font-normal text-[#5C5C62]">(max 5 MB, max 20 pages, deleted right after local extraction)</span>
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-[#F9F9F7] border border-dashed border-black/15 p-4">
              <label
                htmlFor={fileInputId}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] text-xs font-semibold cursor-pointer shrink-0 transition-colors"
              >
                <FileUp className="w-4 h-4 text-[#77D896]" aria-hidden="true" />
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
              <span className="text-sm text-[#5C5C62] truncate min-w-0">
                {file
                  ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`
                  : "No PDF selected yet."}
              </span>
            </div>
          </div>

          {analysisMode === MODE_ROLE ? (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <label htmlFor={searchInputId} className="text-sm font-semibold text-[#1D1D1F]">
                  Curated Catalog Role <span className="font-normal text-[#5C5C62]">({jobRoles.length} alphabetical profiles)</span>
                </label>
                {role && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Selected: {role}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-[#5C5C62] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={searchInputId}
                  type="search"
                  placeholder="Search curated role (e.g. Full Stack Developer, Data Analyst, Java Developer)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F5F2] border border-black/10 text-sm text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              {rolesError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
                >
                  {rolesError}
                </div>
              )}

              <div
                role="listbox"
                aria-label="Job role catalogue"
                className="max-h-56 overflow-y-auto border border-black/10 rounded-2xl bg-[#F9F9F7] divide-y divide-black/[0.05]"
              >
                {rolesLoading ? (
                  <p className="p-4 text-sm text-[#5C5C62]">Loading curated job roles…</p>
                ) : filteredRoles.length === 0 ? (
                  <p className="p-4 text-sm text-[#5C5C62]">No catalog roles match &quot;{search}&quot;.</p>
                ) : (
                  filteredRoles.map((job) => {
                    const label = job.displayTitle || job.title;
                    const isSelected = selectedJob?._id
                      ? selectedJob._id === job._id
                      : role === label;
                    const badge = getRoleDataBadge(job, isSelected);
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
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#131312] ${
                          isSelected
                            ? "bg-[#131312] text-[#F5F5F0]"
                            : "text-[#1D1D1F] hover:bg-black/[0.04]"
                        }`}
                      >
                        <span className="truncate font-medium">{label}</span>
                        <span className={`shrink-0 text-xs font-medium tabular-nums ${badge.cls}`}>
                          {badge.text}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {selectedJob && (
                <div
                  className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                    selectedJob.benchmarkUnavailable || selectedJob.canReliablyEvaluate === false
                      ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                      : "bg-[#F9F9F7] border-black/8 text-[#1D1D1F]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {selectedJob.dataStatus || "Skills available"}
                    </span>
                    <span className="text-[#5C5C62]">
                      {selectedJob.dataAvailabilityDetail ||
                        `${selectedJob.skillCount || 0} catalog requirement item(s)`}
                    </span>
                  </div>

                  {Array.isArray(selectedJob.previewSkills) && selectedJob.previewSkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedJob.previewSkills.map((sk) => (
                        <span
                          key={sk}
                          className="rounded-md bg-white border border-black/10 px-2 py-0.5 text-[11px] font-medium text-[#1D1D1F]"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  )}

                  {(selectedJob.benchmarkUnavailable || selectedJob.canReliablyEvaluate === false) && (
                    <div className="pt-1 space-y-2">
                      <p className="text-xs text-[#991B1B]">
                        This catalog profile contains broad/non-technical phrases and lacks a reliable skill benchmark. You can still run it for independent Resume Quality &amp; Evidence diagnostics (no artificial percentage will be shown), or switch modes:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAnalysisMode(MODE_MARKET);
                            setMarketRoleTitle(selectedJob.displayTitle || selectedJob.title || "");
                            setSubmitError("");
                          }}
                          className="rounded-lg bg-[#131312] text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#272724] transition-colors"
                        >
                          Try Live Market Role
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAnalysisMode(MODE_JD);
                            setCustomRoleTitle(selectedJob.displayTitle || selectedJob.title || "");
                            setSubmitError("");
                          }}
                          className="rounded-lg bg-white border border-black/15 text-[#1D1D1F] px-3 py-1.5 text-[11px] font-semibold hover:bg-[#F5F5F2] transition-colors"
                        >
                          Paste Custom JD
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAnalysisMode(MODE_GENERAL);
                            setSubmitError("");
                          }}
                          className="rounded-lg bg-white border border-black/15 text-[#1D1D1F] px-3 py-1.5 text-[11px] font-semibold hover:bg-[#F5F5F2] transition-colors"
                        >
                          Use General Audit
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : analysisMode === MODE_GENERAL ? (
            <div className="space-y-3 rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-5">
              <p className="text-sm text-[#5C5C62]">
                Evaluates <strong className="text-[#1D1D1F]">Resume Quality</strong>,{" "}
                <strong className="text-[#1D1D1F]">Evidence Strength</strong>, and{" "}
                <strong className="text-[#1D1D1F]">General Career Readiness (0–100)</strong>{" "}
                from section structure, impact numbers, project backing, and dated timelines—fair to freshers and independent of any target vacancy.
              </p>
              <div className="space-y-1.5">
                <label htmlFor={generalFocusId} className="block text-xs font-semibold text-[#1D1D1F]">
                  Career Focus Label (optional)
                </label>
                <input
                  id={generalFocusId}
                  type="text"
                  placeholder="e.g. Software Engineering Internship Readiness"
                  value={generalFocusTitle}
                  onChange={(e) => setGeneralFocusTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-black/10 text-sm text-[#1D1D1F] placeholder:text-[#75756E] focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>
            </div>
          ) : analysisMode === MODE_MARKET ? (
            <div className="space-y-3 rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-5">
              <p className="text-sm text-[#5C5C62]">
                Retrieves current external job postings for the role title you enter (Adzuna + public job feeds) to aggregate market skill frequency. Only the job title is queried—never your resume or personal details. If no live postings return, it reports <strong className="text-[#1D1D1F]">No live data</strong> honestly.
              </p>
              <div className="space-y-1.5">
                <label htmlFor={marketRoleId} className="block text-xs font-semibold text-[#1D1D1F]">
                  Target Job Title
                </label>
                <input
                  id={marketRoleId}
                  type="text"
                  placeholder="e.g. Backend Developer, DevOps Engineer, Next.js Developer"
                  value={marketRoleTitle}
                  onChange={(e) => {
                    setMarketRoleTitle(e.target.value);
                    setSubmitError("");
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-black/10 text-sm text-[#1D1D1F] placeholder:text-[#75756E] focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor={jdTitleId} className="block text-xs font-semibold text-[#1D1D1F]">
                  Vacancy Title (optional)
                </label>
                <input
                  id={jdTitleId}
                  type="text"
                  placeholder="e.g. Senior Backend Engineer (Node.js)"
                  value={customRoleTitle}
                  onChange={(e) => setCustomRoleTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F2] border border-black/10 text-sm text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={jdTextId} className="block text-xs font-semibold text-[#1D1D1F]">
                    Paste Full Job Description <span className="font-normal text-[#5C5C62]">(min 20, max 15,000 characters; required vs preferred separated cleanly, boilerplate ignored)</span>
                  </label>
                  <span className="text-xs text-[#5C5C62] tabular-nums">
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F2] border border-black/10 text-sm text-[#1D1D1F] placeholder:text-[#75756E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#131312]"
                />
              </div>
            </div>
          )}

          {/* EXPLICIT AI PROCESSING CONSENT & DISCLOSURE */}
          <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.08] p-4 sm:p-5 space-y-2">
            <label htmlFor={aiConsentId} className="flex items-start gap-3 cursor-pointer">
              <input
                id={aiConsentId}
                type="checkbox"
                checked={aiConsent}
                onChange={(e) => setAiConsent(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-black/25 text-[#131312] focus:ring-[#131312]"
              />
              <span className="space-y-1 text-xs sm:text-sm">
                <span className="flex flex-wrap items-center gap-1.5 font-semibold text-[#1D1D1F]">
                  <Bot className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                  Enable Groq AI Personalized Coaching (Optional)
                </span>
                <span className="block text-xs text-[#5C5C62] leading-relaxed">
                  When checked, our backend removes names, emails, phones, addresses, profile links, dates, and employer names before sending sanitized skill, project, and experience context to Groq AI for qualitative coaching.{" "}
                  <strong className="text-[#1D1D1F]">External third-party AI processing is not completely anonymous</strong>; raw PDFs are never sent or stored, and ATS scores remain 100% deterministic. Leave unchecked to receive local deterministic coaching only.
                </span>
              </span>
            </label>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C] flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-xl bg-[#77D896] hover:bg-[#66CA87] disabled:opacity-60 disabled:cursor-not-allowed transition-colors text-sm font-bold text-[#0D1610] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
          >
            {loading
              ? aiConsent
                ? "Extracting Locally, Computing Scores & Requesting Groq AI…"
                : "Extracting Locally & Computing Deterministic Scores…"
              : aiConsent
                ? "Run Analysis with Groq AI Coaching"
                : "Run Deterministic Analysis (Local Coaching Only)"}
          </button>
        </form>
      </BlurReveal>

      {loading && (
        <div
          role="status"
          className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-8 text-center space-y-2"
        >
          <p className="text-sm font-semibold text-[#1D1D1F] animate-pulse">
            {aiConsent
              ? "Extracting text locally, deleting PDF, computing ATS scores, and generating Groq coaching from scrubbed context…"
              : "Validating PDF structure, extracting skills locally, and discarding temporary file…"}
          </p>
          <p className="text-xs text-[#5C5C62]">
            {aiConsent
              ? "If Groq is unavailable or sanitization blocks any identifier, safe local fallback coaching activates automatically."
              : "Computing separated ATS dimensions, project evidence classification, and deterministic local feedback."}
          </p>
        </div>
      )}

      {result && (
        <div className="space-y-6">
          <BlurReveal blur={12}>
            <ScoreBreakdownCard result={result} />
          </BlurReveal>

          {/* JD EXTRACTED DETAILS */}
          {result.analysisMode === MODE_JD && jdDetails && (
            <BlurReveal delay={0.06} blur={10}>
              <section
                aria-label="Job description requirements"
                className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-4"
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                    JD Parser
                  </p>
                  <h2 className="text-lg font-bold text-[#1D1D1F]">
                    Extracted Vacancy Criteria
                  </h2>
                </div>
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

                {jdDetails.vacancyFit && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                        jdDetails.vacancyFit.experience?.status === "gap"
                          ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                          : "bg-[#F5F5F2] border-black/8 text-[#1D1D1F]"
                      }`}
                    >
                      <span className="font-bold block mb-0.5">Experience Alignment</span>
                      <span>{jdDetails.vacancyFit.experience?.summary}</span>
                    </div>
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                        jdDetails.vacancyFit.education?.status === "gap"
                          ? "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
                          : "bg-[#F5F5F2] border-black/8 text-[#1D1D1F]"
                      }`}
                    >
                      <span className="font-bold block mb-0.5">Education Alignment</span>
                      <span>{jdDetails.vacancyFit.education?.summary}</span>
                    </div>
                  </div>
                )}
              </section>
            </BlurReveal>
          )}

          {/* DETECTED SKILLS & RESUME STRUCTURE */}
          <BlurReveal delay={0.08} blur={10}>
            <div className="grid lg:grid-cols-2 gap-6">
              <PillCard
                title={`Detected Skills (${Array.isArray(result.detectedSkills) ? result.detectedSkills.length : 0})`}
                items={result.detectedSkills}
                tone="blue"
                emptyText="No recognized technical skills detected."
              />

              <div className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#B54708]" aria-hidden="true" />
                    <h2 className="text-base font-bold text-[#1D1D1F]">
                      Resume Section Structure
                    </h2>
                  </div>
                  <span className="text-sm font-mono font-bold text-[#166534] tabular-nums">
                    {typeof result.structureScore === "number" ? `${result.structureScore}%` : "N/A"}
                  </span>
                </div>

                {sectionEntries.length === 0 ? (
                  <p className="text-sm text-[#5C5C62]">Section breakdown unavailable.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {sectionEntries.map(([section, present]) => (
                      <div
                        key={section}
                        className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                          present
                            ? "bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]"
                            : "bg-[#F5F5F2] border-black/8 text-[#5C5C62]"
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
          </BlurReveal>

          {/* GROQ AI / LOCAL FALLBACK COACHING */}
          <BlurReveal delay={0.1} blur={10}>
            <CoachingFeedbackSection
              result={result}
              onRefreshCoaching={handleRefreshCoachingInPlace}
              refreshingCoaching={refreshingCoaching}
            />
          </BlurReveal>

          {/* TOP RECOMMENDED ROLES */}
          {topRecs.length > 0 && (
            <BlurReveal delay={0.12} blur={10}>
              <section
                aria-label="Matching Job Roles"
                className="rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-6 sm:p-8 space-y-4"
              >
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708]">
                    Curated Career Matches
                  </p>
                  <h2 className="text-lg font-bold text-[#1D1D1F]">
                    Best Matching Catalog Roles
                  </h2>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {topRecs.map((rec, idx) => (
                    <div
                      key={rec.roleId || rec.roleKey || idx}
                      className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2"
                    >
                      <p
                        className="text-sm font-semibold text-[#1D1D1F] truncate"
                        title={rec.role || rec.title}
                      >
                        {rec.role || rec.title}
                      </p>
                      <p className="text-xl font-bold text-[#15803D] tabular-nums font-mono">
                        {typeof rec.matchPercentage === "number"
                          ? `${rec.matchPercentage}%`
                          : "Benchmark unavailable"}
                      </p>
                      {rec.matchReason && (
                        <p className="text-xs text-[#5C5C62] line-clamp-2">{rec.matchReason}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </BlurReveal>
          )}
        </div>
      )}
    </div>
  );
}

function PillCard({ title, items, tone, emptyText }) {
  const toneClasses = {
    blue: "bg-[#F5F5F2] text-[#1D1D1F] border-black/10",
    green: "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]",
    red: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  };
  const list = Array.isArray(items) ? items : [];

  return (
    <div className="rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-6 space-y-3">
      <h3 className="text-sm font-bold text-[#1D1D1F]">{title}</h3>
      {list.length === 0 ? (
        <p className="text-sm text-[#5C5C62]">{emptyText || "None"}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {list.map((item, i) => (
            <span
              key={`${item}-${i}`}
              className={`px-2.5 py-1 text-xs font-medium border rounded-lg ${
                toneClasses[tone] || toneClasses.blue
              }`}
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
    <div className="rounded-2xl bg-[#F9F9F7] border border-black/[0.06] p-4 space-y-2">
      <h3 className="text-xs font-bold text-[#1D1D1F]">{title}</h3>
      {list.length === 0 ? (
        <p className="text-xs text-[#75756E]">{empty}</p>
      ) : (
        <ul className="space-y-1 text-xs text-[#5C5C62] list-disc list-inside">
          {list.map((item, idx) => (
            <li key={`${item}-${idx}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
