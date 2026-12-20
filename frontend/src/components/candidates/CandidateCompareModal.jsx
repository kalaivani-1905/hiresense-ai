import { Columns2, X } from "lucide-react";
import { STATUS_META, scoreBadgeClasses } from "./candidateUtils";

export default function CandidateCompareModal({ candidates, onClose, onUpdateStatus }) {
  if (!candidates || candidates.length < 2) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Columns2 className="h-5 w-5 text-indigo-600" />
              Side-by-Side Candidate Comparison ({candidates.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Transparent comparison using masked contact details and real resume evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close comparison"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          <table className="w-full min-w-[700px] table-fixed border-collapse text-left text-xs">
            <thead>
              <tr>
                <th className="w-40 border-b border-slate-200 pb-3 pr-4 align-bottom font-semibold uppercase tracking-wide text-slate-500">
                  Metric
                </th>
                {candidates.map((c) => {
                  const st = STATUS_META[c.review_status] || STATUS_META.pending_review;
                  return (
                    <th key={c.id} className="border-b border-slate-200 px-3 pb-3 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">{c.full_name}</p>
                          <p className="mt-0.5 truncate text-[11px] font-normal text-slate-500">
                            {c.job_title || c.source_filename}
                          </p>
                          <span className={`mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.classes}`}>
                            {st.label}
                          </span>
                        </div>
                        <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${scoreBadgeClasses(c.score_breakdown.total_score)}`}>
                          {c.score_breakdown.total_score.toFixed(1)}%
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Score Breakdown</td>
                {candidates.map((c) => (
                  <td key={c.id} className="space-y-1 px-3 py-3 align-top text-slate-700">
                    <p>Req. Skills: <strong>{(c.score_breakdown.required_skills_score ?? 0).toFixed(0)}/100</strong></p>
                    <p>Experience: <strong>{(c.score_breakdown.experience_score ?? 0).toFixed(0)}/100</strong></p>
                    <p>Projects: <strong>{(c.score_breakdown.projects_score ?? 0).toFixed(0)}/100</strong></p>
                    <p>Education: <strong>{(c.score_breakdown.education_score ?? 0).toFixed(0)}/100</strong></p>
                    <p>Pref. Skills: <strong>{(c.score_breakdown.preferred_skills_score ?? 0).toFixed(0)}/100</strong></p>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Experience</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top text-slate-700">
                    {c.experience_label || `${c.years_experience || 0} year(s)`}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Matching Skills</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top">
                    <div className="flex flex-wrap gap-1">
                      {c.matched_skills.length > 0 ? (
                        c.matched_skills.map((s) => (
                          <span key={s} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Missing Required</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top">
                    <div className="flex flex-wrap gap-1">
                      {c.missing_skills.length > 0 ? (
                        c.missing_skills.map((s) => (
                          <span key={s} className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-emerald-700">None missing</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Education</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top text-slate-700">
                    {c.education?.length > 0 ? c.education.slice(0, 2).join(" • ") : "Not detected"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Projects & Certs</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top text-slate-700">
                    {c.projects?.length || 0} project(s) · {c.certifications?.length || 0} cert(s)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Evidence Summary</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top leading-relaxed text-slate-600">
                    {c.evidence_summary}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-slate-700">Actions</td>
                {candidates.map((c) => (
                  <td key={c.id} className="px-3 py-3 align-top">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={c.review_status === "shortlisted"}
                        onClick={() => onUpdateStatus(c, "shortlisted")}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Shortlist
                      </button>
                      <button
                        type="button"
                        disabled={c.review_status === "human_review"}
                        onClick={() => onUpdateStatus(c, "human_review")}
                        className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        Review
                      </button>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
