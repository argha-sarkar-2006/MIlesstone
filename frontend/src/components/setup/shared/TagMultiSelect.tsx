import React, { useState } from "react";
import { inputCls } from "./FormField";

interface TagMultiSelectProps {
  id: string;
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder?: string;
  error?: string;
  allowCustom?: boolean;
}

export function TagMultiSelect({
  id,
  options,
  selected,
  onChange,
  placeholder = "Type or select...",
  error,
  allowCustom = true,
}: TagMultiSelectProps) {
  const [input, setInput] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const filtered = options.filter(
    (o) =>
      o.toLowerCase().includes(input.toLowerCase()) && !selected.includes(o)
  );

  function add(value: string) {
    if (!selected.includes(value)) {
      onChange([...selected, value]);
    }
    setInput("");
    setIsOpen(false);
  }

  function remove(value: string) {
    onChange(selected.filter((s) => s !== value));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[0]) add(filtered[0]);
      else if (allowCustom && input.trim()) add(input.trim());
    }
    if (e.key === "Backspace" && !input && selected.length > 0) {
      remove(selected[selected.length - 1]);
    }
    if (e.key === "Escape") setIsOpen(false);
  }

  return (
    <div className="relative">
      <div
        className={`flex flex-wrap gap-1 rounded-lg border px-2 py-1.5 min-h-[42px] cursor-text
          focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-transparent transition
          ${error ? "border-red-400 bg-red-50" : "border-slate-300 bg-white"}`}
        onClick={() => { document.getElementById(id)?.focus(); }}
      >
        {selected.map((s) => (
          <span
            key={s}
            className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700"
          >
            {s}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); remove(s); }}
              className="text-blue-400 hover:text-blue-700 leading-none"
              aria-label={`Remove ${s}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={input}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 150)}
          onChange={(e) => { setInput(e.target.value); setIsOpen(true); }}
          onKeyDown={handleKeyDown}
          placeholder={selected.length === 0 ? placeholder : ""}
          className="flex-1 min-w-[120px] border-0 bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none py-0.5"
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          aria-expanded={isOpen}
        />
      </div>

      {isOpen && (filtered.length > 0 || (allowCustom && input.trim())) && (
        <ul
          id={`${id}-listbox`}
          role="listbox"
          className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          {filtered.map((opt) => (
            <li
              key={opt}
              role="option"
              aria-selected={false}
              onMouseDown={() => add(opt)}
              className="cursor-pointer px-3 py-2 text-sm hover:bg-blue-50 hover:text-blue-700"
            >
              {opt}
            </li>
          ))}
          {allowCustom && input.trim() && !options.includes(input.trim()) && (
            <li
              role="option"
              aria-selected={false}
              onMouseDown={() => add(input.trim())}
              className="cursor-pointer px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 border-t border-slate-100"
            >
              Add "<strong>{input.trim()}</strong>"
            </li>
          )}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600 mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
