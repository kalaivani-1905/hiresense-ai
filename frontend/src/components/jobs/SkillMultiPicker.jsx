import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { ALL_PRESET_SKILLS, SKILL_OPTION_GROUPS } from "../../data/jobOptions";

export function normalizeUniqueSkills(list) {
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const item = String(raw || "").trim();
    if (item && !seen.has(item.toLowerCase())) {
      seen.add(item.toLowerCase());
      out.push(item);
    }
  }
  return out;
}

export default function SkillMultiPicker({
  label,
  badgeClass,
  selected,
  onChange,
  otherSelected = [],
  otherLabel = "other list",
  onMoveFromOther,
}) {
  const [inputValue, setInputValue] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [activeCategory, setActiveCategory] = useState(SKILL_OPTION_GROUPS[0].category);
  const [hint, setHint] = useState("");

  const selectedLower = useMemo(
    () => new Set(selected.map((s) => s.toLowerCase())),
    [selected]
  );
  const otherLower = useMemo(
    () => new Set(otherSelected.map((s) => s.toLowerCase())),
    [otherSelected]
  );

  const suggestions = useMemo(() => {
    const q = inputValue.trim().toLowerCase();
    if (!q) return [];
    return ALL_PRESET_SKILLS.filter(
      (s) => s.toLowerCase().includes(q) && !selectedLower.has(s.toLowerCase())
    ).slice(0, 8);
  }, [inputValue, selectedLower]);

  function addSkills(rawText) {
    const parsed = rawText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parsed.length === 0) {
      setHint("Type a skill name first, or click 'Browse options' below.");
      return;
    }

    const added = [];
    const moved = [];
    const already = [];

    for (const item of parsed) {
      const low = item.toLowerCase();
      if (selectedLower.has(low)) {
        already.push(item);
      } else if (otherLower.has(low) && onMoveFromOther) {
        onMoveFromOther(item);
        moved.push(item);
      } else {
        added.push(item);
      }
    }

    if (added.length > 0) {
      onChange(normalizeUniqueSkills([...selected, ...added]));
    }
    if (moved.length > 0) {
      setHint(`Moved ${moved.join(", ")} from ${otherLabel}.`);
    } else if (already.length > 0 && added.length === 0) {
      setHint(`${already.join(", ")} is already added.`);
    } else {
      setHint("");
    }
    setInputValue("");
  }

  function toggleSkill(skill) {
    const lower = skill.toLowerCase();
    setHint("");
    if (selectedLower.has(lower)) {
      onChange(selected.filter((s) => s.toLowerCase() !== lower));
    } else if (otherLower.has(lower) && onMoveFromOther) {
      onMoveFromOther(skill);
      setHint(`Moved "${skill}" from ${otherLabel}.`);
    } else {
      onChange(normalizeUniqueSkills([...selected, skill]));
    }
  }

  const currentGroup =
    SKILL_OPTION_GROUPS.find((g) => g.category === activeCategory) || SKILL_OPTION_GROUPS[0];

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">
          {label} ({selected.length})
        </span>
        <div className="flex items-center gap-2">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHint("");
                onChange([]);
              }}
              className="text-[11px] font-medium text-slate-500 hover:text-red-600"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
          >
            {expanded ? (
              <>
                Hide options <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Browse options <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((skill) => (
            <span
              key={skill}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}
            >
              {skill}
              <button
                type="button"
                onClick={() => {
                  setHint("");
                  onChange(selected.filter((s) => s !== skill));
                }}
                className="rounded-full p-0.5 hover:bg-black/10"
                aria-label={`Remove ${skill}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-1.5">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            if (hint) setHint("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addSkills(inputValue);
            }
          }}
          placeholder="Type any skill & press Enter (or comma-separated)"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => addSkills(inputValue)}
          className="shrink-0 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          Add
        </button>
      </div>

      {hint && <p className="text-[11px] font-medium text-indigo-700">{hint}</p>}

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {suggestions.map((skill) => (
            <button
              key={skill}
              type="button"
              onClick={() => toggleSkill(skill)}
              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              + {skill}
              {otherLower.has(skill.toLowerCase()) ? " (move)" : ""}
            </button>
          ))}
        </div>
      )}

      {expanded && (
        <div className="space-y-2 rounded-md border border-slate-200 bg-white p-2.5">
          <div className="flex flex-wrap gap-1">
            {SKILL_OPTION_GROUPS.map((group) => (
              <button
                key={group.category}
                type="button"
                onClick={() => setActiveCategory(group.category)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  activeCategory === group.category
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {group.category}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {currentGroup.skills.map((skill) => {
              const isSelected = selectedLower.has(skill.toLowerCase());
              const isInOther = otherLower.has(skill.toLowerCase());
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleSkill(skill)}
                  title={isInOther && !isSelected ? `Currently in ${otherLabel} — click to move here` : ""}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    isSelected
                      ? "bg-indigo-600 text-white"
                      : isInOther
                      ? "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                  }`}
                >
                  {isSelected ? `✓ ${skill}` : isInOther ? `⇄ ${skill}` : `+ ${skill}`}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
