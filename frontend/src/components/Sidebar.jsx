import {
  Briefcase,
  BarChart3,
  FileUp,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, ready: true },
  { id: "jobs", label: "Job Descriptions", icon: Briefcase, ready: true },
  { id: "resumes", label: "Resume Upload", icon: FileUp, ready: true },
  { id: "candidates", label: "Candidates", icon: Users, ready: true },
  { id: "postings", label: "Job Posting Studio", icon: Megaphone, ready: true },
  { id: "analytics", label: "Analytics & Reports", icon: BarChart3, ready: true },
];

export default function Sidebar({
  activePage,
  onSelect,
  mobileOpen,
  onClose,
  onLogout,
  loggingOut = false,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              HireSense <span className="text-indigo-600">AI</span>
            </h1>
            <p className="text-xs text-slate-500">HR Recruitment Agent</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            const isReady = item.ready;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {!isReady && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                    P{item.phase}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4">
          <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold text-slate-800">Human-in-the-Loop</p>
              <p className="mt-0.5 leading-relaxed">
                No automated rejections. Candidate PII is masked by default.
              </p>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-100 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
