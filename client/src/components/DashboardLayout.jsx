import { useState } from "react";
import { Outlet, useNavigate, NavLink, useLocation } from "react-router-dom";
import {
    LayoutDashboard,
    FileText,
    Briefcase,
    History,
    LogOut,
    Menu,
    X,
    Sparkles
} from "lucide-react";

const NAV_LINKS = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/analyze", label: "Analyze", icon: FileText },
    { to: "/jobs", label: "Jobs", icon: Briefcase },
    { to: "/history", label: "History", icon: History }
];

const ROUTE_TITLES = {
    "/dashboard": "Overview",
    "/analyze": "Resume Analyzer",
    "/jobs": "Job Matches & Saved",
    "/history": "Analysis History"
};

function DashboardLayout() {
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    let user = null;
    try {
        user = JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        user = null;
    }

    const pageTitle = ROUTE_TITLES[location.pathname] || "Workspace";

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        navigate("/login");
    };

    return (
        <div className="relative flex min-h-screen text-slate-100 bg-[#090d16]">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-sm focus:font-medium"
            >
                Skip to main content
            </a>

            {/* Desktop Sidebar */}
            <aside className="w-64 shrink-0 bg-[#0d1320]/95 border-r border-slate-400/15 p-5 hidden md:flex flex-col justify-between">
                <div>
                    <div className="flex items-center gap-2.5 px-2 mb-8">
                        <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-sky-400">
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="text-base font-semibold tracking-tight text-slate-50">
                            Resume Analyzer
                        </span>
                    </div>

                    <nav aria-label="Primary Navigation" className="flex flex-col gap-1.5">
                        {NAV_LINKS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    className={({ isActive }) =>
                                        `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                                            isActive
                                                ? "bg-blue-500/15 text-sky-300 border border-blue-500/30"
                                                : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent"
                                        }`
                                    }
                                >
                                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    <span>{item.label}</span>
                                </NavLink>
                            );
                        })}
                    </nav>
                </div>

                <div className="pt-4 border-t border-slate-400/15 text-xs text-slate-400 px-2">
                    <p>Option S2 Deterministic Scoring</p>
                </div>
            </aside>

            {/* Main Area */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="sticky top-0 z-30 bg-[#0d1320]/90 backdrop-blur-md border-b border-slate-400/15 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((prev) => !prev)}
                            aria-expanded={mobileMenuOpen}
                            aria-controls="mobile-navigation"
                            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                            className="md:hidden p-2 rounded-lg border border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        >
                            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
                        </button>

                        <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-50 truncate">
                            {pageTitle}
                        </h1>
                    </div>

                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div
                                aria-hidden="true"
                                className="w-8 h-8 rounded-full bg-blue-600/80 border border-blue-400/30 flex items-center justify-center text-sm font-semibold text-white shrink-0"
                            >
                                {(user?.name || "U").charAt(0).toUpperCase()}
                            </div>

                            <div className="hidden sm:block min-w-0">
                                <p className="text-sm font-medium text-slate-100 truncate">
                                    {user?.name || "Account"}
                                </p>
                                <p className="text-xs text-slate-400 truncate">
                                    {user?.email || ""}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-600/90 border border-slate-700 hover:border-rose-500/50 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        >
                            <LogOut className="w-4 h-4" aria-hidden="true" />
                            <span>Logout</span>
                        </button>
                    </div>
                </header>

                {/* Mobile Navigation Panel */}
                {mobileMenuOpen && (
                    <nav
                        id="mobile-navigation"
                        aria-label="Mobile Navigation"
                        className="md:hidden bg-[#0d1320] border-b border-slate-400/15 px-4 py-3 flex flex-wrap gap-2"
                    >
                        {NAV_LINKS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={({ isActive }) =>
                                        `inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                                            isActive
                                                ? "bg-blue-500/20 text-sky-300 border border-blue-500/30"
                                                : "text-slate-300 bg-slate-800/50 hover:bg-slate-800"
                                        }`
                                    }
                                >
                                    <Icon className="w-4 h-4" aria-hidden="true" />
                                    <span>{item.label}</span>
                                </NavLink>
                            );
                        })}
                    </nav>
                )}

                <main id="main-content" className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
                    <div className="max-w-6xl mx-auto">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
}

export default DashboardLayout;
