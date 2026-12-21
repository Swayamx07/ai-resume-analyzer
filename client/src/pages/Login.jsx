import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import API from "../api";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import HeroBackground from "../components/HeroBackground";
import { BrandMark } from "../components/DashboardLayout";
import { HeroBlurMount } from "../components/MotionReveal";
import { extractApiErrorMessage, hasValidSession } from "../utils/authSession";

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();

  const [email, setEmail] = useState(() => location.state?.email || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (hasValidSession()) {
    return <Navigate to="/dashboard" replace />;
  }

  const justRegistered = Boolean(location.state?.registered);
  const redirectTarget =
    typeof location.state?.from === "string" && location.state.from.startsWith("/")
      ? location.state.from
      : "/dashboard";

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await API.post("/auth/login", {
        email: email.trim().toLowerCase(),
        password,
      });

      if (!res?.data?.token) {
        setError("Login response did not include an access token. Please try again.");
        return;
      }

      localStorage.setItem("token", res.data.token);
      if (res.data.user) {
        localStorage.setItem("user", JSON.stringify(res.data.user));
      }
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(extractApiErrorMessage(err, "Invalid credentials. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F2] text-[#1D1D1F] relative overflow-hidden">
      <HeroBackground />

      {/* Light Porcelain Top Bar */}
      <header className="relative z-20 bg-white/85 backdrop-blur-md text-[#1D1D1F] border-b border-black/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <BrandMark />
          <Link
            to="/register"
            className="text-sm font-semibold text-[#5C5C62] hover:text-[#EB3E2D] transition-colors"
          >
            Create account →
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <HeroBlurMount blur={12} className="w-full max-w-md">
          <div className="w-full bg-white border border-black/[0.06] rounded-[28px] bento-shadow p-8 sm:p-10">
            <div className="mb-8">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#B54708] mb-2">
                Workspace Access
              </p>
              <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#1D1D1F]">
                Welcome back
              </h1>
              <p className="mt-1.5 text-sm text-[#5C5C62]">
                Sign in to access your resume analyses, saved roles, and comparison history.
              </p>
            </div>

            {justRegistered && !error && (
              <div
                role="status"
                className="mb-6 flex items-start gap-2.5 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] p-3.5 text-sm text-[#166534]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Account created successfully. Sign in to continue to your workspace.</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F5F5F2] border border-black/10 rounded-xl text-sm text-[#1D1D1F] placeholder-[#75756E] focus:outline-none focus:bg-white focus:border-[#1D1D1F] focus:ring-2 focus:ring-[#1D1D1F]/10 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F5F5F2] border border-black/10 rounded-xl text-sm text-[#1D1D1F] placeholder-[#75756E] focus:outline-none focus:bg-white focus:border-[#1D1D1F] focus:ring-2 focus:ring-[#1D1D1F]/10 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-[#131312] hover:bg-[#272724] disabled:opacity-60 text-[#F5F5F0] text-sm font-semibold py-3.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] focus-visible:ring-offset-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign in to workspace
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-black/[0.06] flex items-center justify-between text-xs text-[#5C5C62]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                Private & encrypted workspace
              </span>
              <Link to="/register" className="font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] transition-colors">
                Need an account?
              </Link>
            </div>
          </div>
        </HeroBlurMount>
      </main>
    </div>
  );
}
