'use client';

import { useEffect, useRef, useState } from 'react';

// Registers /sw.js (production only, as before) and offers a reload when a new
// version has been downloaded. The new worker only takes over when the user taps
// Reload, so an inspection in progress is never interrupted.
const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || 'dev';

export default function ServiceWorkerManager() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const reloadRequested = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') {
      return;
    }
    const sw = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | undefined;

    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && sw.controller) setWaiting(worker);
      });
    };

    sw.register(`/sw.js?v=${encodeURIComponent(APP_VERSION)}`, { scope: '/' })
      .then((reg) => {
        registration = reg;
        console.log('SW registered:', reg.scope);
        if (reg.waiting && sw.controller) setWaiting(reg.waiting);
        watch(reg.installing);
        reg.addEventListener('updatefound', () => watch(reg.installing));
      })
      .catch((err) => console.error('SW registration failed:', err));

    const onControllerChange = () => {
      if (reloadRequested.current) window.location.reload();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') registration?.update().catch(() => {});
    };
    sw.addEventListener('controllerchange', onControllerChange);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      sw.removeEventListener('controllerchange', onControllerChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!waiting) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-white shadow-lg lg:bottom-6"
      style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <span className="flex-1 text-[15px] font-medium">A new version of the app is ready.</span>
      <button
        type="button"
        onClick={() => setWaiting(null)}
        className="min-h-11 rounded-xl px-3 text-[15px] font-semibold text-white/80 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        Later
      </button>
      <button
        type="button"
        onClick={() => {
          reloadRequested.current = true;
          waiting.postMessage('SKIP_WAITING');
        }}
        className="min-h-11 rounded-xl bg-white px-4 text-[15px] font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Reload
      </button>
    </div>
  );
}
