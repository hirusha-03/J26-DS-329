import type { AnchorHTMLAttributes, ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn, FOCUS } from "../cn";

export function Card({ className, padded = true, ...rest }: HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return <div className={cn("rounded-card border border-line bg-card", padded && "p-4", className)} {...rest} />;
}

/** Section with a heading (h2 by default) and optional action on the right. */
export function Section({
  title, action, children, className, as: Heading = "h2", id,
}: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; as?: "h2" | "h3"; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-3", className)}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Heading id={id} className={cn("font-semibold text-ink", Heading === "h2" ? "text-h3" : "text-lead")}>{title}</Heading>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Headline number with label and an optional note. Value uses the number font. */
export function StatCard({
  label, value, note, valueClassName, className,
}: { label: ReactNode; value: ReactNode; note?: ReactNode; valueClassName?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1 rounded-card border border-line bg-card p-4", className)}>
      <span className="text-small text-ink-muted">{label}</span>
      <span className={cn("font-num text-h1 text-brand-900", valueClassName)}>{value}</span>
      {note && <span className="text-small text-ink-muted">{note}</span>}
    </div>
  );
}

type RowContent = { title: ReactNode; subtitle?: ReactNode; leading?: ReactNode; trailing?: ReactNode; chevron?: boolean };

function RowInner({ title, subtitle, leading, trailing, chevron }: RowContent) {
  return (
    <>
      {leading && <span aria-hidden className="flex shrink-0 items-center [&>svg]:size-6">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body text-ink">{title}</span>
        {subtitle && <span className="truncate text-small text-ink-muted">{subtitle}</span>}
      </span>
      {trailing && <span className="flex shrink-0 items-center gap-2">{trailing}</span>}
      {chevron && <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-muted" />}
    </>
  );
}

const ROW = "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left no-underline border-b border-line last:border-b-0";

/** List row as a link (whole row tappable). For Next <Link>, use listRowClass instead. */
export function ListRowLink({ title, subtitle, leading, trailing, chevron = true, className, ...rest }: RowContent & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "title">) {
  return (
    <a className={cn(ROW, "hover:bg-inset active:bg-inset", FOCUS, className)} {...rest}>
      <RowInner {...{ title, subtitle, leading, trailing, chevron }} />
    </a>
  );
}

export function ListRowButton({ title, subtitle, leading, trailing, chevron = true, className, type = "button", ...rest }: RowContent & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title">) {
  return (
    <button type={type} className={cn(ROW, "hover:bg-inset active:bg-inset", FOCUS, className)} {...rest}>
      <RowInner {...{ title, subtitle, leading, trailing, chevron }} />
    </button>
  );
}

export function ListRow({ title, subtitle, leading, trailing, className }: RowContent & { className?: string }) {
  return (
    <div className={cn(ROW, className)}>
      <RowInner {...{ title, subtitle, leading, trailing }} />
    </div>
  );
}

/** Use with Next <Link> (the package does not import next/link): <Link className={listRowClass()}>…</Link> plus <ListRowContent/>. */
export const listRowClass = (extra?: string) => cn(ROW, "hover:bg-inset active:bg-inset", FOCUS, extra);
export function ListRowContent(props: RowContent) {
  return <RowInner chevron {...props} />;
}

/** Bordered container for rows. Put a heading (e.g. <Section title>) above it for context. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-card border border-line bg-card", className)}>{children}</div>;
}
