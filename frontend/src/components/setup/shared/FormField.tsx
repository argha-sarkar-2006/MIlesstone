import React from "react";
import type { FieldError } from "react-hook-form";

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: FieldError | { message?: string };
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  error,
  required,
  hint,
  children,
  className = "",
}: FormFieldProps) {
  const errorId = `${htmlFor}-error`;
  const hintId = `${htmlFor}-hint`;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="text-sm font-medium text-slate-700"
      >
        {label}
        {required && (
          <span className="ml-1 text-red-500" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {hint && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
      {/* Clone children and inject aria-describedby */}
      {children}
      {error?.message && (
        <p id={errorId} role="alert" className="text-xs text-red-600 mt-0.5">
          {error.message}
        </p>
      )}
    </div>
  );
}

/** Common input class — apply to all <input>, <textarea>, <select> */
export const inputCls = (hasError?: boolean) =>
  `w-full rounded-lg border px-3 py-2 text-sm text-slate-800 placeholder-slate-400
   focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
   disabled:bg-slate-50 disabled:text-slate-400 transition
   ${hasError ? "border-red-400 bg-red-50" : "border-slate-300 bg-white"}`;
