import { expect, test, type Page } from "@playwright/test";
import { signedIn } from "./support";

// UI redesign M3: two modes, mode-aware navigation, first-visit landing.
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 1024;

test("field mode: Today · Map · Me on a phone, field groups on desktop", async ({ page }) => {
  await signedIn(page, undefined, { mode: "field" });
  await page.goto("/dashboard");
  if (isPhone(page)) {
    const tabs = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
    await expect(tabs.getByRole("link")).toHaveText(["Today", "Map", "Me"]);
    await expect(tabs.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    for (const box of await tabs.getByRole("link").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44);
    }
  } else {
    const side = page.getByRole("complementary", { name: "Main" });
    await expect(side.getByText("Field work")).toBeVisible();
    await expect(side.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect(side.getByText("Analytics", { exact: true })).toHaveCount(0);
    await expect(side.getByRole("button", { name: "Sign out" })).toBeVisible();
  }
});

test("field mode: pages that live under Me mark Me as current", async ({ page }) => {
  test.skip(!isPhone(page), "phone tabs only");
  await signedIn(page, undefined, { mode: "field" });
  await page.goto("/plants");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Me" })).toHaveAttribute("aria-current", "page");
});

test("analyst mode on a phone: Overview · Modules · Plants · Me, modules in a sheet", async ({ page }) => {
  test.skip(!isPhone(page), "phone tabs only");
  await signedIn(page, undefined, { mode: "analyst" });
  await page.goto("/plants");
  const tabs = page.getByRole("navigation", { name: "Main" });
  await expect(tabs.getByRole("link", { name: "Plants" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("button", { name: "Modules" }).click();
  const sheet = page.getByRole("dialog", { name: "Research modules" });
  await expect(sheet.getByRole("link")).toHaveText(["Disease detection", "Twin analytics", "Growth & forecasting", "Advisory"]);
  await expect(sheet.getByRole("link", { name: "Advisory" })).toHaveAttribute("href", "/analytics/advisory");
});

test("Me page: mode switch and more tools are there; existing settings untouched", async ({ page }) => {
  await signedIn(page, undefined, { mode: "field" });
  await page.goto("/profile");
  await expect(page.getByRole("radiogroup", { name: "App mode" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Full inspection form" }).filter({ visible: true }).first()).toHaveAttribute("href", "/new-inspection");
  await expect(page.locator("#sync-pending-btn")).toBeVisible();
  await expect(page.getByText("Control Settings")).toBeVisible();
});

test("switching mode on Me goes to that mode's home and is remembered", async ({ page }) => {
  await signedIn(page, undefined, { mode: "field" });
  await page.goto("/profile");
  await page.getByRole("radiogroup", { name: "App mode" }).filter({ visible: true }).first().getByRole("radio", { name: "Analyst" }).click();
  await page.waitForURL("**/analytics/overview");
  expect(await page.evaluate(() => localStorage.getItem("vm_mode"))).toBe("analyst");
});

test("first visit: a supervisor lands on analytics, an inspector stays on Today", async ({ page, context }) => {
  await signedIn(page, undefined, { mode: null, role: "supervisor" });
  await page.goto("/dashboard");
  await page.waitForURL("**/analytics/overview");

  const other = await context.newPage();
  await other.addInitScript(() => window.localStorage.removeItem("vm_mode"));
  await signedIn(other, undefined, { mode: null, role: "inspector" });
  await other.goto("/dashboard");
  await expect(other.getByText(/quick actions/i).filter({ visible: true }).first()).toBeVisible();
  expect(new URL(other.url()).pathname).toBe("/dashboard");
  expect(await other.evaluate(() => localStorage.getItem("vm_mode"))).toBe("field");
});

test("wizard pages keep their own footer: no tabs on the inspection form", async ({ page }) => {
  test.skip(!isPhone(page), "phone tabs only");
  await signedIn(page);
  await page.goto("/inspect/form?plant_id=A01-P001");
  await expect(page.getByRole("heading", { name: "Log Inspection" }).first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});
