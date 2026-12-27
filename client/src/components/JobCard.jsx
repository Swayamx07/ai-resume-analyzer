import { useState } from "react";
import API from "../api";
import { Bookmark, Check, ExternalLink, Loader2, MapPin } from "lucide-react";

function getSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return "";
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

export default function JobCard({ job, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(Boolean(job?.saved));
  const [error, setError] = useState("");

  const safeHref = getSafeExternalUrl(job?.link);

  const handleSave = async () => {
    if (!safeHref) {
      setError("No valid HTTP/HTTPS job link available to bookmark.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await API.post("/saved-jobs", {
        title: job.title,
        company: job.company,
        location: job.location,
        link: safeHref,
      });
      setSaved(true);
      if (typeof onSaved === "function") onSaved(job);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to save job.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="flex flex-col justify-between rounded-[24px] bg-white border border-black/[0.06] bento-shadow p-6 hover:-translate-y-0.5 transition-transform">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#B54708] truncate">
            {job.company || "Company"}
          </p>
          {job.source && (
            <span className="shrink-0 rounded-md bg-[#F5F5F2] border border-black/8 px-2 py-0.5 text-[10px] font-semibold text-[#5C5C62]">
              {job.source}
            </span>
          )}
        </div>
        <h3 className="mt-1 text-lg font-bold tracking-tight text-[#1D1D1F] leading-snug break-words">
          {job.title}
        </h3>
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#5C5C62]">
          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{job.location || "Remote / Flexible"}</span>
        </p>

        {error && (
          <p role="alert" className="mt-3 text-xs text-[#B91C1C]">
            {error}
          </p>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-black/[0.06] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || saved || !safeHref}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312] disabled:opacity-60 ${
            saved
              ? "bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]"
              : "bg-[#F5F5F2] hover:bg-[#E7E7E2] text-[#1D1D1F] border border-black/8"
          }`}
        >
          {saving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : saved ? (
            <>
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              Saved
            </>
          ) : (
            <>
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              Save Job
            </>
          )}
        </button>

        {safeHref && (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#131312] hover:bg-[#272724] text-[#F5F5F0] px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#131312]"
          >
            Apply
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}
