// Vanilla Monitor service worker (v2).
// Registered as /sw.js?v=<build> from the field app; scope "/" also covers /analytics/*.
//
// Strategy
//   pages (navigations, RSC)   network first (4 s), then saved copy, then /offline.html
//   /_next/static/* (hashed)    cache first, kept across versions
//   /geo/*, icons, manifest     stale-while-revalidate
//   anything cross-origin       not touched (Supabase, APIs, map tiles)
//   non-GET                     not touched (offline saving lives in the app's IndexedDB)
//
// A new version waits until the app asks it to take over (SKIP_WAITING) so a reload
// never interrupts an inspection. Devices still on the old v1 worker are moved over at once.

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIX = 'vanilla-monitor-';
const PAGES = `${PREFIX}pages-${VERSION}`;
const DATA = `${PREFIX}data-${VERSION}`;
const STATIC = `${PREFIX}static`;
const LEGACY = `${PREFIX}cache-v1`;
const OFFLINE_URL = '/offline.html';
// Entry pages too, so the app opens offline even if the user never navigated after installing.
const PRECACHE = [OFFLINE_URL, '/', '/dashboard', '/manifest.json', '/icon.svg', '/icons/icon-192.png'];
const NETWORK_TIMEOUT_MS = 4000;

const isDevHost =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname.startsWith('192.168.');

if (isDevHost) {
  // Same as before: never run in development, remove any worker left from a production test.
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      self.registration.unregister()
        .then(() => self.clients.matchAll())
        .then((clients) => clients.forEach((client) => client.url && client.navigate(client.url)))
    );
  });
} else {
  self.addEventListener('install', (event) => {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(PAGES);
        await cache.addAll(PRECACHE);
        // Old v1 pages cannot show the update prompt, so replace that worker straight away.
        if (await caches.has(LEGACY)) await self.skipWaiting();
      })()
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keep = new Set([PAGES, DATA, STATIC]);
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((key) => key.startsWith(PREFIX) && !keep.has(key)).map((key) => caches.delete(key))
        );
        await self.clients.claim();
      })()
    );
  });

  self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') self.skipWaiting();
  });

  self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (url.pathname.includes('/_next/static/')) {
      event.respondWith(cacheFirst(request, STATIC));
      return;
    }
    if (url.pathname.includes('/_next/image') || url.pathname.includes('/_next/webpack-hmr')) return;

    const isPage = request.mode === 'navigate' || request.headers.get('RSC') === '1' || url.searchParams.has('_rsc');
    if (isPage) {
      event.respondWith(networkFirst(request, request.mode === 'navigate'));
      return;
    }
    if (url.pathname.startsWith('/geo/') || url.pathname.startsWith('/icons/') ||
        url.pathname === '/manifest.json' || url.pathname === '/icon.svg' || url.pathname === '/logo.png') {
      event.respondWith(staleWhileRevalidate(request));
      return;
    }
    // Other same-origin GETs: network, falling back to a saved copy.
    event.respondWith(fetch(request).catch(() => caches.match(request)));
  });
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(cacheName)).put(request, response.clone());
  return response;
}

async function networkFirst(request, isNavigation) {
  const cache = await caches.open(PAGES);
  const network = fetch(request).then((response) => {
    if (response.ok && response.type === 'basic') cache.put(request, response.clone());
    return response;
  });
  network.catch(() => {}); // handled below; avoids an unhandled rejection after a timeout
  const timeout =new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, 'timeout'));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
    const cached = await cache.match(request, { ignoreVary: true, ignoreSearch: isNavigation });
    return cached || (await network);
  } catch {
    const cached = await cache.match(request, { ignoreVary: true, ignoreSearch: isNavigation });
    if (cached) return cached;
    if (isNavigation) return (await cache.match(OFFLINE_URL)) || Response.error();
    return Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(DATA);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}
