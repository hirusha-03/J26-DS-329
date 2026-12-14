"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn, FOCUS, TONE, type Tone } from "../cn";

export interface ToastOptions {
  message: ReactNode;
  tone?: Tone;
  /** e.g. { label: "Undo", onClick } or { label: "Retry", onClick } */
  action?: { label: string; onClick: () => void };
  /** ms; default 5000 (≥4 s so it can be read). 0 = stays until closed. */
  duration?: number;
}
interface ToastItem extends ToastOptions { id: number }

const ToastContext = createContext<((t: ToastOptions) => void) | null>(null);

/** Replaces window.alert(): short confirmations and errors that do not block the screen. */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return show;
}

export function ToastProvider({ children, bottomOffset = "calc(5rem + var(--safe-bottom))" }: { children: ReactNode; bottomOffset?: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback((t: ToastOptions) => {
    const id = nextId.current++;
    setItems((all) => [...all.slice(-2), { ...t, id }]);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 z-[70] mx-auto flex max-w-md flex-col gap-2"
        style={{ bottom: bottomOffset }}
      >
        {items.map((t) => (
          <ToastView key={t.id} item={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const { message, tone = "neutral", action, duration = 5000 } = item;
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const dark = tone === "neutral";
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "pointer-events-auto flex items-center gap-2 rounded-card py-2 pl-4 pr-2 shadow-raised",
        dark ? "bg-brand-900 text-white" : cn(TONE[tone].bg, TONE[tone].fg, "border", TONE[tone].border),
      )}
    >
      <span className="flex-1 text-body font-medium">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => { action.onClick(); onClose(); }}
          className={cn("min-h-11 rounded-control px-3 text-body font-semibold underline-offset-2 hover:underline", FOCUS)}
        >
          {action.label}
        </button>
      )}
      <button type="button" aria-label="Close" onClick={onClose} className={cn("flex size-11 items-center justify-center rounded-control", FOCUS)}>
        <X aria-hidden className="size-5" />
      </button>
    </div>
  );
}
