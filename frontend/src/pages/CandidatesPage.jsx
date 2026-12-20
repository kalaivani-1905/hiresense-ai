import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  Columns2,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import CandidateCompareModal from "../components/candidates/CandidateCompareModal";
import CandidateProfileDrawer from "../components/candidates/CandidateProfileDrawer";
import { STATUS_META, scoreBadgeClasses } from "../components/candidates/candidateUtils";
import { api } from "../services/api";

export default function CandidatesPage({
  jobs,
  selectedJobId,
  onSelectJob,
  candidates,
  loading,
  mongoConnected,
  onRefresh,
  onNavigate,
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [actionId, setActionId] = useState("");
  const [reanalyzing, setReanalyzing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [piiRevealed, setPiiRevealed] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const [compareIds, setCompareIds] = useState([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  const comparedCandidates = useMemo(
    () => compareIds.map((id) => candidates.find((c) => c.id === id)).filter(Boolean),
    [compareIds, candidates]
  );

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (statusFilter !== "all" && c.review_status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          c.full_name,
          c.source_filename,
          c.job_title || "",
          ...(c.technical_skills || []),
          ...(c.matched_skills || []),
          ...(c.missing_skills || []),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [candidates, statusFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      all: candidates.length,
      shortlisted: candidates.filter((c) => c.review_status === "shortlisted").length,
      human_review: candidates.filter((c) => c.review_status === "human_review").length,
      pending_review: candidates.filter((c) => c.review_status === "pending_review").length,
    }),
    [candidates]
  );

  useEffect(() => {
    if (!selectedCandidate) return;
    const updated = candidates.find((c) => c.id === selectedCandidate.id);
    if (updated) {
      setSelectedCandidate((prev) =>
        prev
          ? {
              ...updated,
              email_revealed: piiRevealed ? prev.email_revealed : null,
              phone_revealed: piiRevealed ? prev.phone_revealed : null,
            }
          : null
      );
    }
  }, [candidates]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleCompare(candidateId) {
    setError("");
    setCompareIds((prev) => {
      if (prev.includes(candidateId)) return prev.filter((id) => id !== candidateId);
      if (prev.length >= 4) {
        setError("You can compare up to 4 candidates side by side at a time.");
        return prev;
      }
      return [...prev, candidateId];
    });
  }

  async function openProfile(candidate) {
    setError("");
    setPiiRevealed(false);
    setSelectedCandidate(candidate);
    setNotesDraft(candidate.recruiter_notes || "");
    setProfileLoading(true);
    try {
      const fresh = await api.getCandidate(candidate.id, false);
      setSelectedCandidate({ ...fresh, rank: candidate.rank });
      setNotesDraft(fresh.recruiter_notes || "");
    } catch (err) {
      setError(err.message || "Failed to load candidate profile.");
    } finally {
      setProfileLoading(false);
    }
  }

  async function toggleRevealPii() {
    if (!selectedCandidate) return;
    if (piiRevealed) {
      setPiiRevealed(false);
      setSelectedCandidate((prev) =>
        prev ? { ...prev, email_revealed: null, phone_revealed: null } : null
      );
      return;
    }
    setProfileLoading(true);
    try {
      const revealed = await api.getCandidate(selectedCandidate.id, true);
      setSelectedCandidate((prev) => (prev ? { ...revealed, rank: prev.rank } : revealed));
      setPiiRevealed(true);
    } catch (err) {
      setError(err.message || "Could not reveal contact details.");
    } finally {
      setProfileLoading(false);
    }
  }

  async function handleReviewStatus(candidate, nextStatus) {
    setError("");
    setNotice("");
    setActionId(candidate.id);
    try {
      const updated = await api.updateCandidateReview(candidate.id, { review_status: nextStatus });
      setNotice(`Marked ${candidate.full_name} as ${STATUS_META[nextStatus].label}.`);
      if (selectedCandidate?.id === candidate.id) {
        setSelectedCandidate((prev) =>
          prev
            ? {
                ...updated,
                rank: prev.rank,
                email_revealed: piiRevealed ? prev.email_revealed : null,
                phone_revealed: piiRevealed ? prev.phone_revealed : null,
              }
            : null
        );
      }
      await onRefresh(selectedJobId);
    } catch (err) {
      setError(err.message || "Failed to update review status.");
    } finally {
      setActionId("");
    }
  }

  async function handleSaveNotes() {
    if (!selectedCandidate) return;
    setError("");
    setNotice("");
    setSavingNotes(true);
    try {
      const updated = await api.updateCandidateReview(selectedCandidate.id, {
        review_status: selectedCandidate.review_status,
        recruiter_notes: notesDraft,
      });
      setSelectedCandidate((prev) =>
        prev
          ? {
              ...updated,
              rank: prev.rank,
              email_revealed: piiRevealed ? prev.email_revealed : null,
              phone_revealed: piiRevealed ? prev.phone_revealed : null,
            }
          : null
      );
      setNotice("Recruiter notes saved.");
      await onRefresh(selectedJobId);
    } catch (err) {
      setError(err.message || "Failed to save recruiter notes.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleReanalyze() {
    if (!selectedJobId) return;
    setError("");
    setNotice("");
    setReanalyzing(true);
    try {
      await api.reanalyzeJob(selectedJobId);
      setNotice("Re-analyzed all candidates against the current Job Description.");
      await onRefresh(selectedJobId);
    } catch (err) {
      setError(err.message || "Failed to re-analyze candidates.");
    } finally {
      setReanalyzing(false);
    }
  }

  async function handleDelete(candidate) {
    setError("");
    setNotice("");
    setActionId(candidate.id);
    try {
      await api.deleteCandidate(candidate.id);
      if (selectedCandidate?.id === candidate.id) setSelectedCandidate(null);
      setCompareIds((prev) => prev.filter((id) => id !== candidate.id));
      setNotice(`Removed ${candidate.full_name}.`);
      await onRefresh(selectedJobId);
    } catch (err) {
      setError(err.message || "Failed to delete candidate.");
    } finally {
      setActionId("");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Ranked Candidates</h2>
          <p className="mt-1 text-sm text-slate-600">
            Ranked highest to lowest using transparent weighted scores and real resume evidence. No candidate is automatically rejected.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedJobId && (
            <button
              type="button"
              onClick={handleReanalyze}
              disabled={reanalyzing || candidates.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reanalyzing ? "animate-spin" : ""}`} />
              Re-analyze Job
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("resumes")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Upload More Resumes
          </button>
        </div>
      </div>

      {!mongoConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          MongoDB is disconnected. Start MongoDB to view screened candidates.
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</div>}

      {/* Filters bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedJobId}
            onChange={(e) => onSelectJob(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Job Descriptions</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title} ({job.candidate_count})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: "all", label: `All (${counts.all})` },
              { id: "shortlisted", label: `Shortlisted (${counts.shortlisted})` },
              { id: "human_review", label: `Human Review (${counts.human_review})` },
              { id: "pending_review", label: `Pending (${counts.pending_review})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.id ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or skill..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Compare bar */}
      {compareIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm">
          <div className="flex items-center gap-2 font-medium text-indigo-900">
            <Columns2 className="h-4 w-4 text-indigo-600" />
            <span>
              {compareIds.length} candidate{compareIds.length === 1 ? "" : "s"} selected for comparison
              {compareIds.length < 2 ? " (select at least 2)" : ""}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setCompareIds([])} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100">
              Clear
            </button>
            <button
              type="button"
              disabled={compareIds.length < 2}
              onClick={() => setShowCompareModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare Side-by-Side
            </button>
          </div>
        </div>
      )}

      {/* Candidate cards */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Loading ranked candidates...
        </div>
      ) : filteredCandidates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">No candidates match this view</h3>
          <p className="mt-1 text-sm text-slate-500">
            {candidates.length === 0
              ? "Upload PDF or DOCX resumes to generate ranked candidate evaluations."
              : "Try clearing the search query or switching status filter."}
          </p>
          {candidates.length === 0 && (
            <button type="button" onClick={() => onNavigate("resumes")} className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              Go to Resume Upload
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredCandidates.map((candidate) => {
            const st = STATUS_META[candidate.review_status] || STATUS_META.pending_review;
            const total = candidate.score_breakdown?.total_score ?? 0;
            const busy = actionId === candidate.id;
            const isChecked = compareIds.includes(candidate.id);
            return (
              <article
                key={candidate.id}
                className={`rounded-xl border bg-white p-5 transition-all hover:shadow-xs ${
                  isChecked ? "border-indigo-400 ring-1 ring-indigo-100" : "border-slate-200"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label className="inline-flex cursor-pointer items-center" title="Select to compare side by side">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCompare(candidate.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                      </label>
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-slate-900 px-2 text-xs font-bold text-white">
                        #{candidate.rank ?? "-"}
                      </span>
                      <button type="button" onClick={() => openProfile(candidate)} className="text-left text-base font-bold text-slate-900 hover:text-indigo-700">
                        {candidate.full_name}
                      </button>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.classes}`}>
                        {st.label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        <Sparkles className="h-3 w-3" />
                        {candidate.analysis_mode === "llm" ? "AI Explanation" : "Rule-based"}
                      </span>
                      {candidate.is_likely_resume === false && (
                        <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Verify document type
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      {candidate.job_title && (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Briefcase className="h-3.5 w-3.5" />
                          {candidate.job_title}
                        </span>
                      )}
                      <span>{candidate.email_masked || "Email not found"}</span>
                      <span>Experience: {candidate.experience_label || `${candidate.years_experience || 0} yr(s)`}</span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" />
                        {candidate.source_filename}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-700">{candidate.evidence_summary}</p>

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {candidate.matched_skills.slice(0, 8).map((skill) => (
                        <span key={`m-${skill}`} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          ✓ {skill}
                        </span>
                      ))}
                      {candidate.missing_skills.slice(0, 6).map((skill) => (
                        <span key={`miss-${skill}`} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          ? {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-3 lg:w-64 lg:items-end">
                    <div className="flex w-full items-center justify-between gap-3 lg:justify-end">
                      <div className="text-left text-[11px] text-slate-500 lg:text-right">
                        <p>
                          Req {(candidate.score_breakdown.required_skills_score ?? 0).toFixed(0)} · Exp {(candidate.score_breakdown.experience_score ?? 0).toFixed(0)} · Proj {(candidate.score_breakdown.projects_score ?? 0).toFixed(0)}
                        </p>
                        <p>
                          Edu {(candidate.score_breakdown.education_score ?? 0).toFixed(0)} · Pref {(candidate.score_breakdown.preferred_skills_score ?? 0).toFixed(0)}
                        </p>
                      </div>
                      <span className={`rounded-xl px-3.5 py-2 text-lg font-bold ${scoreBadgeClasses(total)}`}>
                        {total.toFixed(1)}%
                      </span>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-1.5 lg:justify-end">
                      <button type="button" onClick={() => openProfile(candidate)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        View Profile
                      </button>
                      <button
                        type="button"
                        disabled={busy || candidate.review_status === "shortlisted"}
                        onClick={() => handleReviewStatus(candidate, "shortlisted")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Shortlist
                      </button>
                      <button
                        type="button"
                        disabled={busy || candidate.review_status === "human_review"}
                        onClick={() => handleReviewStatus(candidate, "human_review")}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Review
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(candidate)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title="Delete candidate"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <CandidateProfileDrawer
        candidate={selectedCandidate}
        piiRevealed={piiRevealed}
        profileLoading={profileLoading}
        actionId={actionId}
        notesDraft={notesDraft}
        savingNotes={savingNotes}
        onClose={() => setSelectedCandidate(null)}
        onTogglePii={toggleRevealPii}
        onUpdateStatus={handleReviewStatus}
        onNotesChange={setNotesDraft}
        onSaveNotes={handleSaveNotes}
      />

      {showCompareModal && (
        <CandidateCompareModal
          candidates={comparedCandidates}
          onClose={() => setShowCompareModal(false)}
          onUpdateStatus={handleReviewStatus}
        />
      )}
    </div>
  );
}
