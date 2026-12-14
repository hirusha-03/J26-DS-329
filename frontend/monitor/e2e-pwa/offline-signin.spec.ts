import { expect, test, type Page } from "@playwright/test";
import { mockSupabase, TEST_EMAIL } from "../e2e/support";

// M1.8: an installed app must open with no signal after a successful online sign-in.
const KEY = "sb-127-auth-token";

function session(expiresInSec: number) {
  const now = Math.floor(Date.now() / 1000);
  return JSON.stringify({
    access_token: "test-access-token", token_type: "bearer", expires_in: 3600,
    expires_at: now + expiresInSec, refresh_token: "test-refresh-token",
    user: { id: "00000000-0000-0000-0000-000000000001", aud: "authenticated", role: "authenticated",
      email: TEST_EMAIL, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
  });
}

// These tests are about the field app's start-up, so pin field mode (no analyst landing redirect).
async function fieldMode(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("vm_mode", "field");
    sessionStorage.setItem("vm_landed", "1");
  });
}

async function onlineFirstVisit(page: Page) {
  await fieldMode(page);
  await mockSupabase(page);
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, session(86400)] as const);
  await page.goto("/dashboard");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByText(/quick actions/i).filter({ visible: true }).first()).toBeVisible();
}

async function goOffline(page: Page, context: import("@playwright/test").BrowserContext) {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route("http://127.0.0.1:54321/**", (r) => r.abort("internetdisconnected"));
  await context.setOffline(true);
}

test("offline cold start opens the app after an earlier online sign-in", async ({ page, context }) => {
  await onlineFirstVisit(page);
  await goOffline(page, context);
  await page.goto("/dashboard");
  await expect(page.getByText(/quick actions/i).filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
  expect(page.url()).toContain("/dashboard");
});

test("offline cold start with an expired access token stays signed in", async ({ page, context }) => {
  await onlineFirstVisit(page);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, session(-60)] as const);
  await goOffline(page, context);
  await page.goto("/dashboard");
  await expect(page.getByText(/quick actions/i).filter({ visible: true }).first()).toBeVisible({ timeout: 5000 });
  // Stays signed in while offline (getSession() later reports no session; must not sign out).
  await page.waitForTimeout(35000);
  expect(new URL(page.url()).pathname).toBe("/dashboard");
  await expect(page.getByText(/quick actions/i).filter({ visible: true }).first()).toBeVisible();
});

test("no earlier sign-in on this device: offline start does not let anyone in", async ({ page, context }) => {
  await fieldMode(page);
  await mockSupabase(page);
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, session(86400)] as const);
  await page.goto("/dashboard");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(() => localStorage.removeItem("vm_allowlist_ok"));
  await goOffline(page, context);
  await page.goto("/dashboard");
  await expect(page.getByText(/quick actions/i)).toHaveCount(0, { timeout: 12000 });
});
