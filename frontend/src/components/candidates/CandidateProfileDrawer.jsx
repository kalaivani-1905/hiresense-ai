import {
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FolderGit2,
  GraduationCap,
  Quote,
  UserCheck,
  X,
} from "lucide-react";
import { ProfileList, ScoreBar, scoreBadgeClasses } from "./candidateUtils";

export default function CandidateProfileDrawer({
  candidate,
  piiRevealed,
  profileLoading,
  actionId,
  notesDraft,
  savingNotes,
  onClose,
  onTogglePii,
  onUpdateStatus,
  onNotesChange,
  onSaveNotes,
}) {
  if (!candidate) return null;

  const sb = candidate.score_breakdown;
  const w = sb.weights_used;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {candidate.rank && (
                <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                  Rank #{candidate.rank}
                </span>
              )}
              <h3 className="text-xl font-bold text-slate-900">{candidate.full_name}</h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {candidate.job_title} · Source: {candidate.source_filename}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close profile"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* PII Contact Panel */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="space-y-1 text-slate-700">
              <p>
                <span className="font-semibold">Email:</span>{" "}
                {piiRevealed
                  ? candidate.email_revealed || "Not detected"
                  : candidate.email_masked || "Not detected"}
              </p>
              <p>
                <span className="font-semibold">Phone:</span>{" "}
                {piiRevealed
                  ? candidate.phone_revealed || "Not detected"
                  : candidate.phone_masked || "Not detected"}
              </p>
            </div>
            <button
              type="button"
              onClick={onTogglePii}
              disabled={profileLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {piiRevealed ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hide Contact
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Reveal Contact
                </>
              )}
            </button>
          </div>

          {/* Transparent Score Breakdown */}
          <section className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">Explainable Match Score</h4>
              <span className={`rounded-lg px-3 py-1 text-sm font-bold ${scoreBadgeClasses(sb.total_score)}`}>
                {sb.total_score.toFixed(1)} / 100
              </span>
            </div>
            <ScoreBar label="Required Skills" score={sb.required_skills_score ?? 0} weight={w.required_skills ?? 40} />
            <ScoreBar label="Relevant Experience" score={sb.experience_score ?? 0} weight={w.experience ?? 25} />
            <ScoreBar label="Projects" score={sb.projects_score ?? 0} weight={w.projects ?? 15} />
            <ScoreBar label="Education" score={sb.education_score ?? 0} weight={w.education ?? 10} />
            <ScoreBar label="Preferred Skills" score={sb.preferred_skills_score ?? 0} weight={w.preferred_skills ?? 10} />
          </section>

          {/* Evidence Summary & Quotes */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900">Why Recommended (Evidence-Based)</h4>
              <span className="text-[11px] font-medium text-slate-500">
                {candidate.analysis_mode === "llm"
                  ? "Generated via AI API (PII-redacted)"
                  : "Deterministic Rule-based Fallback"}
              </span>
            </div>
            <p className="rounded-lg bg-indigo-50/70 p-3.5 text-sm leading-relaxed text-slate-800">
              {candidate.evidence_summary}
            </p>
            {candidate.evidence_quotes?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Actual Resume Evidence Quotes
                </p>
                {candidate.evidence_quotes.map((quote, i) => (
                  <blockquote
                    key={i}
                    className="flex gap-2 rounded-lg border-l-4 border-indigo-400 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700"
                  >
                    <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span>{quote}</span>
                  </blockquote>
                ))}
              </div>
            )}
          </section>

          {/* Matched & Missing Skills */}
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5">
              <h5 className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Matching Skills ({candidate.matched_skills.length})
              </h5>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {candidate.matched_skills.length > 0 ? (
                  candidate.matched_skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200"
                    >
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-500">None matched</span>
                )}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3.5">
              <h5 className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Missing Required Skills ({candidate.missing_skills.length})
              </h5>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {candidate.missing_skills.length > 0 ? (
                  candidate.missing_skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200"
                    >
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-emerald-700">All required skills detected</span>
                )}
              </div>
            </div>
          </section>

          {/* Per-Skill Evidence Mapping */}
          {candidate.skill_evidence && Object.keys(candidate.skill_evidence).length > 0 && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Evidence Per Matched Skill
              </h4>
              <div className="space-y-2">
                {Object.entries(candidate.skill_evidence).map(([skill, lines]) => (
                  <div key={skill} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                    <span className="font-semibold text-emerald-700">{skill}:</span>{" "}
                    {lines?.length > 0 ? (
                      <span className="text-slate-700">{lines[0]}</span>
                    ) : (
                      <span className="text-slate-400">Matched in extracted skill keywords.</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Extracted Details */}
          <section className="space-y-4">
            <ProfileList
              icon={Briefcase}
              title={`Experience (${candidate.experience_label || `${candidate.years_experience || 0} yrs`})`}
              items={candidate.experience}
            />
            <ProfileList icon={GraduationCap} title="Education" items={candidate.education} />
            <ProfileList icon={FolderGit2} title="Projects" items={candidate.projects} />
            <ProfileList icon={Award} title="Certifications" items={candidate.certifications} />

            <div>
              <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                All Extracted Technical Skills
              </h5>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {candidate.technical_skills?.length > 0 ? (
                  candidate.technical_skills.map((s) => (
                    <span key={s} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                      {s}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">None extracted</span>
                )}
              </div>
            </div>
          </section>

          {/* Recruiter Review Controls */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h4 className="text-sm font-semibold text-slate-900">Human Recruiter Decision</h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onUpdateStatus(candidate, "shortlisted")}
                disabled={actionId === candidate.id}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  candidate.review_status === "shortlisted"
                    ? "bg-emerald-700 text-white ring-2 ring-emerald-300"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Shortlist
              </button>
              <button
                type="button"
                onClick={() => onUpdateStatus(candidate, "human_review")}
                disabled={actionId === candidate.id}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  candidate.review_status === "human_review"
                    ? "bg-amber-600 text-white ring-2 ring-amber-300"
                    : "bg-amber-500 text-white hover:bg-amber-600"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Mark for Human Review
              </button>
              <button
                type="button"
                onClick={() => onUpdateStatus(candidate, "pending_review")}
                disabled={actionId === candidate.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Clock className="h-3.5 w-3.5" />
                Pending
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Recruiter Notes</label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="Add interview feedback, verification notes, or follow-up questions..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={onSaveNotes}
                disabled={savingNotes}
                className="mt-2 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingNotes ? "Saving..." : "Save Notes"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
