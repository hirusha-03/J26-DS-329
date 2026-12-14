/** Join class names, skipping falsy values. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

/** Text + tint classes per status tone (all pairs ≥ 4.5:1, see scripts/contrast.mjs). */
export const TONE: Record<Tone, { fg: string; bg: string; solid: string; border: string }> = {
  ok: { fg: "text-ok", bg: "bg-ok-soft", solid: "bg-ok", border: "border-ok" },
  warn: { fg: "text-warn", bg: "bg-warn-soft", solid: "bg-warn", border: "border-warn" },
  danger: { fg: "text-danger", bg: "bg-danger-soft", solid: "bg-danger", border: "border-danger" },
  info: { fg: "text-info", bg: "bg-info-soft", solid: "bg-info", border: "border-info" },
  neutral: { fg: "text-ink", bg: "bg-inset", solid: "bg-ink-muted", border: "border-line-strong" },
};

/** Shared focus ring for every interactive element. */
export const FOCUS = "outline-none focus-visible:ring-3 focus-visible:ring-info focus-visible:ring-offset-2 focus-visible:ring-offset-canvas";
