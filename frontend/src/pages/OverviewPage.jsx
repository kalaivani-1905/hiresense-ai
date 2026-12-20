import { useMemo } from "react";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  FileSearch,
  FileText,
  FileUp,
  MapPin,
  Megaphone,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import OverviewActivityTable from "../components/overview/OverviewActivityTable";
import OverviewCharts from "../components/overview/OverviewCharts";
import { EmptyState, KpiCard, formatRelativeTime } from "../components/overview/overviewUtils";

export default function OverviewPage({
  recruiter,
  jobs = [],
  candidates = [],
  health,
  healthError,
  onNavigate,
  onUploadForJob,
  onViewCandidatesForJob,
}) {
  const analytics = useMemo(() => {
    const totalJobs = jobs.length;
    const totalResumes = candidates.length;
    const analyzedCandidates = candidates.filter(
      (c) => Boolean(c.evidence_summary) || typeof c.score_breakdown?.total_score === "number"
    );
    const analyzedCount = analyzedCandidates.length;
    const shortlistedCount = candidates.filter((c) => c.review_status === "shortlisted").length;
    const humanReviewCount = candidates.filter((c) => c.review_status === "human_review").length;
    const pendingReviewCount = candidates.filter((c) => c.review_status === "pending_review").length;
    const underReviewCount = humanReviewCount + pendingReviewCount;

    const pdfCount = candidates.filter((c) => (c.source_filename || "").toLowerCase().endsWith(".pdf")).length;
    const docxCount = candidates.filter((c) => (c.source_filename || "").toLowerCase().endsWith(".docx")).length;

    const avgScore =
      analyzedCount > 0
        ? analyzedCandidates.reduce((sum, c) => sum + (c.score_breakdown?.total_score || 0), 0) / analyzedCount
        : 0;
    const shortlistRate = totalResumes > 0 ? Math.round((shortlistedCount / totalResumes) * 100) : 0;

    const buckets = [
      { range: "0–39%", count: 0, fill: "#94a3b8" },
      { range: "40–59%", count: 0, fill: "#f59e0b" },
      { range: "60–79%", count: 0, fill: "#4f46e5" },
      { range: "80–100%", count: 0, fill: "#059669" },
    ];
    for (const c of analyzedCandidates) {
      const score = c.score_breakdown?.total_score ?? 0;
      if (score >= 80) buckets[3].count += 1;
      else if (score >= 60) buckets[2].count += 1;
      else if (score >= 40) buckets[1].count += 1;
      else buckets[0].count += 1;
    }

    const statusData = [
      { name: "Shortlisted", value: shortlistedCount, color: "#059669" },
      { name: "Human Review", value: humanReviewCount, color: "#d97706" },
      { name: "Pending Review", value: pendingReviewCount, color: "#64748b" },
    ].filter((item) => item.value > 0);

    const dimensionAvg =
      analyzedCount > 0
        ? {
            required_skills: Math.round(analyzedCandidates.reduce((s, c) => s + (c.score_breakdown?.required_skills_score ?? c.score_breakdown?.skills_score ?? 0), 0) / analyzedCount),
            experience: Math.round(analyzedCandidates.reduce((s, c) => s + (c.score_breakdown?.experience_score || 0), 0) / analyzedCount),
            projects: Math.round(analyzedCandidates.reduce((s, c) => s + (c.score_breakdown?.projects_score || 0), 0) / analyzedCount),
            education: Math.round(analyzedCandidates.reduce((s, c) => s + (c.score_breakdown?.education_score ?? c.score_breakdown?.qualifications_score ?? 0), 0) / analyzedCount),
            preferred_skills: Math.round(analyzedCandidates.reduce((s, c) => s + (c.score_breakdown?.preferred_skills_score || 0), 0) / analyzedCount),
          }
        : null;

    const recentJobs = [...jobs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5);

    const events = [];
    for (const job of jobs) {
      events.push({
        id: `job-${job.id}`,
        timestamp: job.created_at,
        action: "Job Created",
        entity: job.title,
        detail: `${job.department} · ${job.location}`,
        statusKey: "job_created",
        score: null,
        targetPage: "jobs",
        jobId: job.id,
      });
    }
    for (const c of candidates) {
      events.push({
        id: `upload-${c.id}`,
        timestamp: c.uploaded_at,
        action: "Resume Analyzed",
        entity: c.full_name,
        detail: c.job_title || c.source_filename || "Screening completed",
        statusKey: c.review_status,
        score: c.score_breakdown?.total_score ?? null,
        targetPage: "candidates",
        jobId: c.job_id,
      });
      if (c.reviewed_at && c.review_status !== "pending_review") {
        events.push({
          id: `review-${c.id}`,
          timestamp: c.reviewed_at,
          action: c.review_status === "shortlisted" ? "Candidate Shortlisted" : "Marked for Review",
          entity: c.full_name,
          detail: c.job_title || "Recruiter evaluation updated",
          statusKey: c.review_status,
          score: c.score_breakdown?.total_score ?? null,
          targetPage: "candidates",
          jobId: c.job_id,
        });
      }
    }
    events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
      totalJobs,
      totalResumes,
      analyzedCount,
      shortlistedCount,
      humanReviewCount,
      pendingReviewCount,
      underReviewCount,
      pdfCount,
      docxCount,
      avgScore,
      shortlistRate,
      buckets,
      statusData,
      dimensionAvg,
      recentJobs,
      recentActivity: events.slice(0, 8),
    };
  }, [jobs, candidates]);

  const pipelineStages = [
    { label: "Uploaded", count: analytics.totalResumes, barColor: "bg-slate-600", badgeColor: "text-slate-700 bg-slate-100", helper: "Resumes received" },
    { label: "Analyzed", count: analytics.analyzedCount, barColor: "bg-indigo-600", badgeColor: "text-indigo-700 bg-indigo-50", helper: "Scored against JD" },
    { label: "Under Review", count: analytics.underReviewCount, barColor: "bg-amber-500", badgeColor: "text-amber-800 bg-amber-50", helper: `${analytics.humanReviewCount} human · ${analytics.pendingReviewCount} pending` },
    { label: "Shortlisted", count: analytics.shortlistedCount, barColor: "bg-emerald-600", badgeColor: "text-emerald-700 bg-emerald-50", helper: "Selected for next stage" },
  ];

  const firstName = recruiter?.full_name?.trim().split(/\s+/)[0] || "Recruiter";

  const quickActions = [
    { label: "Create Job Description", description: "Define skills & weights", icon: Plus, style: "bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600 shadow-xs", iconStyle: "bg-indigo-500/40 text-white", onClick: () => onNavigate("jobs") },
    { label: "Upload Resumes", description: "Batch PDF & DOCX", icon: FileUp, style: "bg-white text-slate-900 hover:bg-slate-50 border-slate-200", iconStyle: "bg-indigo-50 text-indigo-600", onClick: () => onNavigate("resumes") },
    { label: "Analyze Candidates", description: "Scores & evidence", icon: FileSearch, style: "bg-white text-slate-900 hover:bg-slate-50 border-slate-200", iconStyle: "bg-emerald-50 text-emerald-600", onClick: () => onNavigate("candidates") },
    { label: "Generate Job Posting", description: "AI studio & boards", icon: Megaphone, style: "bg-white text-slate-900 hover:bg-slate-50 border-slate-200", iconStyle: "bg-amber-50 text-amber-700", onClick: () => onNavigate("postings") },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            {recruiter?.company_name || "Talent Workspace"}
          </p>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {firstName}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live recruitment metrics, candidate pipeline health, and transparent screening activity.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs sm:self-auto">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          <span>{analytics.analyzedCount > 0 ? `Avg. Match Score: ${analytics.avgScore.toFixed(1)}%` : "Awaiting first screening batch"}</span>
        </div>
      </div>

      {(healthError || (health && !health.mongodb_connected)) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">System Setup Notice</p>
          <p className="mt-1">
            {healthError
              ? `Cannot reach FastAPI backend: ${healthError}. Start the backend server on port 8000.`
              : `MongoDB is not connected (${health.mongodb_error || "connection refused"}). Start MongoDB locally or set MONGODB_URI in backend/.env to enable live analytics.`}
          </p>
        </div>
      )}

      {/* Quick Actions */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <button key={action.label} type="button" onClick={action.onClick} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all ${action.style}`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${action.iconStyle}`}>
                <Icon className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{action.label}</p>
                <p className={`truncate text-xs ${action.label === "Create Job Description" ? "text-indigo-100" : "text-slate-500"}`}>
                  {action.description}
                </p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Four Overview KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={Briefcase} iconBg="bg-indigo-50 text-indigo-600" label="Total Active Jobs" value={analytics.totalJobs} subtitle={analytics.totalJobs > 0 ? `${jobs.reduce((sum, j) => sum + (j.required_skills?.length || 0), 0)} required skills tracked` : "No active roles yet"} onClick={() => onNavigate("jobs")} />
        <KpiCard icon={FileText} iconBg="bg-slate-100 text-slate-700" label="Total Resumes" value={analytics.totalResumes} subtitle={analytics.totalResumes > 0 ? `${analytics.pdfCount} PDF · ${analytics.docxCount} DOCX` : "Upload PDF or DOCX files"} onClick={() => onNavigate("resumes")} />
        <KpiCard icon={Users} iconBg="bg-amber-50 text-amber-700" label="Candidates Analyzed" value={analytics.analyzedCount} subtitle={analytics.analyzedCount > 0 ? `Avg score ${analytics.avgScore.toFixed(1)}% · ${analytics.underReviewCount} under review` : "Ready for screening"} onClick={() => onNavigate("candidates")} />
        <KpiCard icon={CheckCircle2} iconBg="bg-emerald-50 text-emerald-600" label="Shortlisted Candidates" value={analytics.shortlistedCount} subtitle={analytics.totalResumes > 0 ? `${analytics.shortlistRate}% shortlist rate` : "No candidates shortlisted"} onClick={() => onNavigate("candidates")} />
      </section>

      <OverviewCharts analytics={analytics} onNavigate={onNavigate} />

      {/* Candidate Pipeline & Recent Jobs */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Candidate Pipeline</h3>
              <p className="mt-0.5 text-xs text-slate-500">Live conversion across screening stages.</p>
            </div>
            <button type="button" onClick={() => onNavigate("candidates")} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
              Open board
            </button>
          </div>
          <div className="mt-5 space-y-4">
            {pipelineStages.map((stage) => {
              const pct = analytics.totalResumes > 0 ? Math.round((stage.count / analytics.totalResumes) * 100) : 0;
              return (
                <div key={stage.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div>
                      <span className="font-semibold text-slate-800">{stage.label}</span>
                      <span className="ml-2 text-xs text-slate-400">{stage.helper}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-500">{pct}%</span>
                      <span className={`min-w-8 rounded-full px-2 py-0.5 text-center text-xs font-bold ${stage.badgeColor}`}>
                        {stage.count}
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full transition-all ${stage.barColor}`} style={{ width: `${analytics.totalResumes > 0 ? Math.max(pct, stage.count > 0 ? 6 : 0) : 0}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {analytics.totalResumes === 0 && (
            <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2 text-center text-xs text-slate-500">
              Pipeline metrics update automatically when resumes are uploaded.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Recent Job Descriptions</h3>
              <p className="mt-0.5 text-xs text-slate-500">Latest active roles stored in MongoDB.</p>
            </div>
            <button type="button" onClick={() => onNavigate("jobs")} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
              Manage all
            </button>
          </div>
          <div className="mt-4">
            {analytics.recentJobs.length === 0 ? (
              <EmptyState icon={Briefcase} title="No Job Descriptions yet" description="Create your first Job Description to define skill requirements and begin screening resumes." actionLabel="Create Job Description" onAction={() => onNavigate("jobs")} />
            ) : (
              <div className="divide-y divide-slate-100">
                {analytics.recentJobs.map((job) => (
                  <div key={job.id} className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{job.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        <span>{job.department}</span>
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{job.location}</span>
                        <span>{job.experience_level}</span>
                        <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{formatRelativeTime(job.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"><Users className="h-3 w-3" />{job.candidate_count}</span>
                      <button type="button" onClick={() => (onUploadForJob ? onUploadForJob(job.id) : onNavigate("resumes"))} className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">Upload</button>
                      <button type="button" onClick={() => (onViewCandidatesForJob ? onViewCandidatesForJob(job.id) : onNavigate("candidates"))} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Candidates</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <OverviewActivityTable
        activities={analytics.recentActivity}
        onNavigate={onNavigate}
        onViewCandidatesForJob={onViewCandidatesForJob}
      />
    </div>
  );
}
