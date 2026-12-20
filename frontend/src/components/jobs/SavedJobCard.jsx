import { FileUp, MapPin, Pencil, Trash2, Users } from "lucide-react";

export default function SavedJobCard({
  job,
  isEditing,
  isDeleting,
  onEdit,
  onDelete,
  onUpload,
}) {
  return (
    <article
      className={`rounded-xl border bg-white p-5 ${
        isEditing ? "border-indigo-400 ring-1 ring-indigo-100" : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-slate-900">{job.title}</h4>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{job.department}</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {job.location}
            </span>
            <span>{job.employment_type}</span>
            <span>{job.experience_level}</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(job)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600"
            title="Edit job description"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => onDelete(job)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            title="Delete job description"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">{job.description}</p>

      {(job.required_skills?.length > 0 || job.preferred_skills?.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {job.required_skills?.map((skill) => (
            <span key={skill} className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {skill}
            </span>
          ))}
          {job.preferred_skills?.map((skill) => (
            <span key={skill} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {skill}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>
          Weights: Req {job.scoring_weights.required_skills}% · Exp {job.scoring_weights.experience}% · Proj{" "}
          {job.scoring_weights.projects}% · Edu {job.scoring_weights.education}% · Pref{" "}
          {job.scoring_weights.preferred_skills}%
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700">
            <Users className="h-3.5 w-3.5" />
            {job.candidate_count} candidates
          </span>
          {onUpload && (
            <button
              type="button"
              onClick={() => onUpload(job.id)}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload Resumes
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
