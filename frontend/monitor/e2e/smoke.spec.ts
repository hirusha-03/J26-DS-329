import { expect, test } from "@playwright/test";
import { mockSupabase, signedIn } from "./support";

// Safety net for the UI redesign: these check that each screen still renders and
// keeps the ids / names other tests rely on. They do not test business rules.

test("signed out: login form keeps its ids", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/");
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
  await expect(page.locator("#submit-login")).toBeVisible();
});

test("not on the allowlist: access is denied", async ({ page }) => {
  await mockSupabase(page, { allowlisted: false });
  await page.addInitScript(() => {
    const now = Math.floor(Date.now() / 1000);
    window.localStorage.setItem(
      "sb-127-auth-token",
      JSON.stringify({
        access_token: "x", token_type: "bearer", expires_in: 86400, expires_at: now + 86400, refresh_token: "y",
        user: { id: "u", aud: "authenticated", role: "authenticated", email: "nobody@test.local", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
      }),
    );
  });
  await page.goto("/");
  await expect(page.getByText(/access denied/i)).toBeVisible();
});

const screens: Array<[string, RegExp]> = [
  ["/dashboard", /quick actions/i],
  ["/inspect", /select plant/i],
  ["/history", /submission history/i],
  ["/profile", /control settings/i],
  ["/plants", /registered plants/i],
  ["/add-plant", /add new plant/i],
  ["/near-me", /near me/i],
];

for (const [path, heading] of screens) {
  test(`signed in: ${path} renders`, async ({ page }) => {
    await signedIn(page);
    await page.goto(path);
    // Some pages render a phone and a desktop copy of the heading; check the visible one.
    await expect(page.getByText(heading).filter({ visible: true }).first()).toBeVisible();
  });
}
