import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  Globe,
  Loader2,
  Megaphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../services/api";

const TONES = [
  "Professional & Inclusive",
  "Energetic & Startup",
  "Concise & Direct",
  "Formal & Corporate",
];

const PRIORITY_STYLES = {
  High: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Medium: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Optional: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function JobPostingStudioPage({
  jobs,
  selectedJobId,
  onSelectJob,
  mongoConnected,
  onNavigate,
}) {
  const [tone, setTone] = useState(TONES[0]);
  const [companyOverview, setCompanyOverview] = useState("");
  const [benefits, setBenefits] = useState("");
  const [applyInstructions, setApplyInstructions] = useState("");

  const [generating, setGenerating] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [postings, setPostings] = useState([]);
  const [activePosting, setActivePosting] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");

  const targetJobId = selectedJobId || jobs[0]?.id || "";

  const loadPostings = useCallback(async () => {
    if (!mongoConnected) return;
    setLoadingHistory(true);
    try {
      const data = await api.listPostings();
      setPostings(data);
      setActivePosting((prev) => {
        if (prev && data.some((p) => p.id === prev.id)) {
          return prev;
        }
        return data[0] || null;
      });
    } catch (err) {
      setError(err.message || "Failed to load saved job postings.");
    } finally {
      setLoadingHistory(false);
    }
  }, [mongoConnected]);

  useEffect(() => {
    loadPostings();
  }, [loadPostings]);

  async function handleGenerate(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!targetJobId) {
      setError("Please select or create a Job Description first.");
      return;
    }

    setGenerating(true);
    try {
      const created = await api.generateJobPosting(targetJobId, {
        tone,
        company_overview: companyOverview,
        benefits,
        apply_instructions: applyInstructions,
      });
      setActivePosting(created);
      setPostings((prev) => [created, ...prev]);
      setNotice(
        `Generated posting for "${created.job_title}" (${
          created.generation_mode === "llm" ? "AI API" : "Rule-based template"
        }).`
      );
    } catch (err) {
      setError(err.message || "Failed to generate job posting.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(posting) {
    setError("");
    setNotice("");
    try {
      await api.deletePosting(posting.id);
      setPostings((prev) => {
        const next = prev.filter((p) => p.id !== posting.id);
        if (activePosting?.id === posting.id) {
          setActivePosting(next[0] || null);
        }
        return next;
      });
      setNotice("Deleted saved job posting.");
    } catch (err) {
      setError(err.message || "Failed to delete job posting.");
    }
  }

  async function copyText(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      setError("Clipboard access denied. Please copy the text manually.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Job Posting Studio</h2>
        <p className="mt-1 text-sm text-slate-600">
          Generate inclusive, ready-to-publish job postings from any Job Description with tailored recommendations for LinkedIn, Naukri, Indeed, and Internshala.
        </p>
      </div>

      {!mongoConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          MongoDB is disconnected. Start MongoDB to generate and save job postings.
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Megaphone className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            Create a Job Description first
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Select a saved Job Description to generate a job posting and platform recommendations.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("jobs")}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Go to Job Descriptions
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left generator form & saved history */}
          <div className="space-y-6 xl:col-span-5">
            <form
              onSubmit={handleGenerate}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h3 className="text-base font-semibold text-slate-900">
                  Generate New Posting
                </h3>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Source Job Description *
                </label>
                <select
                  value={targetJobId}
                  onChange={(e) => onSelectJob(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} ({job.employment_type} · {job.experience_level})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Writing Tone
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {TONES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Company Overview (optional)
                </label>
                <textarea
                  rows={2}
                  value={companyOverview}
                  onChange={(e) => setCompanyOverview(e.target.value)}
                  placeholder="Briefly describe your mission, team, or product..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Benefits & Perks (optional)
                </label>
                <textarea
                  rows={2}
                  value={benefits}
                  onChange={(e) => setBenefits(e.target.value)}
                  placeholder="e.g., Hybrid flexibility, health cover, learning budget..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Application Instructions (optional)
                </label>
                <input
                  type="text"
                  value={applyInstructions}
                  onChange={(e) => setApplyInstructions(e.target.value)}
                  placeholder="e.g., Apply via our careers portal with your PDF resume."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={generating || !mongoConnected}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Posting...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Job Posting
                  </>
                )}
              </button>
            </form>

            {/* Saved History */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900">
                Saved Postings ({postings.length})
              </h3>
              {loadingHistory ? (
                <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  Loading history...
                </div>
              ) : postings.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  Generated postings will be saved here for easy reuse.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {postings.map((item) => {
                    const selected = activePosting?.id === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                          selected
                            ? "border-indigo-300 bg-indigo-50/70"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActivePosting(item)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate font-semibold text-slate-900">
                            {item.job_title}
                          </p>
                          <p className="mt-0.5 truncate text-slate-500">
                            {item.tone} · {item.generation_mode === "llm" ? "AI" : "Template"}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete posting"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Right output & platform recommendations */}
          <div className="space-y-6 xl:col-span-7">
            {!activePosting ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Megaphone className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No posting selected yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Choose a Job Description on the left and click <strong>Generate Job Posting</strong> to see formatted copy and platform recommendations.
                </p>
              </div>
            ) : (
              <>
                {/* Platform Recommendations */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                      <Globe className="h-4 w-4 text-indigo-600" />
                      Recommended Job Posting Platforms
                    </h3>
                    <span className="text-[11px] font-medium text-slate-500">
                      Ranked for {activePosting.job_title}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {activePosting.platform_recommendations.map((rec) => (
                      <div
                        key={rec.platform}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">
                              {rec.platform}
                            </h4>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {rec.best_for}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              PRIORITY_STYLES[rec.priority] || PRIORITY_STYLES.Optional
                            }`}
                          >
                            {rec.priority} · {rec.suitability_score}%
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-700">
                          {rec.reason}
                        </p>
                        <p className="mt-2 rounded-md bg-white px-2.5 py-1.5 text-[11px] text-slate-600 ring-1 ring-slate-200">
                          <strong>Tip:</strong> {rec.posting_tip}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Full Job Posting */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        {activePosting.headline}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Tone: {activePosting.tone} · Generated via{" "}
                        {activePosting.generation_mode === "llm"
                          ? "AI API"
                          : "Rule-based Template"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(activePosting.full_posting, "full")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === "full" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Posting
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-4 max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">
                    {activePosting.full_posting}
                  </pre>
                </section>

                {/* LinkedIn / Social Short Post */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      LinkedIn / Social Media Post
                    </h3>
                    <button
                      type="button"
                      onClick={() => copyText(activePosting.social_post, "social")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === "social" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Post
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap rounded-lg bg-indigo-50/60 p-4 text-sm leading-relaxed text-slate-800">
                    {activePosting.social_post}
                  </p>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
