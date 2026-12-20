import { Activity } from "lucide-react";
import { EmptyState, STATUS_STYLES, formatRelativeTime } from "./overviewUtils";

export default function OverviewActivityTable({
  activities,
  onNavigate,
  onViewCandidatesForJob,
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-indigo-600" />
            Recent Recruitment Activity
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Live audit feed generated from your jobs, uploaded resumes, and recruiter decisions.
          </p>
        </div>
      </div>

      {activities.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={Activity}
            title="No recruitment activity yet"
            description="Creating a Job Description, uploading resumes, or reviewing candidates will populate this live activity table."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Event</th>
                <th className="px-5 py-3">Candidate / Role</th>
                <th className="px-5 py-3">Details</th>
                <th className="px-5 py-3">Match Score</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activities.map((item) => {
                const st = STATUS_STYLES[item.statusKey] || STATUS_STYLES.pending_review;
                return (
                  <tr
                    key={item.id}
                    onClick={() => {
                      if (item.targetPage === "candidates" && onViewCandidatesForJob) {
                        onViewCandidatesForJob(item.jobId);
                      } else {
                        onNavigate(item.targetPage);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-5 py-3 font-medium text-slate-900">{item.action}</td>
                    <td className="px-5 py-3 text-slate-800">{item.entity}</td>
                    <td className="px-5 py-3 text-xs text-slate-500">{item.detail}</td>
                    <td className="px-5 py-3 text-xs font-semibold text-slate-800">
                      {item.score !== null ? `${item.score.toFixed(1)}%` : "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.badge}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500">
                      {formatRelativeTime(item.timestamp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
