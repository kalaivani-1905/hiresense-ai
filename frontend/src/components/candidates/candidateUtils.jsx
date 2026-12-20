export const STATUS_META = {
  shortlisted: {
    label: "Shortlisted",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  human_review: {
    label: "Human Review",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
  },
  pending_review: {
    label: "Pending Review",
    classes: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function scoreBadgeClasses(score) {
  if (score >= 75) return "bg-emerald-600 text-white";
  if (score >= 50) return "bg-indigo-600 text-white";
  return "bg-amber-500 text-white";
}

export function ScoreBar({ label, score, weight }) {
  const contribution = ((score * weight) / 100).toFixed(1);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">
          {label} <span className="text-slate-400">({weight}% weight)</span>
        </span>
        <span className="font-semibold text-slate-900">
          {score.toFixed(1)}/100 → <span className="text-indigo-700">{contribution} pts</span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all"
          style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
        />
      </div>
    </div>
  );
}

export function ProfileList({ icon: Icon, title, items }) {
  return (
    <div>
      <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </h5>
      {items?.length > 0 ? (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-700">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-400">Not detected in resume</p>
      )}
    </div>
  );
}
