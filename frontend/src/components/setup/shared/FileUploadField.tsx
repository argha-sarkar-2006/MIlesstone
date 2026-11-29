import React, { useRef, useState } from "react";

const ACCEPT_IMAGE = "image/jpeg,image/png,image/webp,image/gif";
const ACCEPT_DOC = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_MB = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;

interface FileUploadFieldProps {
  id: string;
  label: string;
  accept?: "image" | "doc";
  currentUrl?: string;
  onChange: (dataUrl: string) => void;
  onClear?: () => void;
  required?: boolean;
  error?: string;
  hint?: string;
}

export function FileUploadField({
  id,
  label,
  accept = "image",
  currentUrl,
  onChange,
  onClear,
  required,
  error,
  hint,
}: FileUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const acceptStr = accept === "image" ? ACCEPT_IMAGE : ACCEPT_DOC;

  function handleFile(file: File) {
    setLocalError(null);
    if (file.size > MAX_BYTES) {
      setLocalError(`File exceeds ${MAX_MB} MB limit`);
      return;
    }
    const allowed = acceptStr.split(",");
    if (!allowed.includes(file.type)) {
      setLocalError("Unsupported file type");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setPreview(result);
      onChange(result);
    };
    reader.readAsDataURL(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }

  function handleClear() {
    setPreview(null);
    setLocalError(null);
    if (inputRef.current) inputRef.current.value = "";
    onClear?.();
  }

  const displayError = error ?? localError;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}

      {preview ? (
        <div className="relative inline-block">
          {preview.startsWith("data:image") || preview.startsWith("http") ? (
            <img
              src={preview}
              alt="Preview"
              className="h-24 w-24 rounded-lg object-cover border border-slate-200"
            />
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              <span>📄</span>
              <span>Document uploaded</span>
            </div>
          )}
          <button
            type="button"
            onClick={handleClear}
            className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-100 text-red-500 hover:bg-red-200 text-xs"
            aria-label="Remove file"
          >
            ×
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}
          role="button"
          tabIndex={0}
          aria-label={`Upload ${label}`}
          className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 transition
            ${isDragging ? "border-blue-400 bg-blue-50" : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"}
            ${displayError ? "border-red-400" : ""}`}
        >
          <span className="text-2xl">📁</span>
          <span className="text-sm text-slate-500">
            Drop file or <span className="text-blue-600 underline">browse</span>
          </span>
          <span className="text-xs text-slate-400">
            {accept === "image" ? "JPG, PNG, WEBP, GIF" : "JPG, PNG, PDF"} · Max {MAX_MB} MB
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={acceptStr}
        className="sr-only"
        onChange={handleChange}
        aria-describedby={displayError ? `${id}-error` : undefined}
      />

      {displayError && (
        <p id={`${id}-error`} role="alert" className="text-xs text-red-600">
          {displayError}
        </p>
      )}
    </div>
  );
}
