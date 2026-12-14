"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import {
  BottomTabs, cn, FOCUS, MODE_HOME, SIDEBAR, SideNav, TABS, useAppMode, type AppMode, type LinkRenderer,
} from "@vanilla/ui";
import { BASE_PATH } from "@/lib/constants";

// This app lives under /analytics (basePath). Its own pages use Next <Link> (which adds the
// basePath itself); field-app pages are the other app → plain <a>.
export const dashLink: LinkRenderer = ({ href, className, children, current, onClick }) =>
  BASE_PATH && href.startsWith(`${BASE_PATH}/`) ? (
    <Link href={href.slice(BASE_PATH.length)} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className} aria-current={current ? "page" : undefined} onClick={onClick}>{children}</a>
  );

/** Full site path of the current page (usePathname() leaves out the basePath). */
function useSitePath() {
  const path = usePathname();
  return path ? `${BASE_PATH}${path}` : null;
}

/** The field app stores the mode (from the user's role); here we only read it. */
function useDashMode() {
  return useAppMode("analyst", { persistFallback: false });
}

export function DashSideNav() {
  const path = useSitePath();
  const [mode, setMode] = useDashMode();
  const switchMode = (m: AppMode) => {
    setMode(m);
    window.location.assign(MODE_HOME[m]);
  };
  return (
    <SideNav
      mode={mode}
      path={path}
      groups={SIDEBAR[mode]}
      onModeChange={switchMode}
      renderLink={dashLink}
      className="sticky top-0 hidden h-dvh shrink-0 lg:flex"
      footer={dashLink({
        href: "/profile",
        className: cn("flex min-h-11 items-center gap-3 rounded-control px-3 text-body font-medium text-nav-text no-underline hover:bg-white/8 hover:text-white", FOCUS),
        children: (
          <>
            <UserRound aria-hidden className="size-5" />
            Me &amp; settings
          </>
        ),
      })}
    />
  );
}

export function DashBottomTabs() {
  const path = useSitePath();
  const [mode] = useDashMode();
  return <BottomTabs items={TABS[mode]} path={path} renderLink={dashLink} className="lg:hidden" />;
}
