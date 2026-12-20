import { TrendingUp, UserCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "./overviewUtils";

export default function OverviewCharts({ analytics, onNavigate }) {
  return (
    <section className="grid gap-6 lg:grid-cols-12">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <TrendingUp className="h-4 w-4 text-indigo-600" />
              Candidate Match Score Distribution
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Grouping of all screened candidates by transparent weighted match score.
            </p>
          </div>
          {analytics.dimensionAvg && (
            <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600">
              <span className="rounded-md bg-slate-100 px-2 py-0.5">Req {analytics.dimensionAvg.required_skills}%</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5">Exp {analytics.dimensionAvg.experience}%</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5">Proj {analytics.dimensionAvg.projects}%</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5">Edu {analytics.dimensionAvg.education}%</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5">Pref {analytics.dimensionAvg.preferred_skills}%</span>
            </div>
          )}
        </div>

        <div className="mt-5 h-64">
          {analytics.analyzedCount === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No score analytics yet"
              description="Upload PDF or DOCX resumes against a Job Description to visualize candidate match distributions."
              actionLabel="Upload Resumes"
              onAction={() => onNavigate("resumes")}
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.buckets} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "#f8fafc" }}
                  contentStyle={{ borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                  formatter={(val) => [`${val} candidate(s)`, "Count"]}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {analytics.buckets.map((entry) => (
                    <Cell key={entry.range} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            Review Status Breakdown
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Human-in-the-loop decisions — no automated rejections.
          </p>
        </div>

        <div className="mt-5">
          {analytics.totalResumes === 0 ? (
            <div className="h-64">
              <EmptyState
                icon={UserCheck}
                title="No candidates reviewed"
                description="Once candidates are screened, their review status breakdown appears here."
                actionLabel="View Candidates"
                onAction={() => onNavigate("candidates")}
              />
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={analytics.statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={78} paddingAngle={3}>
                      {analytics.statusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                      formatter={(val, name) => [`${val} candidate(s)`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-2 grid w-full grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-emerald-50 p-2">
                  <p className="text-base font-bold text-emerald-700">{analytics.shortlistedCount}</p>
                  <p className="text-[11px] font-medium text-emerald-700">Shortlisted</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-2">
                  <p className="text-base font-bold text-amber-800">{analytics.humanReviewCount}</p>
                  <p className="text-[11px] font-medium text-amber-800">Human Review</p>
                </div>
                <div className="rounded-lg bg-slate-100 p-2">
                  <p className="text-base font-bold text-slate-700">{analytics.pendingReviewCount}</p>
                  <p className="text-[11px] font-medium text-slate-600">Pending</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
