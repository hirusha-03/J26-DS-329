import { expect, test } from "@playwright/test";
import { signedIn } from "./support";

// Every research module is reachable from the phone (V3 plan, P2).
test("Home links to all four modules", async ({ page }) => {
  await signedIn(page);
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Modules" });
  for (const [label, path] of [
    ["Disease", "/analytics/disease-detection"],
    ["Measure", "/analytics/growth-forecast"],
    ["Health", "/analytics/digital-twin"],
    ["Ask", "/analytics/advisory"],
  ]) {
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("href", path);
  }
});

test("plant page links carry the plant ID", async ({ page }) => {
  await signedIn(page, { plants: [{ plant_id: "A-A1-001", zone: "A", block: "A1" }] });
  await page.goto("/plant/A-A1-001");
  const nav = page.getByRole("navigation", { name: "Modules" });
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(nav.getByRole("link", { name: "Disease" })).toHaveAttribute(
    "href",
    "/analytics/disease-detection?plant=A-A1-001",
  );
});
