'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SupervisorProfile {
  email: string;
  full_name: string | null;
  role: string;
}

export type AuthStatus =
  | 'loading'       // initial check in progress
  | 'unauthenticated' // no Supabase session
  | 'checking'      // session found, querying allowlist
  | 'authorized'    // session + in allowlist
  | 'denied';       // session exists but not in allowlist

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  supervisor: SupervisorProfile | null;
  accessDeniedMessage: string | null;
  signOut: () => Promise<void>;
  /** Re-run the allowlist check (call after dev-bypass login) */
  recheck: () => Promise<void>;
}

// ─── Offline sign-in (M1.8) ──────────────────────────────────────────────────
// The allowlist lives in Supabase, which is unreachable without signal. After every
// successful check we remember the result on this device; with no connection we accept
// that remembered result for up to 7 days (same email only). A real "not allowed"
// answer or signing out clears it.
const ALLOWLIST_CACHE_KEY = 'vm_allowlist_ok';
const ALLOWLIST_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedAllowlist extends SupervisorProfile {
  checkedAt: number;
}

function readCachedAllowlist(email: string): SupervisorProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ALLOWLIST_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as CachedAllowlist;
    if (cached.email !== email) return null;
    if (Date.now() - cached.checkedAt > ALLOWLIST_CACHE_MAX_AGE_MS) return null;
    return { email: cached.email, full_name: cached.full_name, role: cached.role };
  } catch {
    return null;
  }
}

// The session supabase-js keeps in localStorage (key sb-<project>-auth-token), read
// without trying to refresh it.
function readStoredSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && /^sb-.+-auth-token$/.test(key)) {
        const value = JSON.parse(localStorage.getItem(key) || 'null');
        const session = (value?.currentSession ?? value) as Session | null;
        if (session?.user?.email) return session;
      }
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

function writeCachedAllowlist(profile: SupervisorProfile | null) {
  if (typeof window === 'undefined') return;
  try {
    if (profile) {
      const value: CachedAllowlist = { ...profile, checkedAt: Date.now() };
      localStorage.setItem(ALLOWLIST_CACHE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(ALLOWLIST_CACHE_KEY);
    }
  } catch {
    // storage unavailable: behave as before (online check only)
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [supervisor, setSupervisor] = useState<SupervisorProfile | null>(null);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  // ── Allowlist check ──────────────────────────────────────────────────────
  const checkAllowlist = useCallback(async (email: string): Promise<boolean> => {
    // No connection at all: use the remembered result instead of waiting for retries.
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const remembered = readCachedAllowlist(email);
    if (offline && remembered) {
      setSupervisor(remembered);
      return true;
    }

    const { data, error } = await supabase
      .from('supervisor_accounts')
      .select('email, full_name, role, is_active')
      .eq('email', email)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      console.error('AuthContext: allowlist query error', error.message);
      // Supabase unreachable (no signal): fall back to the remembered result.
      if (remembered) {
        setSupervisor(remembered);
        return true;
      }
      return false;
    }

    if (data) {
      const profile = { email: data.email, full_name: data.full_name, role: data.role };
      setSupervisor(profile);
      writeCachedAllowlist(profile);
      return true;
    }

    writeCachedAllowlist(null);
    return false;
  }, []);

  // ── Handle a resolved session (Supabase or dev bypass) ───────────────────
  const handleSession = useCallback(
    async (s: Session | null, devEmail?: string) => {
      const email = devEmail || s?.user?.email;

      if (!email) {
        setSession(null);
        setSupervisor(null);
        setStatus('unauthenticated');
        return;
      }

      setSession(s);
      setStatus('checking');
      setAccessDeniedMessage(null);

      const allowed = await checkAllowlist(email);

      if (allowed) {
        setStatus('authorized');
      } else {
        // Reject: sign out Supabase session + clear legacy tokens
        await supabase.auth.signOut().catch(() => {});
        if (typeof window !== 'undefined') {
          localStorage.removeItem('google_access_token');
          localStorage.removeItem('google_token_expiry');
          localStorage.removeItem('google_user_profile');
        }
        setSupervisor(null);
        setSession(null);
        setStatus('denied');
        setAccessDeniedMessage(
          'Access denied. Your account has not been registered. Contact your administrator.'
        );
      }
    },
    [checkAllowlist]
  );

  // ── Public sign-out ──────────────────────────────────────────────────────
  const signOut = useCallback(async () => {
    writeCachedAllowlist(null);
    await supabase.auth.signOut().catch(() => {});
    if (typeof window !== 'undefined') {
      localStorage.removeItem('google_access_token');
      localStorage.removeItem('google_token_expiry');
      localStorage.removeItem('google_user_profile');
    }
    setSupervisor(null);
    setSession(null);
    setStatus('unauthenticated');
    setAccessDeniedMessage(null);
  }, []);

  // ── recheck: used after the developer-bypass login ───────────────────────
  const recheck = useCallback(async () => {
    // 1. Try live Supabase session first
    const { data: { session: s } } = await supabase.auth.getSession();
    if (s?.user?.email) {
      await handleSession(s);
      return;
    }

    // 2. Fall back to legacy dev-bypass localStorage token
    if (typeof window !== 'undefined') {
      const profileStr = localStorage.getItem('google_user_profile');
      const token = localStorage.getItem('google_access_token');
      const expiry = localStorage.getItem('google_token_expiry');

      if (token && expiry && Date.now() < Number(expiry) && profileStr) {
        const profile = JSON.parse(profileStr);
        await handleSession(null, profile.email);
        return;
      }
    }

    setStatus('unauthenticated');
  }, [handleSession]);

  // ── Bootstrap: subscribe to Supabase auth state ───────────────────────────
  useEffect(() => {
    // M1.8: with no connection an expired access token cannot be refreshed, and
    // getSession() eventually reports no session. If this device holds a stored session
    // for a user whose allowlist check is remembered, open the app straight away and do
    // not treat "no session" as signed out while still offline.
    const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
    let offlineAuthorized = false;
    if (isOffline()) {
      const stored = readStoredSession();
      const email = stored?.user?.email;
      const remembered = email ? readCachedAllowlist(email) : null;
      if (stored && remembered) {
        offlineAuthorized = true;
        // Deferred one tick (not a synchronous setState inside the effect).
        void Promise.resolve().then(() => {
          setSession(stored);
          setSupervisor(remembered);
          setStatus('authorized');
        });
      }
    }

    // Initial session read
    supabase.auth.getSession().then(async ({ data: { session: s } }) => {
      if (s) {
        await handleSession(s);
      } else if (!(offlineAuthorized && isOffline())) {
        setStatus('unauthenticated');
      }
    });

    // Live subscription
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, s) => {
      if (s) {
        await handleSession(s);
      } else if (offlineAuthorized && isOffline()) {
        // Still offline: keep the remembered sign-in until the connection returns.
      } else {
        // Don't clobber 'denied' status on SIGNED_OUT triggered by our own rejection
        setStatus((prev) => (prev === 'denied' ? 'denied' : 'unauthenticated'));
        setSession(null);
        setSupervisor(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [handleSession]);

  return (
    <AuthContext.Provider value={{ status, session, supervisor, accessDeniedMessage, signOut, recheck }}>
      {children}
    </AuthContext.Provider>
  );
}
