import { defineConfig } from "@playwright/test";

// Screenshots of every page before/after the redesign (not a pass/fail test).
// Demo mode fills the maps with the fake plants in public/geo/demo/.
export default defineConfig({
  testDir: "./baseline",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  use: {
    channel: "chromium",
    baseURL: "http://127.0.0.1:3103",
    serviceWorkers: "block",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "375", use: { browserName: "chromium", viewport: { width: 375, height: 812 } } },
    { name: "768", use: { browserName: "chromium", viewport: { width: 768, height: 1024 } } },
    { name: "1280", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3103",
    url: "http://127.0.0.1:3103/",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
      NEXT_PUBLIC_API_URL: "http://127.0.0.1:8000",
      NEXT_PUBLIC_DEMO: "1",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
