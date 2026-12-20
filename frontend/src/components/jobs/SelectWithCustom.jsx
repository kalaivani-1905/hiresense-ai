import { useEffect, useState } from "react";

const CUSTOM_VALUE = "__custom__";

export default function SelectWithCustom({
  label,
  required = false,
  value,
  options,
  placeholder,
  onChange,
  resetKey = "",
}) {
  const isPreset = options.includes(value);
  const [useCustom, setUseCustom] = useState(Boolean(value) && !isPreset);

  useEffect(() => {
    setUseCustom(Boolean(value) && !options.includes(value));
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const showCustomInput = useCustom || (Boolean(value) && !isPreset);
  const selectValue = showCustomInput ? CUSTOM_VALUE : isPreset ? value : "";

  function handleSelectChange(event) {
    const next = event.target.value;
    if (next === CUSTOM_VALUE) {
      setUseCustom(true);
      if (isPreset) onChange("");
    } else {
      setUseCustom(false);
      onChange(next);
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-700">
        {label} {required ? "*" : ""}
      </label>
      <select
        value={selectValue}
        onChange={handleSelectChange}
        required={required && selectValue !== CUSTOM_VALUE}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
      >
        <option value="" disabled>
          Select {label.toLowerCase()}...
        </option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
        <option value={CUSTOM_VALUE}>+ Other (type custom)</option>
      </select>
      {showCustomInput && (
        <input
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-indigo-300 bg-indigo-50/30 px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
        />
      )}
    </div>
  );
}
