import { expect, test } from "@playwright/test";

test("dashboard renders KPI headings and nav", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  for (const label of ["Scheduled", "Assigned", "In transit", "Arrived", "Delivered", "Delayed", "Open exceptions", "Available", "On delivery", "Maintenance"]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Outbox" })).toBeVisible();
  await expect(page.getByText("Demo Dispatcher")).toBeVisible();
});

// SLICE-2: live map. Tiles/WebGL may be unavailable in CI, so the map is allowed to show its fallback.
const marker = ".fleet-marker";
const unavailable = "Map tiles unavailable";

test("map shows a marker and attribution, or the tile fallback", async ({ page }) => {
  await page.goto("/");
  const first = page.locator(marker).first();
  const fallback = page.getByText(unavailable);
  await expect(first.or(fallback).first()).toBeVisible({ timeout: 20000 });
  if (await fallback.isVisible()) return;
  await expect(page.locator(".maplibregl-ctrl-attrib")).toBeVisible();
});

test("tile failure shows the overlay while KPIs and lists stay", async ({ page }) => {
  await page.route("https://tiles.openfreemap.org/**", (r) => r.abort());
  await page.goto("/");
  await expect(page.getByText(unavailable)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Open exceptions", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delayed" })).toBeVisible();
});

test("open exceptions panel lists the seeded breakdown and links to the delivery", async ({ page }) => {
  await page.goto("/");
  const item = page.getByRole("link", { name: /FOS-\d+[\s\S]*Breakdown/ });
  await expect(item.first()).toBeVisible();
  await expect(item.first()).toHaveAttribute("href", /\/deliveries\/FOS-\d+/);
});

test("markers move between polls, and a popup survives them", async ({ page }) => {
  await page.goto("/");
  const first = page.locator(marker).first();
  await first.waitFor({ timeout: 20000 }).catch(() => undefined);
  test.skip(!(await first.count()), "map unavailable (no WebGL or tiles)");
  const snap = () => page.locator(".maplibregl-marker:has(.fleet-marker)").evaluateAll((els) => els.map((e) => (e as HTMLElement).style.transform));
  const before = await snap();
  await page.waitForTimeout(5500);
  const after = await snap();
  expect(after.some((t, i) => t !== before[i])).toBe(true);

  // The held (exception) marker is stationary, so Playwright can click it; moving ones never settle.
  await page.locator(`${marker}[data-state="exception"]`).first().click();
  const popup = page.getByTestId("marker-popup");
  await expect(popup).toContainText(/FOS-\d+/);
  await expect(popup.getByRole("link", { name: /Open delivery/ })).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(popup).toBeVisible();
});

test("paused chip shows on mobile when polling fails, then clears", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.route("**/api/live", (r) => r.abort());
  const chip = page.getByRole("status").filter({ hasText: "Live updates paused, retrying" });
  await expect(chip).toBeVisible({ timeout: 10000 });
  await page.unroute("**/api/live");
  await expect(chip).toBeHidden({ timeout: 10000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
