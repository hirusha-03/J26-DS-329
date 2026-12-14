"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, LogOut, Sprout } from "lucide-react";
import { cn, FOCUS } from "../cn";
import { Segmented } from "../components/Segmented";
import { Sheet } from "../components/Overlay";
import { isCurrent, RESEARCH_MODULES, type NavGroup, type NavItem } from "./nav";
import { MODE_HOME, type AppMode } from "./mode";

/**
 * Renders a link. Apps pass one that uses Next <Link> for their own pages and a plain <a>
 * for the other app (the package does not import next/link).
 */
export type LinkRenderer = (props: {
  href: string;
  className: string;
  children: ReactNode;
  current?: boolean;
  onClick?: () => void;
}) => ReactNode;

export const plainLink: LinkRenderer = ({ href, className, children, current, onClick }) => (
  <a href={href} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>
    {children}
  </a>
);

// ─── Mode switch ──────────────────────────────────────────────────────────────

export function ModeSwitch({
  mode, onChange, onBrand, className,
}: { mode: AppMode; onChange: (m: AppMode) => void; onBrand?: boolean; className?: string }) {
  return (
    <Segmented
      label="App mode"
      value={mode}
      onChange={onChange}
      onBrand={onBrand}
      className={className}
      options={[{ value: "field", label: "Field" }, { value: "analyst", label: "Analyst" }]}
    />
  );
}

// ─── Desktop sidebar ─────────────────────────────────────────────────────────

export function SideNav({
  mode, path, groups, onModeChange, footer, renderLink = plainLink, className,
}: {
  mode: AppMode;
  path: string | null;
  groups: NavGroup[];
  onModeChange: (m: AppMode) => void;
  footer?: ReactNode;
  renderLink?: LinkRenderer;
  className?: string;
}) {
  const bg = mode === "analyst" ? "bg-brand-900" : "bg-brand-800";
  return (
    <aside
      aria-label="Main"
      className={cn("w-60 flex-col text-white font-ui", bg, className)}
      style={{ paddingTop: "var(--safe-top)" }}
    >
      <div className="flex flex-col gap-4 px-4 pb-4 pt-5">
        {renderLink({
          href: MODE_HOME[mode],
          className: cn("flex items-center gap-2.5 rounded-control no-underline", FOCUS),
          children: (
            <>
              <span aria-hidden className="flex size-9 items-center justify-center rounded-[0.6rem] bg-vanilla-cream text-vanilla-pod">
                <Sprout className="size-5" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-lead font-bold text-white">Vanilla Monitor</span>
                <span className="text-caption text-nav-text">{mode === "analyst" ? "Analyst mode" : "Field mode"}</span>
              </span>
            </>
          ),
        })}
        <ModeSwitch mode={mode} onChange={onModeChange} onBrand />
      </div>

      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <p className="px-3 pb-1 text-caption font-semibold uppercase tracking-wider text-nav-muted">{group.label}</p>
            {group.items.map((item) => (
              <SideNavItem key={item.href} item={item} current={isCurrent(item, path)} renderLink={renderLink} />
            ))}
          </div>
        ))}
      </nav>

      {footer && <div className="border-t border-white/10 px-3 py-3">{footer}</div>}
    </aside>
  );
}

function SideNavItem({ item, current, renderLink }: { item: NavItem; current: boolean; renderLink: LinkRenderer }) {
  const Icon = item.icon;
  return renderLink({
    href: item.href,
    current,
    className: cn(
      "flex min-h-11 items-center gap-3 rounded-control px-3 text-body no-underline transition-colors duration-(--dur-press)",
      FOCUS,
      current ? "bg-white font-semibold text-brand-900" : "font-medium text-nav-text hover:bg-white/8 hover:text-white",
    ),
    children: (
      <>
        <Icon aria-hidden className={cn("size-5 shrink-0", current ? "text-brand-600" : "")} />
        <span className="truncate">{item.label}</span>
      </>
    ),
  });
}

/** Signed-in user + sign out, for the sidebar footer. */
export function SideNavUser({ name, detail, onSignOut }: { name: string; detail?: ReactNode; onSignOut?: () => void }) {
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "S";
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/12 text-small font-bold text-white">
        {initials}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-small font-semibold text-white">{name}</span>
        {detail && <span className="truncate text-caption text-nav-text">{detail}</span>}
      </span>
      {onSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className={cn("flex size-11 shrink-0 items-center justify-center rounded-control text-nav-text hover:bg-white/10 hover:text-white", FOCUS)}
        >
          <LogOut aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}

// ─── Phone bottom tabs ───────────────────────────────────────────────────────

export function BottomTabs({
  items, path, renderLink = plainLink, className,
}: { items: NavItem[]; path: string | null; renderLink?: LinkRenderer; className?: string }) {
  const [modulesOpen, setModulesOpen] = useState(false);
  return (
    <>
      <nav
        aria-label="Main"
        className={cn("fixed inset-x-0 bottom-0 z-50 border-t border-line bg-card font-ui", className)}
        style={{ paddingBottom: "var(--safe-bottom)" }}
      >
        <div className="mx-auto grid h-16 max-w-lg items-stretch px-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map((item) => {
            const current = isCurrent(item, path);
            const body = <TabBody item={item} current={current} />;
            const cls = cn(
              "flex flex-col items-center justify-center gap-0.5 rounded-control text-caption no-underline",
              FOCUS,
              current ? "font-bold text-brand-900" : "font-medium text-ink-muted hover:text-ink",
            );
            if (item.href === "#modules") {
              return (
                <button
                  key={item.href}
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={modulesOpen}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setModulesOpen(true)}
                  className={cls}
                >
                  {body}
                </button>
              );
            }
            return <span key={item.href} className="contents">{renderLink({ href: item.href, className: cls, current, children: body })}</span>;
          })}
        </div>
      </nav>
      <ModulesSheet open={modulesOpen} onClose={() => setModulesOpen(false)} path={path} renderLink={renderLink} />
    </>
  );
}

function TabBody({ item, current }: { item: NavItem; current: boolean }) {
  const Icon = item.icon;
  return (
    <>
      <span aria-hidden className={cn("flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-(--dur-press)", current && "bg-brand-100")}>
        <Icon className="size-6" strokeWidth={current ? 2.4 : 2} />
      </span>
      <span>{item.label}</span>
    </>
  );
}

/** Research modules list (analyst mode on a phone). */
export function ModulesSheet({
  open, onClose, path, renderLink = plainLink,
}: { open: boolean; onClose: () => void; path: string | null; renderLink?: LinkRenderer }) {
  return (
    <Sheet open={open} onClose={onClose} title="Research modules">
      <div className="flex flex-col overflow-hidden rounded-card border border-line">
        {RESEARCH_MODULES.map((m) => {
          const Icon = m.icon;
          const current = isCurrent(m, path);
          return (
            <span key={m.href} className="contents">
              {renderLink({
                href: m.href,
                current,
                onClick: onClose,
                className: cn(
                  "flex min-h-14 items-center gap-3 border-b border-line px-4 text-body no-underline last:border-b-0",
                  FOCUS,
                  current ? "bg-brand-100 font-semibold text-brand-900" : "text-ink hover:bg-inset",
                ),
                children: (
                  <>
                    <Icon aria-hidden className="size-6 shrink-0 text-brand-600" />
                    <span className="flex-1">{m.label}</span>
                  </>
                ),
              })}
            </span>
          );
        })}
      </div>
    </Sheet>
  );
}

// ─── Page header ─────────────────────────────────────────────────────────────

/** One header for every page: back, title, subtitle, actions, sync/status. */
export function PageHeader({
  title, subtitle, eyebrow, back, actions, status, tone = "brand", renderLink = plainLink, className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  status?: ReactNode;
  tone?: "brand" | "plain";
  renderLink?: LinkRenderer;
  className?: string;
}) {
  const brand = tone === "brand";
  return (
    <header
      className={cn(
        "flex flex-col gap-3 px-4 pb-5 font-ui lg:rounded-sheet lg:px-6 lg:pt-5",
        brand ? "rounded-b-sheet bg-brand-800 text-white" : "bg-transparent text-ink",
        className,
      )}
      style={{ paddingTop: "calc(1rem + var(--safe-top))" }}
    >
      <div className="flex items-start gap-2">
        {back &&
          renderLink({
            href: back.href,
            className: cn(
              "-ml-2 flex size-11 shrink-0 items-center justify-center rounded-control no-underline",
              FOCUS,
              brand ? "text-white hover:bg-white/10" : "text-brand-800 hover:bg-inset",
            ),
            children: (
              <>
                <ChevronLeft aria-hidden className="size-6" />
                <span className="sr-only">{back.label}</span>
              </>
            ),
          })}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {eyebrow && <p className={cn("text-caption font-semibold uppercase tracking-wider", brand ? "text-nav-text" : "text-brand-600")}>{eyebrow}</p>}
          <h1 className={cn("text-h2 font-bold lg:text-h1", brand ? "text-white" : "text-brand-900")}>{title}</h1>
          {subtitle && <p className={cn("text-small", brand ? "text-nav-text" : "text-ink-muted")}>{subtitle}</p>}
        </div>
        {(status || actions) && (
          <div className="flex shrink-0 items-center gap-2">
            {status}
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
