'use client';

import { useCallback, useEffect, useState } from 'react';
import type { SyncState } from '@vanilla/ui';
import { getPendingCount } from '../../lib/offline-db';

/**
 * Sync state for the shell, read the same way OfflineBanner does (same events, same
 * mock_offline switch, same getPendingCount). Read-only: it never syncs anything itself.
 */
export function useFieldSync(): { state: SyncState; pending: number } {
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(0);

  const update = useCallback(async () => {
    if (typeof window === 'undefined') return;
    setOffline(localStorage.getItem('mock_offline') === 'true' || !navigator.onLine);
    setPending(await getPendingCount());
  }, []);

  useEffect(() => {
    void Promise.resolve().then(update);
    const events = ['online', 'offline', 'sync-complete', 'submissions-updated'];
    events.forEach((e) => window.addEventListener(e, update));
    return () => events.forEach((e) => window.removeEventListener(e, update));
  }, [update]);

  return { state: offline ? 'offline' : pending > 0 ? 'pending' : 'synced', pending };
}
