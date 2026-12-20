const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api";
const TOKEN_KEY = "hiresense_auth_token";

let unauthorizedHandler = null;

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearStoredToken() {
  setStoredToken("");
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

async function request(path, options = {}) {
  const { skipAuth = false, ...fetchOptions } = options;
  const isFormData = fetchOptions.body instanceof FormData;
  const token = !skipAuth ? getStoredToken() : "";

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchOptions,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuth && typeof unauthorizedHandler === "function") {
      unauthorizedHandler();
    }
    const detail = data && typeof data === "object" ? data.detail || data.message : "";
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || String(item)).join(" ")
      : detail || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export const api = {
  getHealth: () => request("/health", { skipAuth: true }),
  validateLlm: () => request("/health/llm/validate", { method: "POST" }),

  // Authentication
  signup: (payload) =>
    request("/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    }),
  login: (payload) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
      skipAuth: true,
    }),
  forgotPassword: (email) =>
    request("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),
  getMe: () => request("/auth/me"),
  logout: () => request("/auth/logout", { method: "POST" }),

  // Jobs (protected)
  listJobs: () => request("/jobs"),
  getJob: (jobId) => request(`/jobs/${jobId}`),
  createJob: (payload) =>
    request("/jobs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateJob: (jobId, payload) =>
    request(`/jobs/${jobId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteJob: (jobId) =>
    request(`/jobs/${jobId}`, {
      method: "DELETE",
    }),

  // Resumes & Candidates (protected)
  uploadResumes: (jobId, files) => {
    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file);
    }
    return request(`/jobs/${jobId}/resumes`, {
      method: "POST",
      body: formData,
    });
  },
  listCandidates: ({ jobId = "", status = "" } = {}) => {
    const params = new URLSearchParams();
    if (jobId) params.set("job_id", jobId);
    if (status) params.set("status", status);
    const qs = params.toString();
    return request(`/candidates${qs ? `?${qs}` : ""}`);
  },
  listJobCandidates: (jobId, status = "") => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request(`/jobs/${jobId}/candidates${qs}`);
  },
  getCandidate: (candidateId, revealPii = false) =>
    request(`/candidates/${candidateId}${revealPii ? "?reveal_pii=true" : ""}`),
  updateCandidateReview: (candidateId, payload) =>
    request(`/candidates/${candidateId}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  reanalyzeJob: (jobId) =>
    request(`/jobs/${jobId}/reanalyze`, {
      method: "POST",
    }),
  deleteCandidate: (candidateId) =>
    request(`/candidates/${candidateId}`, {
      method: "DELETE",
    }),

  // Job Posting Studio (protected)
  generateJobPosting: (jobId, payload) =>
    request(`/jobs/${jobId}/generate-posting`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listPostings: (jobId = "") => {
    const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : "";
    return request(`/postings${qs}`);
  },
  deletePosting: (postingId) =>
    request(`/postings/${postingId}`, {
      method: "DELETE",
    }),

  // Analytics & Reports (protected)
  getAnalyticsSummary: (jobId = "") => {
    const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : "";
    return request(`/analytics/summary${qs}`);
  },
  downloadReport: async (format, { jobId = "", status = "" } = {}) => {
    const params = new URLSearchParams();
    if (jobId) params.set("job_id", jobId);
    if (status) params.set("status", status);
    const qs = params.toString();
    const token = getStoredToken();
    const response = await fetch(
      `${API_BASE}/reports/candidates/${format}${qs ? `?${qs}` : ""}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (response.status === 401 && typeof unauthorizedHandler === "function") {
      unauthorizedHandler();
      throw new Error("Session expired. Please sign in again.");
    }
    if (!response.ok) {
      throw new Error(`Failed to download ${format.toUpperCase()} report.`);
    }
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename =
      match?.[1] || `hiresense_candidates_report.${format}`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return filename;
  },
};
