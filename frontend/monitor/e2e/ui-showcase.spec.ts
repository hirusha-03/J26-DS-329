import { expect, test } from "@playwright/test";
import { signedIn } from "./support";

// @vanilla/ui review page (/dev/ui, dev builds only): touch targets, overflow, overlays, toasts.
test.beforeEach(async ({ page }) => {
  await signedIn(page);
  await page.goto("/dev/ui");
  await expect(page.getByRole("heading", { name: "Component review" })).toBeVisible();
});

test("no horizontal scroll and every button is at least 44px tall", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("main button, main a[href], main [role=radio]")]
      .filter((el) => (el as HTMLElement).offsetParent !== null && el.closest("ul, p") === null)
      .map((el) => ({ text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30), h: el.getBoundingClientRect().height }))
      .filter((b) => b.h < 44),
  );
  expect(small).toEqual([]);
});

test("sheet opens as a modal, closes with Escape", async ({ page }) => {
  await page.getByRole("button", { name: "Open sheet" }).click();
  const sheet = page.getByRole("dialog", { name: "Skip this plant?" });
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("toast confirms an action without blocking the page", async ({ page }) => {
  await page.getByRole("button", { name: "Success toast" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Inspection saved on this phone" })).toBeVisible();
});

test("segmented control works with arrow keys", async ({ page }) => {
  const group = page.getByRole("radiogroup", { name: "Leaf condition" });
  await group.getByRole("radio", { name: "Yellowing" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(group.getByRole("radio", { name: "Spots" })).toHaveAttribute("aria-checked", "true");
});
