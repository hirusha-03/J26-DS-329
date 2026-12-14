import type { ReactNode } from "react";
import { cn } from "../cn";

/** "Step 2 of 4 · Leaves and stem" with a segmented bar. */
export function StepProgress({
  current, total, label, next, className,
}: { current: number; total: number; label?: ReactNode; next?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3 text-small">
        <span className="font-semibold text-ink">
          Step {current} of {total}{label ? <> · {label}</> : null}
        </span>
        {next && <span className="text-ink-muted">Next: {next}</span>}
      </div>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-label={`Step ${current} of ${total}`}
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1.5 rounded-full", i < current ? "bg-brand-600" : "bg-line")} />
        ))}
      </div>
    </div>
  );
}

/** Simple progress bar, e.g. "12 of 20 plants done". */
export function ProgressBar({
  value, max, label, onBrand, className,
}: { value: number; max: number; label: string; onBrand?: boolean; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("h-2.5 overflow-hidden rounded-full", onBrand ? "bg-white/18" : "bg-inset", className)}
    >
      <div className={cn("h-full rounded-full", onBrand ? "bg-vanilla-cream" : "bg-brand-600")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export type LegendShape = "dot" | "square" | "diamond" | "ring" | "dashed-ring";

/** Map/chart legend: shape + colour + text, so colour is never the only cue. */
export function Legend({
  items, className,
}: { items: Array<{ label: ReactNode; color: string; shape?: LegendShape }>; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1.5 text-small text-ink", className)}>
      {items.map((item, i) => (
        <li key={i} className="inline-flex items-center gap-2">
          <Swatch color={item.color} shape={item.shape ?? "dot"} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function Swatch({ color, shape }: { color: string; shape: LegendShape }) {
  const base = "inline-block size-3.5 shrink-0 box-border";
  if (shape === "ring") return <span aria-hidden className={cn(base, "rounded-full border-[3px]")} style={{ borderColor: color }} />;
  if (shape === "dashed-ring") return <span aria-hidden className={cn(base, "rounded-full border-2 border-dashed")} style={{ borderColor: color }} />;
  if (shape === "diamond") return <span aria-hidden className={cn(base, "size-3 rotate-45")} style={{ background: color }} />;
  return <span aria-hidden className={cn(base, shape === "square" ? "rounded-[3px]" : "rounded-full")} style={{ background: color }} />;
}
