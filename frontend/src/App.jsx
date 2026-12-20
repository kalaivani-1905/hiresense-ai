import { useCallback, useEffect, useState } from "react";
import { Loader2, Menu } from "lucide-react";
import Sidebar from "./components/Sidebar";
import StatusBar from "./components/StatusBar";
import AnalyticsReportsPage from "./pages/AnalyticsReportsPage";
import AuthPage from "./pages/AuthPage";
import CandidatesPage from "./pages/CandidatesPage";
import JobPostingStudioPage from "./pages/JobPostingStudioPage";
import JobsPage from "./pages/JobsPage";
import OverviewPage from "./pages/OverviewPage";
import ResumeUploadPage from "./pages/ResumeUploadPage";
import {
  api,
  clearStoredToken,
  getStoredToken,
  setUnauthorizedHandler,
} from "./services/api";

function authModeFromPath(pathname) {
  if (pathname === "/signup") return "signup";
  if (pathname === "/forgot-password") return "forgot";
  return "login";
}

function pathFromAuthMode(mode) {
  if (mode === "signup") return "/signup";
  if (mode === "forgot") return "/forgot-password";
  return "/login";
}

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [recruiter, setRecruiter] = useState(null);
  const [authMode, setAuthMode] = useState(() =>
    authModeFromPath(window.location.pathname)
  );
  const [loggingOut, setLoggingOut] = useState(false);

  const [activePage, setActivePage] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [jobs, setJobs] = useState([]);
  const [allCandidates, setAllCandidates] = useState([]);
  const [filteredCandidates, setFilteredCandidates] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [loading, setLoading] = useState(false);
  const [candidatesLoading, setCandidatesLoading] = useState(false);

  const navigateAuthMode = useCallback((nextMode) => {
    setAuthMode(nextMode);
    const targetPath = pathFromAuthMode(nextMode);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
  }, []);

  const clearSessionAndRedirect = useCallback(() => {
    clearStoredToken();
    setRecruiter(null);
    setJobs([]);
    setAllCandidates([]);
    setFilteredCandidates([]);
    setSelectedJobId("");
    setActivePage("overview");
    setAuthMode("login");
    if (window.location.pathname !== "/login") {
      window.history.pushState({}, "", "/login");
    }
  }, []);

  // Register global 401 handler so expired/invalid tokens redirect to /login.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSessionAndRedirect();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSessionAndRedirect]);

  // Sync browser back/forward buttons on auth pages.
  useEffect(() => {
    function handlePopState() {
      if (!recruiter) {
        setAuthMode(authModeFromPath(window.location.pathname));
      }
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [recruiter]);

  const loadCandidates = useCallback(async (jobId = "") => {
    setCandidatesLoading(true);
    try {
      const [allData, scopedData] = await Promise.all([
        api.listCandidates(),
        jobId ? api.listJobCandidates(jobId) : api.listCandidates(),
      ]);
      setAllCandidates(allData);
      setFilteredCandidates(scopedData);
    } catch {
      setAllCandidates([]);
      setFilteredCandidates([]);
    } finally {
      setCandidatesLoading(false);
    }
  }, []);

  const loadDashboardState = useCallback(
    async (jobIdOverride = null) => {
      setLoading(true);
      setHealthError("");
      try {
        const healthData = await api.getHealth();
        setHealth(healthData);
        if (healthData.mongodb_connected) {
          const jobsData = await api.listJobs();
          setJobs(jobsData);
          const effectiveJobId =
            jobIdOverride !== null ? jobIdOverride : selectedJobId;
          const validJobId = jobsData.some((j) => j.id === effectiveJobId)
            ? effectiveJobId
            : "";
          if (validJobId !== selectedJobId) {
            setSelectedJobId(validJobId);
          }
          await loadCandidates(validJobId);
        } else {
          setJobs([]);
          setAllCandidates([]);
          setFilteredCandidates([]);
        }
      } catch (err) {
        if (err.status === 401) return;
        setHealth(null);
        setJobs([]);
        setAllCandidates([]);
        setFilteredCandidates([]);
        setHealthError(err.message || "Unable to connect to backend API.");
      } finally {
        setLoading(false);
      }
    },
    [loadCandidates, selectedJobId]
  );

  // Verify stored JWT on initial load.
  useEffect(() => {
    let active = true;
    async function verifySession() {
      const token = getStoredToken();
      if (!token) {
        if (active) {
          setRecruiter(null);
          setAuthChecking(false);
          const current = window.location.pathname;
          if (!["/login", "/signup", "/forgot-password"].includes(current)) {
            window.history.replaceState({}, "", "/login");
            setAuthMode("login");
          }
        }
        return;
      }

      try {
        const me = await api.getMe();
        if (active) {
          setRecruiter(me);
          if (["/login", "/signup", "/forgot-password"].includes(window.location.pathname)) {
            window.history.replaceState({}, "", "/");
          }
          await loadDashboardState("");
        }
      } catch {
        if (active) {
          clearSessionAndRedirect();
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLoginSuccess = useCallback(
    async (loggedInRecruiter) => {
      setRecruiter(loggedInRecruiter);
      setActivePage("overview");
      window.history.replaceState({}, "", "/");
      await loadDashboardState("");
    },
    [loadDashboardState]
  );

  const handleLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await api.logout();
    } catch {
      // Proceed with local logout even if token expired or network failed.
    } finally {
      setLoggingOut(false);
      clearSessionAndRedirect();
    }
  }, [clearSessionAndRedirect]);

  const handleSelectJob = useCallback(
    async (jobId) => {
      setSelectedJobId(jobId);
      if (health?.mongodb_connected) {
        await loadCandidates(jobId);
      }
    },
    [health?.mongodb_connected, loadCandidates]
  );

  const handleUploadForJob = useCallback(
    async (jobId) => {
      setSelectedJobId(jobId);
      setActivePage("resumes");
      if (health?.mongodb_connected) {
        await loadCandidates(jobId);
      }
    },
    [health?.mongodb_connected, loadCandidates]
  );

  const handleViewCandidatesForJob = useCallback(
    async (jobId) => {
      setSelectedJobId(jobId);
      setActivePage("candidates");
      if (health?.mongodb_connected) {
        await loadCandidates(jobId);
      }
    },
    [health?.mongodb_connected, loadCandidates]
  );

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          Verifying recruiter session...
        </div>
      </div>
    );
  }

  // Protected route gate: unauthenticated users cannot access dashboard views.
  if (!recruiter) {
    return (
      <AuthPage
        mode={authMode}
        onChangeMode={navigateAuthMode}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const mongoConnected = Boolean(health?.mongodb_connected);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        activePage={activePage}
        onSelect={setActivePage}
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <span className="text-base font-bold text-slate-900">
            HireSense <span className="text-indigo-600">AI</span>
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <StatusBar
          health={health}
          healthError={healthError}
          loading={loading}
          onRefresh={() => loadDashboardState()}
          recruiter={recruiter}
          onLogout={handleLogout}
          loggingOut={loggingOut}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {activePage === "overview" && (
            <OverviewPage
              recruiter={recruiter}
              jobs={jobs}
              candidates={allCandidates}
              health={health}
              healthError={healthError}
              onNavigate={setActivePage}
              onUploadForJob={handleUploadForJob}
              onViewCandidatesForJob={handleViewCandidatesForJob}
            />
          )}
          {activePage === "jobs" && (
            <JobsPage
              jobs={jobs}
              mongoConnected={mongoConnected}
              onJobsChanged={() => loadDashboardState()}
              onUploadForJob={handleUploadForJob}
            />
          )}
          {activePage === "resumes" && (
            <ResumeUploadPage
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={handleSelectJob}
              mongoConnected={mongoConnected}
              onUploadComplete={(jobId) => loadDashboardState(jobId)}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "candidates" && (
            <CandidatesPage
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={handleSelectJob}
              candidates={filteredCandidates}
              loading={candidatesLoading}
              mongoConnected={mongoConnected}
              onRefresh={(jobId) => loadDashboardState(jobId)}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "postings" && (
            <JobPostingStudioPage
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={handleSelectJob}
              mongoConnected={mongoConnected}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "analytics" && (
            <AnalyticsReportsPage
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={handleSelectJob}
              mongoConnected={mongoConnected}
            />
          )}
        </main>
      </div>
    </div>
  );
}
