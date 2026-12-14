import { expect, test, type Page } from "@playwright/test";
import { signedIn } from "../e2e/support";

async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await signedIn(page);
});

test("manifest, icons and metadata make the app installable", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.json");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#1b4332");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  // Fetch from the page (the browser resolves vanilla.test; Node's request client does not).
  const result = await page.evaluate(async () => {
    const manifest = await (await fetch("/manifest.json")).json();
    const urls = [...manifest.icons.map((i: { src: string }) => i.src), "/icons/apple-touch-icon.png"];
    const ok = await Promise.all(urls.map(async (u: string) => (await fetch(u)).ok));
    return { manifest, ok };
  });
  expect(result.manifest).toMatchObject({ id: "/", scope: "/", display: "standalone" });
  expect(result.ok.every(Boolean)).toBe(true);
});

test("one address: analytics pages are served under /analytics and share the manifest", async ({ page }) => {
  await page.goto("/analytics/overview");
  await expect(page.getByRole("heading", { name: /plantation overview/i })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.json");
});

test("service worker controls the page and serves an offline fallback", async ({ page, context }) => {
  await page.goto("/dashboard");
  await controlled(page);
  const cached = await page.evaluate(async () => !!(await caches.match("/offline.html")));
  expect(cached).toBe(true);

  await context.setOffline(true);
  const home = await page.goto("/dashboard");
  expect(home?.fromServiceWorker()).toBe(true);
  expect(home?.ok()).toBe(true);
  await page.goto("/plants");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await context.setOffline(false);
});

test("a new version waits for the user, then reloads on tap", async ({ page }) => {
  await page.goto("/dashboard");
  await controlled(page);
  const before = await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL);
  // Simulate a deploy: a worker with a different version string appears.
  await page.evaluate(() => navigator.serviceWorker.register("/sw.js?v=next-build", { scope: "/" }));
  const toast = page.getByRole("status").filter({ hasText: "A new version of the app is ready." });
  await expect(toast).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL)).toBe(before);
  await toast.getByRole("button", { name: "Reload" }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? "").catch(() => ""))
    .toContain("v=next-build");
});

test("the design-system review page is not shipped in production", async ({ page }) => {
  // The streamed layout fixes the HTTP status at 200 before notFound() runs, so check what
  // is actually rendered: Next's not-found fallback, never the component showcase.
  const res = await page.goto("/dev/ui");
  expect(await res?.text()).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
  await expect(page.getByRole("heading", { name: "Component review" })).toHaveCount(0);
});
