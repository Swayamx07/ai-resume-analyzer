import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ArrowUpRight, LogOut, Menu, X } from "lucide-react";
import HeroBackground from "./HeroBackground";

const WORKSPACE_LINKS = [
  { to: "/dashboard", label: "Overview" },
  { to: "/analyze", label: "Analyze" },
  { to: "/jobs", label: "Jobs" },
  { to: "/history", label: "History" },
];

export function BrandMark({ compact = false }) {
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

function DashboardLayout() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  let user = null;
  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F2] text-[#1D1D1F] relative isolate">
      <HeroBackground />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#1D1D1F] focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Light Porcelain Studio Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-black/[0.07] text-[#1D1D1F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-7 min-w-0">
            <BrandMark />

            <nav aria-label="Workspace Navigation" className="hidden md:flex items-center gap-1">
              {WORKSPACE_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F] ${
                      isActive
                        ? "bg-[#1D1D1F] text-white"
                        : "text-[#5C5C62] hover:text-[#1D1D1F] hover:bg-black/[0.05]"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              to="/analyze"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#EB3E2D] hover:bg-[#D93424] text-white text-xs font-semibold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
            >
              <span>New Analysis</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>

            <div className="hidden lg:flex items-center gap-2 pl-3 border-l border-black/10 min-w-0">
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-[#1D1D1F] text-white text-xs font-semibold flex items-center justify-center shrink-0"
              >
                {(user?.name || "U").charAt(0).toUpperCase()}
              </span>
              <span className="text-xs font-medium text-[#5C5C62] max-w-[140px] truncate">
                {user?.name || "Account"}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-black/12 bg-white hover:bg-[#F5F5F2] text-xs font-medium text-[#1D1D1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="workspace-mobile-nav"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="md:hidden p-2 rounded-lg border border-black/12 bg-white text-[#1D1D1F] hover:bg-[#F5F5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F]"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="workspace-mobile-nav"
            aria-label="Mobile Navigation"
            className="md:hidden border-t border-black/[0.06] px-4 py-3 flex flex-wrap gap-2 bg-white"
          >
            {WORKSPACE_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F] ${
                    isActive
                      ? "bg-[#1D1D1F] text-white font-semibold"
                      : "text-[#5C5C62] bg-[#F5F5F2] hover:text-[#1D1D1F]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1 px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        <div className="max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export default DashboardLayout;
