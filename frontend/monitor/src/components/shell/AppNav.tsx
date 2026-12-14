'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BottomTabs, MODE_HOME, SIDEBAR, SideNav, SideNavUser, TABS, defaultModeForRole, readMode, useAppMode,
  type AppMode, type LinkRenderer,
} from '@vanilla/ui';
import { useAuth } from '../../context/AuthContext';
import { useFieldSync } from './useFieldSync';

// Field-app pages use Next <Link>; research modules (/analytics/*) are the other app → <a>.
export const fieldLink: LinkRenderer = ({ href, className, children, current, onClick }) =>
  href.startsWith('/analytics') ? (
    <a href={href} className={className} aria-current={current ? 'page' : undefined} onClick={onClick}>{children}</a>
  ) : (
    <Link href={href} className={className} aria-current={current ? 'page' : undefined} onClick={onClick}>{children}</Link>
  );

/** Mode for the signed-in user: their choice on this device, else the default for their role. */
export function useFieldAppMode() {
  const { supervisor } = useAuth();
  return useAppMode(supervisor ? defaultModeForRole(supervisor.role) : null);
}

/** Switch mode and go to that mode's home page. */
export function useSwitchMode() {
  const [, setMode] = useFieldAppMode();
  const router = useRouter();
  return (m: AppMode) => {
    setMode(m);
    const home = MODE_HOME[m];
    if (home.startsWith('/analytics')) window.location.assign(home);
    else router.push(home);
  };
}

const SYNC_TEXT = { synced: 'All synced', syncing: 'Syncing…', pending: (n: number) => `${n} waiting to sync`, offline: 'Offline' } as const;

/** Desktop sidebar (lg and up). Same fixed width/position as the previous one (w-60). */
export function FieldSideNav() {
  const path = usePathname();
  const [mode] = useFieldAppMode();
  const switchMode = useSwitchMode();
  const { supervisor, signOut } = useAuth();
  const sync = useFieldSync();
  const name = supervisor?.full_name || supervisor?.email || 'Supervisor';
  const detail = sync.state === 'pending' ? SYNC_TEXT.pending(sync.pending) : SYNC_TEXT[sync.state];

  return (
    <SideNav
      mode={mode}
      path={path}
      groups={SIDEBAR[mode]}
      onModeChange={switchMode}
      renderLink={fieldLink}
      className="fixed inset-y-0 left-0 z-50 hidden lg:flex"
      footer={<SideNavUser name={name} detail={detail} onSignOut={() => void signOut()} />}
    />
  );
}

/** Phone/tablet bottom tabs (below lg). */
export function FieldBottomTabs() {
  const path = usePathname();
  const [mode] = useFieldAppMode();
  return <BottomTabs items={TABS[mode]} path={path} renderLink={fieldLink} className="lg:hidden" />;
}

/**
 * Analyst users land on the analytics overview: only on the first /dashboard view of a
 * session (after sign-in or when the installed app opens). Later visits to /dashboard stay.
 */
export function ModeLanding() {
  const path = usePathname();
  const { supervisor } = useAuth();
  useEffect(() => {
    if (!supervisor || path !== '/dashboard') return;
    let landed = false;
    try {
      landed = sessionStorage.getItem('vm_landed') === '1';
      sessionStorage.setItem('vm_landed', '1');
    } catch {
      landed = true; // storage blocked: never redirect
    }
    // Read the stored choice directly (not a render-time value that may still be the default).
    const mode = readMode() ?? defaultModeForRole(supervisor.role);
    if (!landed && mode === 'analyst') window.location.replace(MODE_HOME.analyst);
  }, [supervisor, path]);
  return null;
}
