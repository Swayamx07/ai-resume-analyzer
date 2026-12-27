import { Link } from "react-router-dom";

export default function BrandMark({ compact = false }) {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2.5 text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F] rounded-lg shrink-0"
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="7"
          fill="#FFFFFF"
          stroke="rgba(29,29,31,0.14)"
          strokeWidth="1.2"
        />
        <path
          d="M9.5 19V9h5a3.2 3.2 0 0 1 0 6.4h-5"
          stroke="#1D1D1F"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="18.5" r="2.6" fill="#EB3E2D" />
      </svg>
      {!compact && (
        <span className="text-sm sm:text-base font-semibold tracking-tight text-[#1D1D1F]">
          Resume Analyzer
        </span>
      )}
    </Link>
  );
}
