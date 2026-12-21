import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import API from "../api";
import { AlertCircle, ArrowRight, Loader2, CheckCircle2 } from "lucide-react";
import HeroBackground from "../components/HeroBackground";
import { BrandMark } from "../components/DashboardLayout";
import { HeroBlurMount } from "../components/MotionReveal";
import { extractApiErrorMessage, hasValidSession } from "../utils/authSession";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  if (hasValidSession()) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleRegister = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      await API.post("/auth/register", {
        name: trimmedName,
        email: normalizedEmail,
        password,
      });
      navigate("/login", {
        replace: true,
        state: { registered: true, email: normalizedEmail },
      });
    } catch (err) {
      setError(extractApiErrorMessage(err, "Failed to register account."));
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
            to="/login"
            className="text-sm font-semibold text-[#5C5C62] hover:text-[#EB3E2D] transition-colors"
          >
            Sign in →
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <HeroBlurMount blur={12} className="w-full max-w-md">
          <div className="w-full bg-white border border-black/[0.06] rounded-[28px] bento-shadow p-8 sm:p-10">
            <div className="mb-7">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#B54708] mb-2">
                Free Account
              </p>
              <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#1D1D1F]">
                Create your studio
              </h1>
              <p className="mt-1.5 text-sm text-[#5C5C62]">
                Start scoring resumes against verifiable role standards and real job postings.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm text-[#B91C1C]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F5F5F2] border border-black/10 rounded-xl text-sm text-[#1D1D1F] placeholder-[#75756E] focus:outline-none focus:bg-white focus:border-[#1D1D1F] focus:ring-2 focus:ring-[#1D1D1F]/10 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Email address
                </label>
                <input
                  id="reg-email"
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
                <label htmlFor="reg-password" className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Password <span className="font-normal text-[#5C5C62]">(min 8 characters)</span>
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F5F5F2] border border-black/10 rounded-xl text-sm text-[#1D1D1F] placeholder-[#75756E] focus:outline-none focus:bg-white focus:border-[#1D1D1F] focus:ring-2 focus:ring-[#1D1D1F]/10 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-[#1D1D1F] hover:bg-[#333336] disabled:opacity-60 text-white text-sm font-semibold py-3.5 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D1D1F] focus-visible:ring-offset-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Creating account…
                  </>
                ) : (
                  <>
                    Create free account
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-black/[0.06] flex items-center justify-between text-xs text-[#5C5C62]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                Free to start · No card needed
              </span>
              <Link to="/login" className="font-semibold text-[#1D1D1F] hover:text-[#EB3E2D] transition-colors">
                Already have an account?
              </Link>
            </div>
          </div>
        </HeroBlurMount>
      </main>
    </div>
  );
}
