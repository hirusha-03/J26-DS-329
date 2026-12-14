import { test } from "@playwright/test";
import path from "node:path";

// Writes frontend/docs/redesign-baseline/dashboard/<viewport>/<page>.png
const OUT = path.resolve(__dirname, "../../docs/redesign-baseline/dashboard");

const pages: Array<[string, string]> = [
  ["overview", "/analytics/overview"],
  ["disease-detection", "/analytics/disease-detection"],
  ["digital-twin", "/analytics/digital-twin"],
  ["growth-forecast", "/analytics/growth-forecast"],
  ["advisory", "/analytics/advisory"],
];

for (const [name, url] of pages) {
  test(name, async ({ page }, info) => {
    await page.route("http://127.0.0.1:54321/rest/v1/**", (r) =>
      r.fulfill({ json: [], headers: { "content-range": "*/0" } }),
    );
    await page.route("**/api/disease/status", (r) =>
      r.fulfill({ json: { model_loaded: true, model_version: "baseline", classes: [], status: "baseline", detail: null } }),
    );
    await page.route("http://127.0.0.1:8000/**", (r) => r.abort("connectionrefused"));
    await page.route("http://127.0.0.1:8001/**", (r) => r.abort("connectionrefused"));
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${info.project.name}/${name}.png`, fullPage: true });
  });
}
