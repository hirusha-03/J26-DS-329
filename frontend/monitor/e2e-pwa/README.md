# Installed-app (PWA) checks

Runs against **production builds** of both apps behind one address (`/analytics` → dashboard).
The service worker is off on `localhost`/`127.0.0.1` by design, so the browser uses
`http://vanilla.test:3000` (mapped to 127.0.0.1 and treated as a secure origin).

```bash
# from the repo root, with test settings baked into the builds
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=test-anon-key NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_REQUIRE_AUTH=1 npm run build -w frontend/dashboard
npm run build -w frontend/monitor
npm run test:pwa -w frontend/monitor
```

Covers: manifest/icons/meta, `/analytics` served through the field app, offline page +
cached pages, and the "new version → Reload" flow.
