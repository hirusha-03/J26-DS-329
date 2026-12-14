import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, CloudOff, CloudUpload, Info, RefreshCw } from "lucide-react";
import { cn, TONE, type Tone } from "../cn";

const DEFAULT_ICON: Record<Tone, ReactNode> = {
  ok: <CheckCircle2 />,
  warn: <AlertTriangle />,
  danger: <AlertCircle />,
  info: <Info />,
  neutral: null,
};

/** Status chip: icon + text + tint. Colour is never the only signal. */
export function StatusPill({
  tone = "neutral", icon, children, className, size = "md",
}: { tone?: Tone; icon?: ReactNode | false; children: ReactNode; className?: string; size?: "sm" | "md" }) {
  const glyph = icon === false ? null : icon ?? DEFAULT_ICON[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap",
        size === "md" ? "px-3 py-1 text-small" : "px-2.5 py-0.5 text-caption",
        TONE[tone].bg, TONE[tone].fg, className,
      )}
    >
      {glyph && <span aria-hidden className="flex [&>svg]:size-4">{glyph}</span>}
      {children}
    </span>
  );
}

/** Small count/label badge (e.g. "3" on a tab). Give it context text for screen readers. */
export function Badge({ children, tone = "neutral", label }: { children: ReactNode; tone?: Tone; label?: string }) {
  return (
    <span className={cn("inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-caption font-bold", TONE[tone].solid, "text-white")}>
      <span aria-hidden={label ? true : undefined}>{children}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export type SyncState = "synced" | "pending" | "syncing" | "offline";

/**
 * Sync state for the page header. `pending` = items saved on this phone, not yet uploaded.
 * Purely presentational: the app passes its own state (e.g. from getPendingCount()).
 */
export function SyncStatus({
  state, pending = 0, onBrand, className, lastSync,
}: { state: SyncState; pending?: number; onBrand?: boolean; className?: string; lastSync?: string }) {
  const text =
    state === "offline" ? (pending ? `Offline · ${pending} saved on phone` : "Offline")
    : state === "syncing" ? "Syncing…"
    : state === "pending" ? `${pending} waiting to sync`
    : lastSync ? `Synced ${lastSync}` : "Synced";
  const icon =
    state === "offline" ? <CloudOff /> : state === "syncing" ? <RefreshCw className="motion-safe:animate-spin" />
    : state === "pending" ? <CloudUpload /> : <CheckCircle2 />;
  const tone: Tone = state === "synced" ? "ok" : "info";
  return (
    <span
      role="status"
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-small font-semibold whitespace-nowrap",
        onBrand ? "bg-white/12 text-white" : cn(TONE[tone].bg, TONE[tone].fg),
        className,
      )}
    >
      <span aria-hidden className="flex [&>svg]:size-4">{icon}</span>
      {text}
    </span>
  );
}

/** Full-width notice under the header when the phone has no connection. */
export function OfflineNotice({ pending = 0, className }: { pending?: number; className?: string }) {
  return (
    <div role="status" className={cn("flex items-start gap-3 rounded-card bg-info-soft px-4 py-3 text-small text-info", className)}>
      <CloudOff aria-hidden className="mt-0.5 size-5 shrink-0" />
      <p>
        <span className="font-semibold">You&apos;re offline.</span>{" "}
        {pending ? `${pending} item${pending === 1 ? "" : "s"} saved on this phone will sync when you're back online.` : "What you save is kept on this phone and syncs later."}
      </p>
    </div>
  );
}
