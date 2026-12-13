import { useState } from "react";
import { Bookmark, Check, ExternalLink } from "lucide-react";
import API from "../api";

export default function JobCard({ job, onSaved }) {
    const [saved, setSaved] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const handleSave = async () => {
        if (!job?.link) {
            setError("No valid job link available to bookmark.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            await API.post("/saved-jobs", job);
            setSaved(true);
            if (typeof onSaved === "function") onSaved();
        } catch (err) {
            setError(err?.response?.data?.message || "Failed to save job.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <article className="bg-[#111827]/90 border border-slate-400/15 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-400/30 transition-colors">
            <div className="space-y-1.5 min-w-0">
                <h3 className="text-base font-semibold text-slate-100 break-words">{job.title}</h3>
                <p className="text-sm text-slate-300 truncate">{job.company || "Company"}</p>
                <p className="text-xs text-slate-400 truncate">{job.location || "Remote / Flexible"}</p>
            </div>

            {error && (
                <p role="alert" className="text-xs text-rose-300">
                    {error}
                </p>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || saved}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        saved
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : "bg-blue-500/15 text-sky-300 border-blue-500/30 hover:bg-blue-500/25"
                    }`}
                >
                    {saved ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{saved ? "Saved" : saving ? "Saving…" : "Save Job"}</span>
                </button>

                {job.link && (
                    <a
                        href={job.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
                    >
                        <span>Apply</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                )}
            </div>
        </article>
    );
}
