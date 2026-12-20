import { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Trash2,
} from "lucide-react";
import { api } from "../services/api";

const ALLOWED_EXT = [".pdf", ".docx"];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ResumeUploadPage({
  jobs,
  selectedJobId,
  onSelectJob,
  mongoConnected,
  onUploadComplete,
  onNavigate,
}) {
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [batchResult, setBatchResult] = useState(null);

  const activeJobId = selectedJobId || jobs[0]?.id || "";
  const activeJob = jobs.find((j) => j.id === activeJobId) || null;

  function addFiles(incoming) {
    setError("");
    const next = [...files];
    const rejectedNames = [];

    for (const file of Array.from(incoming || [])) {
      const lower = file.name.toLowerCase();
      if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
        rejectedNames.push(file.name);
        continue;
      }
      const exists = next.some(
        (f) => f.name === file.name && f.size === file.size
      );
      if (!exists) {
        next.push(file);
      }
    }

    if (rejectedNames.length > 0) {
      setError(
        `Ignored unsupported file(s): ${rejectedNames.join(", ")}. Only PDF and DOCX files are allowed.`
      );
    }
    setFiles(next);
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    addFiles(event.dataTransfer.files);
  }

  async function handleAnalyze() {
    setError("");
    setBatchResult(null);

    if (!activeJobId) {
      setError("Please select or create a Job Description first.");
      return;
    }
    if (files.length === 0) {
      setError("Please attach at least one PDF or DOCX resume.");
      return;
    }

    setUploading(true);
    try {
      const result = await api.uploadResumes(activeJobId, files);
      setBatchResult(result);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      onSelectJob(activeJobId);
      await onUploadComplete(activeJobId);
    } catch (err) {
      setError(err.message || "Failed to upload and analyze resumes.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Resume Upload & Screening</h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload multiple PDF or DOCX resumes to extract candidate details, calculate transparent match scores, and collect evidence-based explanations.
          </p>
        </div>
        {jobs.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate("candidates")}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View Ranked Candidates
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>

      {!mongoConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          MongoDB is disconnected. Start MongoDB before uploading resumes.
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileUp className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            Create a Job Description first
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Resumes are analyzed and scored against a specific Job Description.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("jobs")}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Go to Job Descriptions
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                1. Target Job Description
              </label>
              <select
                value={activeJobId}
                onChange={(e) => {
                  onSelectJob(e.target.value);
                  setBatchResult(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} — {job.experience_level} ({job.candidate_count} candidates)
                  </option>
                ))}
              </select>
            </div>

            {activeJob && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  {activeJob.title} · {activeJob.location}
                </p>
                {activeJob.required_skills?.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeJob.required_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1">
                    No explicit required skills listed — HireSense AI will extract target skills directly from the JD text.
                  </p>
                )}
                <p className="mt-2 text-slate-500">
                  Scoring weights: Required Skills {activeJob.scoring_weights.required_skills}% · Experience{" "}
                  {activeJob.scoring_weights.experience}% · Projects{" "}
                  {activeJob.scoring_weights.projects}% · Education{" "}
                  {activeJob.scoring_weights.education}% · Preferred{" "}
                  {activeJob.scoring_weights.preferred_skills}%
                </p>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                2. Upload PDF / DOCX Resumes
              </label>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                  dragActive
                    ? "border-indigo-500 bg-indigo-50"
                    : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40"
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx"
                  onChange={(e) => addFiles(e.target.files)}
                  className="hidden"
                />
                <FileUp className="mx-auto h-9 w-9 text-indigo-500" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  Drag & drop resumes here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supports multiple PDF and DOCX files (up to 10 MB each). Raw files are not retained on disk after extraction.
                </p>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {files.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>Selected Files ({files.length})</span>
                  <button
                    type="button"
                    onClick={() => setFiles([])}
                    className="text-slate-500 hover:text-red-600"
                  >
                    Clear all
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {files.map((file, idx) => (
                    <li
                      key={`${file.name}-${file.size}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                        <span className="truncate font-medium text-slate-800">
                          {file.name}
                        </span>
                        <span className="shrink-0 text-xs text-slate-500">
                          ({formatBytes(file.size)})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        disabled={uploading}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        title="Remove file"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={uploading || !mongoConnected || files.length === 0}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Extracting & Analyzing {files.length} Resume{files.length === 1 ? "" : "s"}...
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4" />
                  Upload & Screen {files.length > 0 ? `(${files.length})` : "Resumes"}
                </>
              )}
            </button>
          </section>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
            <h3 className="text-base font-semibold text-slate-900">
              Screening Batch Results
            </h3>

            {!batchResult ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Upload resumes and click <strong>Upload & Screen</strong> to see real-time extraction and matching results here.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xl font-bold text-slate-900">
                      {batchResult.total_files}
                    </p>
                    <p className="text-[11px] text-slate-500">Uploaded</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xl font-bold text-emerald-700">
                      {batchResult.processed_count}
                    </p>
                    <p className="text-[11px] text-emerald-700">Screened</p>
                  </div>
                  <div className="rounded-lg bg-red-50 p-3">
                    <p className="text-xl font-bold text-red-700">
                      {batchResult.failed_count}
                    </p>
                    <p className="text-[11px] text-red-700">Failed</p>
                  </div>
                </div>

                <ul className="space-y-2.5">
                  {batchResult.results.map((item, idx) => (
                    <li
                      key={`${item.filename}-${idx}`}
                      className={`rounded-lg border p-3 text-sm ${
                        item.status === "processed"
                          ? "border-emerald-200 bg-emerald-50/40"
                          : "border-red-200 bg-red-50/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                            {item.status === "processed" ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                            )}
                            <span className="truncate">{item.filename}</span>
                          </p>
                          {item.status === "processed" && item.candidate && (
                            <div className="mt-1 space-y-0.5 text-xs text-slate-600">
                              <p>
                                Candidate: <strong>{item.candidate.full_name}</strong>
                              </p>
                              <p>
                                Skills matched: {item.candidate.matched_skills.length} · Missing:{" "}
                                {item.candidate.missing_skills.length} · Mode:{" "}
                                {item.candidate.analysis_mode === "llm"
                                  ? "AI (LLM)"
                                  : "Rule-based"}
                              </p>
                            </div>
                          )}
                          {item.error && (
                            <p className="mt-1 text-xs text-red-700">{item.error}</p>
                          )}
                        </div>
                        {item.candidate && (
                          <span className="shrink-0 rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white">
                            {item.candidate.score_breakdown.total_score.toFixed(1)}%
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                {batchResult.processed_count > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate("candidates")}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                  >
                    Inspect Ranked Candidates
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
