"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn, FOCUS } from "../cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

/**
 * Two to four mutually exclusive choices (e.g. Photo | Heat map, Today's round | All plants).
 * Radio-group semantics: arrow keys move between options.
 */
export function Segmented<T extends string>({
  options, value, onChange, label, className, onBrand,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  onBrand?: boolean;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = Math.max(0, options.findIndex((o) => o.value === value));

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("grid gap-1 rounded-control p-1", onBrand ? "bg-white/12" : "bg-inset", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex min-h-11 items-center justify-center gap-1.5 rounded-[0.55rem] px-3 text-small font-semibold transition-colors duration-(--dur-press)",
              FOCUS,
              selected
                ? onBrand ? "bg-white text-brand-900" : "bg-card text-brand-900 shadow-raised"
                : onBrand ? "text-nav-text hover:text-white" : "text-ink-muted hover:text-ink",
            )}
          >
            {o.icon && <span aria-hidden className="flex [&>svg]:size-4">{o.icon}</span>}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
