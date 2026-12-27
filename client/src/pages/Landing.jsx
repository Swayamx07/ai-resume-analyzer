import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Code2,
  FileText,
  FolderGit2,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import HeroBackground from "../components/HeroBackground";
import BrandMark from "../components/BrandMark";
import { BlurReveal, HeroBlurMount } from "../components/MotionReveal";
import { hasValidSession } from "../utils/authSession";
import { motion, useScroll, useTransform } from "framer-motion";

const MotionDiv = motion.div;

function AtsSectionStickers() {
  const { scrollY } = useScroll();
  const driftUpSlow = useTransform(scrollY, [0, 600], [0, -34]);
  const driftDownSlow = useTransform(scrollY, [0, 600], [0, 28]);

  return (
    <div
      className="hidden lg:block pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Top-Left Object: Contact Header & Links */}
      <HeroBlurMount delay={0.1} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftUpSlow }}
          className="absolute top-14 left-6 xl:left-14 -rotate-6 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-48"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#B54708]">
              <Mail className="w-3.5 h-3.5" />
              Contact Info
            </span>
            <span className="h-4 w-4 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center text-[10px] font-bold">
              ✓
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-[#1D1D1F] text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                AM
              </span>
              <div className="space-y-1 flex-1">
                <div className="h-1.5 w-20 rounded-full bg-black/15" />
                <div className="h-1.5 w-14 rounded-full bg-black/10" />
              </div>
            </div>
            <div className="flex gap-1 pt-0.5">
              <span className="px-1.5 py-0.5 rounded bg-[#F5F5F2] text-[9px] font-medium text-[#1D1D1F]">
                GitHub
              </span>
              <span className="px-1.5 py-0.5 rounded bg-[#F5F5F2] text-[9px] font-medium text-[#1D1D1F]">
                LinkedIn
              </span>
            </div>
          </div>
        </MotionDiv>
      </HeroBlurMount>

      {/* Mid-Left Object: Technical Skills Matrix */}
      <HeroBlurMount delay={0.18} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftDownSlow }}
          className="absolute top-[43%] left-3 xl:left-8 rotate-3 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-48"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#15803D]">
              <Code2 className="w-3.5 h-3.5" />
              Skills Section
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {["TypeScript", "Node.js", "SQL", "Docker"].map((tag) => (
              <span
                key={tag}
                className="rounded-lg bg-[#F5F5F2] border border-black/8 px-2 py-0.5 text-[10px] font-semibold text-[#1D1D1F]"
              >
                {tag}
              </span>
            ))}
          </div>
        </MotionDiv>
      </HeroBlurMount>

      {/* Bottom-Left Object: Experience Timeline */}
      <HeroBlurMount delay={0.26} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftUpSlow }}
          className="absolute bottom-12 left-8 xl:left-16 -rotate-3 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-52"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#1D1D1F]">
              <Briefcase className="w-3.5 h-3.5 text-[#EB3E2D]" />
              Work Experience
            </span>
            <span className="rounded-full bg-[#FEF2F2] text-[#EB3E2D] px-2 py-0.5 text-[9px] font-bold font-mono">
              2023–25
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="h-1.5 w-4/5 rounded-full bg-black/12" />
            <div className="h-1.5 w-3/5 rounded-full bg-black/8" />
            <p className="text-[10px] font-mono font-semibold text-[#15803D] pt-0.5">
              +38% team velocity
            </p>
          </div>
        </MotionDiv>
      </HeroBlurMount>

      {/* Top-Right Object: Quantified Impact Metrics */}
      <HeroBlurMount delay={0.14} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftDownSlow }}
          className="absolute top-14 right-6 xl:right-14 rotate-6 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-48"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#EB3E2D]">
              <TrendingUp className="w-3.5 h-3.5" />
              Impact Metrics
            </span>
            <span className="text-[11px] font-mono font-bold text-[#15803D]">22/25</span>
          </div>
          <div className="flex items-end gap-1.5 h-8 pt-1">
            {[35, 55, 45, 78, 95].map((h, i) => (
              <div
                key={i}
                className={`flex-1 rounded-sm ${i === 4 ? "bg-[#EB3E2D]" : "bg-[#15803D]/25"}`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
        </MotionDiv>
      </HeroBlurMount>

      {/* Mid-Right Object: Projects & Proof */}
      <HeroBlurMount delay={0.22} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftUpSlow }}
          className="absolute top-[43%] right-3 xl:right-8 -rotate-6 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-48"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#B54708]">
              <FolderGit2 className="w-3.5 h-3.5" />
              Projects Proof
            </span>
            <span className="h-2 w-2 rounded-full bg-[#15803D]" />
          </div>
          <p className="text-xs font-semibold text-[#1D1D1F]">3 Shipped Systems</p>
          <p className="text-[10px] text-[#5C5C62] mt-0.5">Evidence-backed in context</p>
        </MotionDiv>
      </HeroBlurMount>

      {/* Bottom-Right Object: Education & Credentials */}
      <HeroBlurMount delay={0.3} blur={10} y={16} className="contents">
        <MotionDiv
          style={{ y: driftDownSlow }}
          className="absolute bottom-12 right-8 xl:right-16 rotate-3 rounded-[22px] bg-white border-[3px] border-white ring-1 ring-black/10 sticker-shadow p-3.5 w-48"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#1D1D1F]">
              <Award className="w-3.5 h-3.5 text-[#B54708]" />
              Education
            </span>
            <span className="rounded-full bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 text-[9px] font-semibold">
              Privacy-First
            </span>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-5/6 rounded-full bg-black/12" />
            <div className="h-1.5 w-1/2 rounded-full bg-black/8" />
          </div>
        </MotionDiv>
      </HeroBlurMount>
    </div>
  );
}

const MOBILE_SECTION_PILLS = [
  { label: "Contact Header", icon: Mail },
  { label: "Work Experience", icon: Briefcase },
  { label: "Skills Stack", icon: Code2 },
  { label: "Projects", icon: FolderGit2 },
  { label: "Impact Metrics", icon: TrendingUp },
  { label: "Education", icon: Award },
];

const SHOWCASE_CARDS = [
  {
    id: "audit",
    eyebrow: "No JD Required",
    title: "General ATS Audit",
    description:
      "Score any resume 0–100 across structure, quantifiable impact, technical depth, and market fit.",
    to: "/analyze",
    preview: (
      <div className="w-full max-w-[210px] rounded-2xl border border-black/8 bg-[#F9F9F7] p-3.5 shadow-sm">
        <div className="flex items-baseline justify-between mb-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5C62]">
            Readiness
          </span>
          <span className="text-lg font-bold tabular-nums text-[#1D1D1F]">
            86<span className="text-xs font-normal text-[#5C5C62]">/100</span>
          </span>
        </div>
        <div className="space-y-2">
          {[
            { label: "Structure", pct: "92%" },
            { label: "Impact", pct: "78%" },
            { label: "Depth", pct: "88%" },
          ].map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex justify-between text-[10px] text-[#5C5C62]">
                <span>{bar.label}</span>
                <span className="tabular-nums font-medium text-[#1D1D1F]">{bar.pct}</span>
              </div>
              <div className="h-1.5 rounded-full bg-black/8 overflow-hidden">
                <div className="h-full rounded-full bg-[#15803D]" style={{ width: bar.pct }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "market",
    eyebrow: "External Postings",
    title: "Live Market & Roles",
    description:
      "Compare against curated role profiles or retrieve current market job postings when available.",
    to: "/analyze",
    preview: (
      <div className="w-full max-w-[210px] rounded-2xl border border-black/8 bg-[#F9F9F7] p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#166534]">
            Live Consensus
          </span>
          <span className="text-[10px] tabular-nums text-[#5C5C62]">350+ roles</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["TypeScript", "Node.js", "PostgreSQL", "Docker", "REST API"].map((skill, idx) => (
            <span
              key={skill}
              className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                idx < 4
                  ? "bg-white border border-black/10 text-[#1D1D1F]"
                  : "bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]"
              }`}
            >
              {skill}
            </span>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "jd",
    eyebrow: "Tailored Match",
    title: "JD Analysis & PDF Export",
    description:
      "Paste any target job posting to extract requirements, gaps, and export a formatted report.",
    to: "/analyze",
    preview: (
      <div className="w-full max-w-[210px] rounded-2xl border border-black/8 bg-[#F9F9F7] p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[#1D1D1F]">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#EB3E2D]" aria-hidden="true" />
            Staff_Report.pdf
          </span>
          <span className="text-[10px] text-[#B54708]">9 / 11 match</span>
        </div>
        <div className="rounded-xl bg-white border border-black/8 p-2.5 space-y-1.5">
          <div className="h-2 w-4/5 rounded bg-black/12" />
          <div className="h-2 w-3/5 rounded bg-black/8" />
          <div className="flex gap-1.5 pt-1">
            <span className="h-4 px-1.5 rounded bg-[#DCFCE7] text-[#166534] text-[9px] font-semibold inline-flex items-center">
              Matched
            </span>
            <span className="h-4 px-1.5 rounded bg-[#FEF3C7] text-[#92400E] text-[9px] font-semibold inline-flex items-center">
              2 Gaps
            </span>
          </div>
        </div>
      </div>
    ),
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Extract & delete PDFs locally",
    description:
      "Drop a PDF up to 5 MB. Text is extracted locally in transient memory, raw files are deleted immediately, and direct identifiers stay off third-party AI.",
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: "Transparent multi-factor scoring runs locally",
    description:
      "Role match, resume quality, evidence strength, and career readiness are scored separately using deterministic rules—never guessed by an LLM.",
    icon: BarChart3,
  },
  {
    step: "03",
    title: "Opt-in Groq coaching or local fallback",
    description:
      "Grant consent for personalized Groq AI coaching using scrubbed, identifier-free summaries, or decline for deterministic local coaching anytime.",
    icon: Sparkles,
  },
];

export default function Landing() {
  const [hasSession] = useState(hasValidSession);

  const primaryCtaTo = hasSession ? "/analyze" : "/register";
  const primaryCtaLabel = hasSession ? "Analyze resume" : "Start free analysis";

  return (
    <div className="min-h-screen bg-[#F5F5F2] text-[#1D1D1F]">
      {/* Light Porcelain Top Navigation Bar matching Section 2 */}
      <header className="sticky top-0 z-40 bg-[#F5F5F2]/90 backdrop-blur-md border-b border-black/[0.06]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <BrandMark />

          <nav
            aria-label="Primary landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5C62]"
          >
            <a href="#showcase" className="hover:text-[#1D1D1F] transition-colors">
              Capabilities
            </a>
            <a href="#how-it-works" className="hover:text-[#1D1D1F] transition-colors">
              How it works
            </a>
            <a href="#transparency" className="hover:text-[#1D1D1F] transition-colors">
              Scoring rules
            </a>
            {hasSession && (
              <Link to="/jobs" className="hover:text-[#1D1D1F] transition-colors">
                Explore roles
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {hasSession ? (
              <Link
                to="/dashboard"
                className="text-sm font-medium text-[#5C5C62] hover:text-[#1D1D1F] px-3 py-1.5 rounded-lg transition-colors"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="text-sm font-medium text-[#5C5C62] hover:text-[#1D1D1F] px-3 py-1.5 rounded-lg transition-colors"
              >
                Sign in
              </Link>
            )}
            <Link
              to={primaryCtaTo}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-xs sm:text-sm font-semibold px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
            >
              <span>{hasSession ? "Workspace" : "Start free"}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Light Centered Hero with Floating Die-Cut ATS Section Sticker Objects */}
      <section className="relative overflow-hidden border-b border-black/[0.06]">
        <HeroBackground variant="hero" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-8 py-20 sm:py-28 lg:py-32">
          {/* 6 Die-Cut Resume Section Objects framing outer flanks (lg+) */}
          <AtsSectionStickers />

          {/* Clean Center Corridor (zero sticker overlap) */}
          <div className="relative z-10 max-w-xl mx-auto text-center">
            <HeroBlurMount delay={0.04} blur={10}>
              <div className="inline-flex items-center gap-2 rounded-full bg-white border border-black/10 px-4 py-1.5 text-xs font-medium text-[#5C5C62] shadow-sm mb-7">
                <span>Smart Resume & Career Studio</span>
              </div>
            </HeroBlurMount>

            <HeroBlurMount delay={0.12} blur={12}>
              <h1 className="font-editorial text-5xl sm:text-6xl lg:text-7xl font-normal tracking-tight leading-[1.03] text-[#1D1D1F]">
                Resume feedback
                <span className="block italic text-[#EB3E2D] mt-1">
                  you can actually trust.
                </span>
              </h1>
            </HeroBlurMount>

            <HeroBlurMount delay={0.2} blur={10}>
              <p className="mt-6 text-sm sm:text-base leading-relaxed text-[#5C5C62] max-w-lg mx-auto">
                Audit contact headers, experience timelines, quantified impact, project depth, and concrete stack matches—with zero hallucinated percentages.
              </p>
            </HeroBlurMount>

            {/* Centered Tactile CTA Pair matching Reference 3 Rhythm */}
            <HeroBlurMount delay={0.28} blur={10}>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link
                  to={primaryCtaTo}
                  className="group inline-flex items-center gap-3 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-sm font-semibold pl-6 pr-2.5 py-2.5 shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
                >
                  <span>{primaryCtaLabel}</span>
                  <span className="w-7 h-7 rounded-full bg-white text-[#1D1D1F] flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </Link>

                <a
                  href="#showcase"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] px-3 py-2.5 transition-colors"
                >
                  <span>Explore scoring modes</span>
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </HeroBlurMount>

            <HeroBlurMount delay={0.34} blur={8}>
              <p className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-[#5C5C62]">
                <span className="h-2 w-2 rounded-full bg-[#15803D]" aria-hidden="true" />
                <span>Checks 6 core ATS resume sections · Free · Instant PDF report</span>
              </p>
            </HeroBlurMount>

            {/* Compact Sticker Strip for mobile/tablet (<lg) */}
            <div className="lg:hidden mt-10 flex flex-wrap justify-center gap-2">
              {MOBILE_SECTION_PILLS.map((pill) => {
                const PillIcon = pill.icon;
                return (
                  <span
                    key={pill.label}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/10 px-3 py-1.5 text-xs font-medium text-[#1D1D1F] shadow-sm"
                  >
                    <PillIcon className="w-3.5 h-3.5 text-[#EB3E2D]" aria-hidden="true" />
                    {pill.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Storefront Evaluation Strip (Porcelain Surface + Coral Flagship + White Cards) */}
      <section id="showcase" className="max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24">
        <BlurReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#B54708] mb-2">
                Evaluation Studio
              </p>
              <h2 className="font-editorial text-3xl sm:text-5xl font-normal tracking-tight text-[#1D1D1F]">
                Every way hiring teams read your draft.
              </h2>
            </div>
            <Link
              to="/analyze"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] transition-colors shrink-0"
            >
              Open analyzer workspace
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </BlurReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {/* Card 1: Coral-Vermilion Flagship Lead Card */}
          <BlurReveal delay={0.04} blur={12} className="h-full">
            <Link
              to={primaryCtaTo}
              className="group relative flex flex-col justify-between rounded-[28px] bg-[#EB3E2D] text-white p-7 min-h-[380px] h-full overflow-hidden shadow-lg shadow-[#EB3E2D]/15 hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
            >
              <div className="relative z-10">
                <p className="text-[11px] font-bold uppercase tracking-widest text-white/85 mb-2">
                  HONEST SCORING
                </p>
                <h3 className="text-2xl sm:text-[26px] font-bold tracking-tight leading-tight">
                  It’s real skill evidence that counts.
                </h3>
                <p className="mt-3 text-sm text-white/85 leading-relaxed">
                  No fake 100% pass scores. Unverifiable requirements are surfaced openly instead of hidden.
                </p>
              </div>

              <div className="relative z-10 mt-6 flex items-end justify-between">
                <div className="grid grid-cols-2 gap-2.5" aria-hidden="true">
                  {["92%", "ATS", "PDF", "S2"].map((mark) => (
                    <div
                      key={mark}
                      className="w-14 h-14 rounded-full bg-white text-[#1D1D1F]/85 font-mono text-xs font-bold flex items-center justify-center shadow-inner border border-black/5"
                    >
                      {mark}
                    </div>
                  ))}
                </div>
                <span className="w-10 h-10 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
            </Link>
          </BlurReveal>

          {/* Cards 2–4: Crisp White Bento Showcase Cards */}
          {SHOWCASE_CARDS.map((card, idx) => (
            <BlurReveal key={card.id} delay={0.1 + idx * 0.08} blur={12} className="h-full">
              <Link
                to={hasSession ? card.to : "/register"}
                className="group flex flex-col justify-between rounded-[28px] bg-white p-7 min-h-[380px] h-full border border-black/[0.06] bento-shadow hover:-translate-y-0.5 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
              >
                <div className="flex-1 flex items-center justify-center py-4">
                  {card.preview}
                </div>

                <div className="pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B54708] mb-1">
                    {card.eyebrow}
                  </p>
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold tracking-tight text-[#1D1D1F]">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5C5C62]">
                        {card.description}
                      </p>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-[#EFEFF2] group-hover:bg-[#1D1D1F] text-[#1D1D1F] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            </BlurReveal>
          ))}
        </div>
      </section>

      {/* Plain-English 3-Step Workflow */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-8 pb-16 sm:pb-24">
        <BlurReveal blur={12}>
          <div className="rounded-[32px] bg-white border border-black/[0.06] bento-shadow p-8 sm:p-12">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B54708] mb-2">
                Three simple steps
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#1D1D1F]">
                Built for clarity from your very first upload.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {HOW_IT_WORKS.map((item, idx) => {
                const StepIcon = item.icon;
                return (
                  <BlurReveal key={item.step} delay={0.08 * idx} blur={10}>
                    <div className="flex flex-col">
                      <div className="flex items-center justify-between mb-5">
                        <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#F5F5F2] border border-black/8 text-[#1D1D1F]">
                          <StepIcon className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#5C5C62] tabular-nums">
                          STEP {item.step}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-[#1D1D1F] mb-2">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#5C5C62] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </BlurReveal>
                );
              })}
            </div>
          </div>
        </BlurReveal>
      </section>

      {/* Light Studio Deterministic Integrity & Scoring Guarantees */}
      <section id="transparency" className="max-w-7xl mx-auto px-4 sm:px-8 pb-20 sm:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <BlurReveal delay={0.05} blur={12} className="lg:col-span-5 h-full">
            <div className="h-full rounded-[28px] bg-[#FEF2F2]/75 border border-[#FECACA] bento-shadow p-8 sm:p-10 flex flex-col justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#EB3E2D] mb-3">
                  Privacy-First Scoring Promise
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight leading-tight text-[#1D1D1F]">
                  Privacy-first scoring. Optional AI coaching with consent.
                </h2>
                <p className="mt-4 text-sm text-[#5C5C62] leading-relaxed">
                  Original PDFs and raw text are never saved in MongoDB. Deterministic ATS scoring always runs locally, and Groq AI coaching only processes scrubbed, identifier-free summaries when you explicitly opt in.
                </p>
              </div>
              <div className="mt-8 pt-6 border-t border-black/[0.08] flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] px-3 py-1 text-xs font-semibold text-[#166534]">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Evidence-Backed
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-3 py-1 text-xs font-semibold text-[#92400E]">
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  Partial Role Data
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-black/10 px-3 py-1 text-xs font-semibold text-[#1D1D1F]">
                  Benchmark Unavailable
                </span>
              </div>
            </div>
          </BlurReveal>

          <BlurReveal delay={0.14} blur={12} className="lg:col-span-7 h-full">
            <div className="h-full rounded-[28px] bg-white border border-black/[0.06] bento-shadow p-8 sm:p-10 flex flex-col justify-between">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-base font-semibold text-[#1D1D1F] mb-1.5">
                    Smart Skill Recognition
                  </h3>
                  <p className="text-sm text-[#5C5C62] leading-relaxed">
                    Recognizes equivalent spellings like NodeJS and Node.js across your skills, matching jobs, and target roles automatically.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#1D1D1F] mb-1.5">
                    Zero Raw Resume Retention
                  </h3>
                  <p className="text-sm text-[#5C5C62] leading-relaxed">
                    Uploaded PDFs are deleted right after text extraction, and only derived scores and skills stay in your history.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#1D1D1F] mb-1.5">
                    Version-by-Version Progress
                  </h3>
                  <p className="text-sm text-[#5C5C62] leading-relaxed">
                    Compare any two saved resume versions side by side to track newly closed skill gaps and score improvements.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#1D1D1F] mb-1.5">
                    Private by Default
                  </h3>
                  <p className="text-sm text-[#5C5C62] leading-relaxed">
                    Your uploaded PDFs, saved job opportunities, and downloadable career reports stay private to your workspace.
                  </p>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm text-[#5C5C62]">
                  <Briefcase className="w-4 h-4 text-[#1D1D1F]" aria-hidden="true" />
                  Ready to see your baseline score?
                </div>
                <Link
                  to={primaryCtaTo}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1D1D1F] hover:bg-[#333336] text-white text-sm font-semibold px-5 py-2.5 transition-colors"
                >
                  {primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </BlurReveal>
        </div>
      </section>

      {/* Clean Light Studio Footer */}
      <footer className="bg-white border-t border-black/[0.06] text-[#5C5C62]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <BrandMark />
            <p className="mt-2 text-xs text-[#787880]">
              Honest resume scoring, live market skill insights, and personalized career coaching.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs font-medium">
            <Link to="/login" className="hover:text-[#1D1D1F] transition-colors">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-[#1D1D1F] transition-colors">
              Create account
            </Link>
            <Link
              to={hasSession ? "/analyze" : "/register"}
              className="hover:text-[#1D1D1F] transition-colors"
            >
              Analyze workspace
            </Link>
            <Link
              to={hasSession ? "/jobs" : "/register"}
              className="hover:text-[#1D1D1F] transition-colors"
            >
              Explore roles
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
