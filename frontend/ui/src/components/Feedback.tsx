import type { ReactNode } from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { cn } from "../cn";

/** Nothing to show yet. Say why and what to do next. */
export function EmptyState({
  title, body, icon, action, className,
}: { title: ReactNode; body?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-card px-6 py-8 text-center", className)}>
      <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-inset text-ink-muted [&>svg]:size-6">
        {icon ?? <Inbox />}
      </span>
      <p className="text-body font-semibold text-ink">{title}</p>
      {body && <p className="max-w-sm text-small text-ink-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Something failed. Plain words, and a way to retry when there is one. */
export function ErrorState({
  title = "Something went wrong", body, action, className,
}: { title?: ReactNode; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex items-start gap-3 rounded-card bg-danger-soft p-4", className)}>
      <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
      <div className="flex flex-1 flex-col gap-1">
        <p className="text-body font-semibold text-danger">{title}</p>
        {body && <p className="text-small text-ink">{body}</p>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

/** Placeholder block while content loads (keeps layout from jumping). */
export function Skeleton({ className, label }: { className?: string; label?: string }) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("vm-skeleton rounded-card bg-inset", className)}
    />
  );
}
