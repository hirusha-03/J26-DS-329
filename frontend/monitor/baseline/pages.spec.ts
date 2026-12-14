import { test } from "@playwright/test";
import path from "node:path";
import { mockSupabase, signedIn } from "../e2e/support";

// Writes frontend/docs/redesign-baseline/monitor/<viewport>/<page>.png
const OUT = path.resolve(__dirname, "../../docs/redesign-baseline/monitor");

const pages: Array<[string, string]> = [
  ["home", "/dashboard"],
  ["inspect", "/inspect"],
  ["inspect-form", "/inspect/form?plant_id=A01-P001"],
  ["inspect-step1", "/inspect/step1"],
  ["new-inspection", "/new-inspection"],
  ["add-plant", "/add-plant"],
  ["history", "/history"],
  ["plants", "/plants"],
  ["plant-detail", "/plant/A01-P001"],
  ["digital-twin", "/digital-twin"],
  ["near-me", "/near-me"],
  ["gps-capture", "/gps-capture"],
  ["profile", "/profile"],
];

test("login", async ({ page }, info) => {
  await mockSupabase(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${OUT}/${info.project.name}/login.png`, fullPage: true });
});

for (const [name, url] of pages) {
  test(name, async ({ page }, info) => {
    await signedIn(page);
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${info.project.name}/${name}.png`, fullPage: true });
  });
}
