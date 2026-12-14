import { expect, test } from "@playwright/test";

// UI redesign M3: navigation follows the app mode stored by the field app (analyst if none).
test.beforeEach(async ({ page }) => {
  await page.route("http://127.0.0.1:54321/rest/v1/**", (r) => r.fulfill({ json: [], headers: { "content-range": "*/0" } }));
  await page.route("http://127.0.0.1:8000/**", (r) => r.abort("connectionrefused"));
  await page.route("http://127.0.0.1:8001/**", (r) => r.abort("connectionrefused"));
});

test("analyst navigation: current page marked, links stay on one address", async ({ page }) => {
  await page.goto("/analytics/disease-detection");
  const phone = (page.viewportSize()?.width ?? 0) < 1024;
  if (phone) {
    const tabs = page.getByRole("navigation", { name: "Main" });
    await expect(tabs.getByRole("button", { name: "Modules" })).toHaveAttribute("aria-current", "page");
    await expect(tabs.getByRole("link", { name: "Plants" })).toHaveAttribute("href", "/plants");
  } else {
    const side = page.getByRole("complementary", { name: "Main" });
    await expect(side.getByRole("link", { name: "Disease detection" })).toHaveAttribute("aria-current", "page");
    await expect(side.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/analytics/overview");
    await expect(side.getByRole("link", { name: "Plants" })).toHaveAttribute("href", "/plants");
  }
});

test("field mode stored by the field app shows field navigation here too", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("vm_mode", "field"));
  await page.goto("/analytics/overview");
  const phone = (page.viewportSize()?.width ?? 0) < 1024;
  const nav = phone ? page.getByRole("navigation", { name: "Main" }) : page.getByRole("complementary", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Today" })).toHaveAttribute("href", "/dashboard");
});
