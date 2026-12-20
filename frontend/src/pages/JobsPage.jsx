import { useState } from "react";
import { Briefcase, Pencil, Plus, X } from "lucide-react";
import SavedJobCard from "../components/jobs/SavedJobCard";
import SelectWithCustom from "../components/jobs/SelectWithCustom";
import SkillMultiPicker, { normalizeUniqueSkills } from "../components/jobs/SkillMultiPicker";
import {
  DEPARTMENT_OPTIONS,
  EMPLOYMENT_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  JOB_TITLE_OPTIONS,
  LOCATION_OPTIONS,
} from "../data/jobOptions";
import { api } from "../services/api";

const DEFAULT_WEIGHTS = {
  required_skills: 40,
  experience: 25,
  projects: 15,
  education: 10,
  preferred_skills: 10,
};

const WEIGHT_LABELS = [
  { key: "required_skills", label: "Required Skills (%)" },
  { key: "experience", label: "Experience (%)" },
  { key: "projects", label: "Projects (%)" },
  { key: "education", label: "Education (%)" },
  { key: "preferred_skills", label: "Preferred Skills (%)" },
];

const INITIAL_FORM = {
  title: "",
  department: "Engineering",
  location: "Remote / Hybrid",
  employment_type: "Full-time",
  experience_level: "Mid-level (2-5 yrs)",
  description: "",
  required_skills: [],
  preferred_skills: [],
  weights: { ...DEFAULT_WEIGHTS },
};

export default function JobsPage({ jobs, mongoConnected, onJobsChanged, onUploadForJob }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingJobId, setEditingJobId] = useState("");
  const [formResetCount, setFormResetCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const totalWeight =
    Number(form.weights.required_skills) +
    Number(form.weights.experience) +
    Number(form.weights.projects) +
    Number(form.weights.education) +
    Number(form.weights.preferred_skills);

  function updateWeight(key, value) {
    const parsed = value === "" ? 0 : Math.max(0, Math.min(100, Number(value)));
    setForm((prev) => ({ ...prev, weights: { ...prev.weights, [key]: parsed } }));
  }

  function autoBalanceWeights() {
    setForm((prev) => {
      const entries = Object.entries(prev.weights);
      const sum = entries.reduce((acc, [, v]) => acc + Number(v || 0), 0);
      if (sum <= 0) return { ...prev, weights: { ...DEFAULT_WEIGHTS } };
      const scaled = {};
      let running = 0;
      entries.forEach(([key, val], idx) => {
        if (idx === entries.length - 1) {
          scaled[key] = Math.max(0, 100 - running);
        } else {
          const share = Math.round((Number(val || 0) / sum) * 100);
          scaled[key] = share;
          running += share;
        }
      });
      return { ...prev, weights: scaled };
    });
  }

  function moveSkillToRequired(skill) {
    const low = skill.toLowerCase();
    setForm((prev) => ({
      ...prev,
      preferred_skills: prev.preferred_skills.filter((s) => s.toLowerCase() !== low),
      required_skills: normalizeUniqueSkills([...prev.required_skills, skill]),
    }));
  }

  function moveSkillToPreferred(skill) {
    const low = skill.toLowerCase();
    setForm((prev) => ({
      ...prev,
      required_skills: prev.required_skills.filter((s) => s.toLowerCase() !== low),
      preferred_skills: normalizeUniqueSkills([...prev.preferred_skills, skill]),
    }));
  }

  function resetForm() {
    setEditingJobId("");
    setFormResetCount((n) => n + 1);
    setForm({ ...INITIAL_FORM, weights: { ...DEFAULT_WEIGHTS } });
    setError("");
  }

  function startEdit(job) {
    setError("");
    setSuccess("");
    setEditingJobId(job.id);
    setFormResetCount((n) => n + 1);
    setForm({
      title: job.title,
      department: job.department,
      location: job.location,
      employment_type: job.employment_type,
      experience_level: job.experience_level,
      description: job.description,
      required_skills: normalizeUniqueSkills(job.required_skills || []),
      preferred_skills: normalizeUniqueSkills(job.preferred_skills || []),
      weights: {
        required_skills: job.scoring_weights?.required_skills ?? 40,
        experience: job.scoring_weights?.experience ?? 25,
        projects: job.scoring_weights?.projects ?? 15,
        education: job.scoring_weights?.education ?? 10,
        preferred_skills: job.scoring_weights?.preferred_skills ?? 10,
      },
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.title.trim() || form.title.trim().length < 2) {
      setError("Please select or enter a Job Title (at least 2 characters).");
      return;
    }
    if (Math.abs(totalWeight - 100) > 0.01) {
      setError(`Scoring weights must total 100% (currently ${totalWeight}%).`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        department: form.department.trim() || "Engineering",
        location: form.location.trim() || "Remote",
        employment_type: form.employment_type,
        experience_level: form.experience_level,
        description: form.description,
        required_skills: normalizeUniqueSkills(form.required_skills),
        preferred_skills: normalizeUniqueSkills(form.preferred_skills),
        scoring_weights: {
          required_skills: Number(form.weights.required_skills),
          experience: Number(form.weights.experience),
          projects: Number(form.weights.projects),
          education: Number(form.weights.education),
          preferred_skills: Number(form.weights.preferred_skills),
        },
      };

      if (editingJobId) {
        const updated = await api.updateJob(editingJobId, payload);
        setSuccess(
          `Updated "${updated.title}". Tip: click "Re-analyze Job" on Candidates to recalculate scores with updated weights/skills.`
        );
      } else {
        const created = await api.createJob(payload);
        setSuccess(`Saved "${created.title}" to MongoDB.`);
      }
      resetForm();
      await onJobsChanged();
    } catch (err) {
      setError(err.message || "Failed to save Job Description.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(job) {
    setError("");
    setSuccess("");
    setDeletingId(job.id);
    try {
      await api.deleteJob(job.id);
      if (editingJobId === job.id) resetForm();
      setSuccess(`Deleted "${job.title}".`);
      await onJobsChanged();
    } catch (err) {
      setError(err.message || "Failed to delete Job Description.");
    } finally {
      setDeletingId("");
    }
  }

  const resetKey = `${editingJobId}-${formResetCount}`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Job Descriptions</h2>
        <p className="mt-1 text-sm text-slate-600">
          Pick from preset job titles, departments, locations, and skills — or type custom values — with configurable 5-dimension scoring weights.
        </p>
      </div>

      {!mongoConnected && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          MongoDB is currently disconnected. Start MongoDB to save or load Job Descriptions.
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>}
      {success && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">{success}</div>}

      <div className="grid gap-6 xl:grid-cols-12">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              {editingJobId ? <Pencil className="h-4 w-4 text-indigo-600" /> : <Plus className="h-4 w-4 text-indigo-600" />}
              <h3 className="text-base font-semibold text-slate-900">
                {editingJobId ? "Edit Job Description" : "New Job Description"}
              </h3>
            </div>
            {editingJobId && (
              <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800">
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>

          <SelectWithCustom label="Job Title" required resetKey={resetKey} value={form.title} options={JOB_TITLE_OPTIONS} placeholder="Type custom job title" onChange={(val) => setForm((p) => ({ ...p, title: val }))} />

          <div className="grid gap-3 sm:grid-cols-2">
            <SelectWithCustom label="Department" resetKey={resetKey} value={form.department} options={DEPARTMENT_OPTIONS} placeholder="Type custom department" onChange={(val) => setForm((p) => ({ ...p, department: val }))} />
            <SelectWithCustom label="Location" resetKey={resetKey} value={form.location} options={LOCATION_OPTIONS} placeholder="Type custom location" onChange={(val) => setForm((p) => ({ ...p, location: val }))} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employment Type</label>
              <select value={form.employment_type} onChange={(e) => setForm((p) => ({ ...p, employment_type: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                {EMPLOYMENT_TYPE_OPTIONS.map((opt) => <option key={opt}>{opt}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Experience Level</label>
              <select value={form.experience_level} onChange={(e) => setForm((p) => ({ ...p, experience_level: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none">
                {EXPERIENCE_LEVEL_OPTIONS.map((opt) => <option key={opt}>{opt}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Job Description *</label>
            <textarea required minLength={20} rows={4} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Paste responsibilities, qualifications, and project context..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none" />
          </div>

          <SkillMultiPicker label="Required Skills" badgeClass="bg-indigo-100 text-indigo-800" selected={form.required_skills} otherSelected={form.preferred_skills} otherLabel="Preferred Skills" onMoveFromOther={moveSkillToRequired} onChange={(skills) => setForm((p) => ({ ...p, required_skills: skills }))} />
          <SkillMultiPicker label="Preferred Skills" badgeClass="bg-slate-200 text-slate-800" selected={form.preferred_skills} otherSelected={form.required_skills} otherLabel="Required Skills" onMoveFromOther={moveSkillToPreferred} onChange={(skills) => setForm((p) => ({ ...p, preferred_skills: skills }))} />

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-800">Transparent Scoring Weights</span>
                <p className="text-[11px] text-slate-500">How much each factor counts in the match score (must total 100%).</p>
              </div>
              <span className={`text-xs font-bold ${Math.abs(totalWeight - 100) <= 0.01 ? "text-emerald-700" : "text-red-600"}`}>
                Total: {totalWeight}%
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {WEIGHT_LABELS.map(({ key, label }) => (
                <label key={key} className="block">
                  <span className="mb-0.5 block text-[11px] text-slate-600">{label}</span>
                  <input type="number" min={0} max={100} value={form.weights[key]} onChange={(e) => updateWeight(key, e.target.value)} className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm focus:border-indigo-500 focus:outline-none" />
                </label>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              {Math.abs(totalWeight - 100) > 0.01 ? (
                <span className="text-[11px] font-medium text-red-600">
                  {totalWeight > 100 ? `${totalWeight - 100}% over 100% — reduce a value or click Auto-Balance.` : `${100 - totalWeight}% short of 100% — increase a value or click Auto-Balance.`}
                </span>
              ) : (
                <span className="text-[11px] text-emerald-700">Ready — weights total 100%.</span>
              )}
              <div className="flex items-center gap-1.5">
                {Math.abs(totalWeight - 100) > 0.01 && (
                  <button type="button" onClick={autoBalanceWeights} className="rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-indigo-700">
                    Auto-Balance to 100%
                  </button>
                )}
                <button type="button" onClick={() => setForm((p) => ({ ...p, weights: { ...DEFAULT_WEIGHTS } }))} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                  Reset (40/25/15/10/10)
                </button>
              </div>
            </div>
          </div>

          <button type="submit" disabled={submitting || !mongoConnected} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60">
            {submitting ? (editingJobId ? "Updating..." : "Saving...") : editingJobId ? "Update Job Description" : "Save Job Description"}
          </button>
        </form>

        <section className="space-y-3 xl:col-span-7">
          <h3 className="text-base font-semibold text-slate-900">Saved Job Descriptions ({jobs.length})</h3>
          {jobs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <Briefcase className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">No Job Descriptions yet</p>
              <p className="mt-1 text-xs text-slate-500">Create your first role on the left to start building your screening pipeline.</p>
            </div>
          ) : (
            jobs.map((job) => (
              <SavedJobCard key={job.id} job={job} isEditing={editingJobId === job.id} isDeleting={deletingId === job.id} onEdit={startEdit} onDelete={handleDelete} onUpload={onUploadForJob} />
            ))
          )}
        </section>
      </div>
    </div>
  );
}
