"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

/**
 * App mode (UI redesign v2, plan §4): the same app shows a Field shell (task-first, phone)
 * or an Analyst shell (dashboards + research modules). Stored on the device and shared by
 * both Next apps because they run on one origin.
 */
export type AppMode = "field" | "analyst";

export const MODE_KEY = "vm_mode";
const MODE_EVENT = "vm-mode-change";

/** Plan O7: inspector → field; supervisor/admin → analyst; anything else → field. */
export function defaultModeForRole(role?: string | null): AppMode {
  const r = (role ?? "").toLowerCase();
  return r === "supervisor" || r === "admin" ? "analyst" : "field";
}

export function readMode(): AppMode | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(MODE_KEY);
    return v === "field" || v === "analyst" ? v : null;
  } catch {
    return null;
  }
}

export function writeMode(mode: AppMode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // storage blocked: mode lasts for this page only
  }
  window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
}

/** Home page of each mode (field app routes are at the root, analytics under /analytics). */
export const MODE_HOME: Record<AppMode, string> = { field: "/dashboard", analyst: "/analytics/overview" };

function subscribe(onChange: () => void) {
  window.addEventListener(MODE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MODE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Current mode. `fallback` is used until the user picks one (e.g. from their role); when a
 * fallback is known and nothing is stored yet it is saved, so the other app sees it too.
 * Server render and hydration use the fallback; the stored value takes over right after.
 */
export function useAppMode(
  fallback: AppMode | null,
  { persistFallback = true }: { persistFallback?: boolean } = {},
): [AppMode, (m: AppMode) => void] {
  const stored = useSyncExternalStore(subscribe, readMode, () => null);
  useEffect(() => {
    if (persistFallback && fallback && !readMode()) writeMode(fallback);
  }, [fallback, persistFallback]);
  const setMode = useCallback((m: AppMode) => writeMode(m), []);
  return [stored ?? fallback ?? "field", setMode];
}
