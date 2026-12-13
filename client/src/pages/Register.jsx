import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { UserPlus } from "lucide-react";
import API from "../api";
import HeroBackground from "../components/HeroBackground";

function Register() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const navigate = useNavigate();

    const handleRegister = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            await API.post("/auth/register", { name, email, password });
            navigate("/login");
        } catch (err) {
            setError(err?.response?.data?.message || "Registration failed. Check your details and try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-10">
            <HeroBackground />

            <div className="w-full max-w-md space-y-6">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-xs font-medium text-sky-300">
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>New Workspace Account</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-50 text-balance">
                        Create your account
                    </h1>
                    <p className="text-sm text-slate-400">
                        Track resume evaluations, skill gaps, and target roles over time.
                    </p>
                </div>

                <div className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-6 sm:p-8 shadow-2xl">
                    <form onSubmit={handleRegister} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-200">
                                Full name
                            </label>
                            <input
                                id="reg-name"
                                name="name"
                                type="text"
                                autoComplete="name"
                                placeholder="Alex Mercer…"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d16] border border-slate-700 text-slate-100 text-sm placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                minLength={2}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="reg-email" className="block text-sm font-medium text-slate-200">
                                Email address
                            </label>
                            <input
                                id="reg-email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                spellCheck={false}
                                placeholder="you@example.com…"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d16] border border-slate-700 text-slate-100 text-sm placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="reg-password" className="block text-sm font-medium text-slate-200">
                                Password (minimum 8 characters)
                            </label>
                            <input
                                id="reg-password"
                                name="password"
                                type="password"
                                autoComplete="new-password"
                                placeholder="At least 8 characters…"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d16] border border-slate-700 text-slate-100 text-sm placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                minLength={8}
                                required
                            />
                        </div>

                        {error && (
                            <div role="alert" aria-live="polite" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                        >
                            {loading ? "Creating account…" : "Create account"}
                        </button>

                        <p className="text-sm text-slate-400 text-center pt-2">
                            Already have an account?{" "}
                            <Link to="/login" className="text-sky-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded">
                                Sign in
                            </Link>
                        </p>
                    </form>
                </div>
            </div>
        </div>
    );
}

export default Register;
