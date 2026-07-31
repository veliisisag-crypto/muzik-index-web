"use client";

import { useState } from "react";

interface TagChipEditorProps {
  label: string;
  values: string[];
  suggestions: readonly string[];
  onChange: (values: string[]) => void;
  singleSelect?: boolean;
}

export default function TagChipEditor({
  label,
  values,
  suggestions,
  onChange,
  singleSelect = false,
}: TagChipEditorProps) {
  const [customInput, setCustomInput] = useState("");

  const toggle = (tag: string) => {
    if (singleSelect) {
      onChange(values.includes(tag) ? [] : [tag]);
      return;
    }
    if (values.includes(tag)) {
      onChange(values.filter((v) => v !== tag));
    } else {
      onChange([...values, tag]);
    }
  };

  const addCustom = () => {
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (singleSelect) {
      onChange([trimmed]);
    } else if (!values.includes(trimmed)) {
      onChange([...values, trimmed]);
    }
    setCustomInput("");
  };

  const allOptions = Array.from(new Set([...suggestions, ...values]));

  return (
    <div>
      <div className="text-xs font-medium text-neutral-500 mb-1.5">{label}</div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {allOptions.map((tag) => {
          const active = values.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggle(tag)}
              className={`px-3 py-1 rounded-full text-sm border transition-colors ${
                active
                  ? "bg-violet-600 border-violet-600 text-white"
                  : "bg-white border-neutral-300 text-neutral-700 hover:border-violet-400"
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
      <div className="flex gap-1.5">
        <input
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder="Yeni etiket ekle..."
          className="flex-1 min-w-0 px-3 py-1 text-sm rounded-full border border-neutral-300 focus:outline-none focus:border-violet-500"
        />
        <button
          type="button"
          onClick={addCustom}
          className="px-3 py-1 text-sm rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
        >
          Ekle
        </button>
      </div>
    </div>
  );
}
