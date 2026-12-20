import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../services/api";

const SCORE_COLORS = ["#94a3b8", "#f59e0b", "#4f46e5", "#059669"];

function EmptyChart({ message }) {
  return (
    <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
      <BarChart3 className="h-7 w-7 text-slate-300" />
      <p className="mt-2 text-xs text-slate-500">{message}</p>
    </div>
  );
}

export default function AnalyticsReportsPage({
  jobs,
  selectedJobId,
  onSelectJob,
  mongoConnected,
}) {
  const [statusFilter, setStatusFilter] = useState("");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAnalytics = useCallback(async () => {
    if (!mongoConnected) return;
    setLoading(true);
    setError("");
    try {
      const data = await api.getAnalyticsSummary(selectedJobId);
      setSummary(data);
    } catch (err) {
      setError(err.message || "Failed to load recruitment analytics.");
    } finally {
      setLoading(false);
    }
  }, [mongoConnected, selectedJobId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleDownload(format) {
    setError("");
    setNotice("");
    setDownloadingFormat(format);
    try {
      const filename = await api.downloadReport(format, {
        jobId: selectedJobId,
        status: statusFilter,
      });
      setNotice(`Downloaded ${filename} (PII masked).`);
    } catch (err) {
      setError(err.message || `Failed to export ${format.toUpperCase()} report.`);
    } finally {
      setDownloadingFormat("");
    }
  }

  const dimensionChartData = summary
    ? [
        { name: "Req. Skills", score: summary.dimension_averages.required_skills },
        { name: "Experience", score: summary.dimension_averages.experience },
        { name: "Projects", score: summary.dimension_averages.projects },
        { name: "Education", score: summary.dimension_averages.education },
        { name: "Pref. Skills", score: summary.dimension_averages.preferred_skills },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Analytics & Reports
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Live recruitment metrics, skill gap insights, and downloadable privacy-safe CSV/PDF candidate reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!mongoConnected || Boolean(downloadingFormat)}
            onClick={() => handleDownload("csv")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {downloadingFormat === "csv" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            )}
            Download CSV
          </button>
          <button
            type="button"
            disabled={!mongoConnected || Boolean(downloadingFormat)}
            onClick={() => handleDownload("pdf")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {downloadingFormat === "pdf" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download PDF Report
          </button>
        </div>
      </div>

      {/* Filters + Privacy notice */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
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

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
            title="Applies to downloaded CSV/PDF reports"
          >
            <option value="">Export: All Statuses</option>
            <option value="shortlisted">Export: Shortlisted Only</option>
            <option value="human_review">Export: Human Review Only</option>
            <option value="pending_review">Export: Pending Review Only</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>Exported reports automatically mask candidate email & phone PII.</span>
        </div>
      </div>

      {!mongoConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          MongoDB is disconnected. Start MongoDB to load analytics and export reports.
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

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-14 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Computing live recruitment analytics...
        </div>
      ) : !summary ? null : (
        <>
          {/* Summary KPI strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Screened Candidates
                </span>
                <Users className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {summary.totals.total_candidates}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.file_types.pdf} PDF · {summary.file_types.docx} DOCX
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Avg. Match Score
                </span>
                <TrendingUp className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {summary.totals.avg_match_score.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Across {summary.totals.total_jobs} active job(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Shortlist Rate
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {summary.totals.shortlist_rate.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.totals.shortlisted_count} shortlisted ·{" "}
                {summary.totals.human_review_count} human review
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Avg. Experience
                </span>
                <FileText className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {summary.totals.avg_experience_years.toFixed(1)} yrs
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.totals.total_postings} generated job posting(s)
              </p>
            </div>
          </div>

          {/* Charts row 1: Dimension Averages & Score Distribution */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                Average Score by Evaluation Dimension
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Transparent breakdown (0–100 scale) across Required Skills, Experience, Projects, Education, and Preferred Skills.
              </p>
              <div className="mt-4">
                {summary.totals.total_candidates === 0 ? (
                  <EmptyChart message="Upload resumes to compute average dimension scores." />
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={dimensionChartData}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [`${val}/100`, "Avg Score"]}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="score"
                          fill="#4f46e5"
                          radius={[8, 8, 0, 0]}
                          maxBarSize={56}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                Match Score Distribution
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Candidate count across overall score brackets.
              </p>
              <div className="mt-4">
                {summary.totals.total_candidates === 0 ? (
                  <EmptyChart message="Upload resumes to inspect match score distribution." />
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.score_distribution}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="range"
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={{ stroke: "#e2e8f0" }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val) => [`${val} candidate(s)`, "Count"]}
                          contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                            fontSize: "12px",
                          }}
                        />
                        <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={56}>
                          {summary.score_distribution.map((entry, idx) => (
                            <Cell
                              key={entry.range}
                              fill={SCORE_COLORS[idx % SCORE_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Skill insights row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                Top Matched Skills
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Most frequently demonstrated skills across screened candidates.
              </p>
              <div className="mt-4">
                {summary.top_matched_skills.length === 0 ? (
                  <EmptyChart message="No matched skills recorded yet." />
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.top_matched_skills}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="skill"
                          width={95}
                          tick={{ fontSize: 11, fill: "#334155" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip formatter={(val) => [`${val} candidate(s)`, "Matched"]} />
                        <Bar
                          dataKey="count"
                          fill="#059669"
                          radius={[0, 6, 6, 0]}
                          maxBarSize={22}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-semibold text-slate-900">
                Top Skill Gaps (Missing Required)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Required JD skills most often absent in resumes — verify during interviews.
              </p>
              <div className="mt-4">
                {summary.top_missing_skills.length === 0 ? (
                  <EmptyChart message="No missing required skills detected." />
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.top_missing_skills}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="skill"
                          width={95}
                          tick={{ fontSize: 11, fill: "#334155" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip formatter={(val) => [`${val} candidate(s)`, "Missing"]} />
                        <Bar
                          dataKey="count"
                          fill="#d97706"
                          radius={[0, 6, 6, 0]}
                          maxBarSize={22}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Performance by Job table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <Briefcase className="h-4 w-4 text-indigo-600" />
                Screening Summary by Job Description
              </h3>
            </div>
            {summary.candidates_by_job.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No Job Descriptions available yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Job Title</th>
                      <th className="px-5 py-3">Department</th>
                      <th className="px-5 py-3 text-right">Candidates</th>
                      <th className="px-5 py-3 text-right">Avg. Score</th>
                      <th className="px-5 py-3 text-right">Human Review</th>
                      <th className="px-5 py-3 text-right">Shortlisted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.candidates_by_job.map((row) => (
                      <tr key={row.job_id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          {row.job_title}
                        </td>
                        <td className="px-5 py-3 text-slate-600">{row.department}</td>
                        <td className="px-5 py-3 text-right text-slate-800">
                          {row.candidate_count}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-indigo-700">
                          {row.candidate_count > 0 ? `${row.avg_score.toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-5 py-3 text-right text-amber-700">
                          {row.human_review_count}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold text-emerald-700">
                          {row.shortlisted_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
