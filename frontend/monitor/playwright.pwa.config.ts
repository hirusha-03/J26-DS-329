import { defineConfig } from "@playwright/test";

// Installed-app checks against PRODUCTION builds of both apps behind one address.
// Build first (see e2e-pwa/README.md), then: npm run test:pwa -w frontend/monitor
// The service worker is disabled on localhost/127.0.0.1 by design, so the browser
// reaches the app as http://vanilla.test:3000 (mapped to 127.0.0.1, treated as secure).
const HOST = "http://vanilla.test:3000";

export default defineConfig({
  testDir: "./e2e-pwa",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    channel: "chromium",
    baseURL: HOST,
    serviceWorkers: "allow",
    viewport: { width: 390, height: 844 },
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP vanilla.test 127.0.0.1",
        `--unsafely-treat-insecure-origin-as-secure=${HOST}`,
      ],
    },
  },
  webServer: [
    {
      command: "npm run start -w frontend/dashboard -- --hostname 127.0.0.1 --port 3001",
      cwd: "../..",
      url: "http://127.0.0.1:3001/analytics/overview",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run start -w frontend/monitor -- --hostname 127.0.0.1 --port 3000",
      cwd: "../..",
      url: "http://127.0.0.1:3000/",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
