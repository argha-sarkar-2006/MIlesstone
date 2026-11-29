import { useCallback, useEffect, useRef, useState } from "react";

type AutosaveStatus = "idle" | "saving" | "saved" | "error";

interface UseAutosaveDraftOptions<T> {
  key: string; // unique key for this form/step
  data: T;
  debounceMs?: number;
  onSave?: (data: T) => Promise<void>;
}

/**
 * Debounced autosave hook.
 * Saves to localStorage immediately as a fallback and optionally calls onSave
 * (a PATCH endpoint) after the debounce period.
 */
export function useAutosaveDraft<T extends object>({
  key,
  data,
  debounceMs = 1200,
  onSave,
}: UseAutosaveDraftOptions<T>) {
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDataRef = useRef(data);

  useEffect(() => {
    latestDataRef.current = data;
  }, [data]);

  const save = useCallback(async () => {
    // Always persist to localStorage for resume-after-logout
    try {
      localStorage.setItem(`draft:${key}`, JSON.stringify(latestDataRef.current));
    } catch {
      // storage quota — ignore
    }
    if (!onSave) {
      setStatus("saved");
      return;
    }
    setStatus("saving");
    try {
      await onSave(latestDataRef.current);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }, [key, onSave]);

  // Debounced trigger whenever data changes
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      save();
    }, debounceMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [data, debounceMs, save]);

  /** Load persisted draft from localStorage */
  const loadDraft = useCallback((): Partial<T> | null => {
    try {
      const raw = localStorage.getItem(`draft:${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as Partial<T>;
    } catch {
      return null;
    }
  }, [key]);

  /** Clear persisted draft (call after successful final submit) */
  const clearDraft = useCallback(() => {
    localStorage.removeItem(`draft:${key}`);
  }, [key]);

  return { status, loadDraft, clearDraft };
}
