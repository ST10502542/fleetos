import { expect, test } from "@playwright/test";
import { stage } from "./stage";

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

// SLICE-3: delivery page. Kept in this file so the tests run serially against the one e2e db.
test("a delivered job shows its full timeline, completion note and no actions", async ({ page }) => {
  await page.goto("/deliveries/FOS-000001");
  await expect(page.getByRole("heading", { level: 1, name: "FOS-000001" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Status: Delivered, step 5 of 5" })).toBeVisible();
  await expect(page.getByText(/Completed (on time|\d+ min late)/)).toBeVisible();
  const timeline = page.getByRole("region", { name: "Timeline" });
  for (const label of ["Delivery created", "Vehicle departed", "Delivery completed"]) {
    await expect(timeline.getByText(label, { exact: false }).first()).toBeVisible();
  }
  await expect(timeline.getByText(/^\d\d:\d\d$/).first()).toBeVisible();
  await expect(page.getByText("This delivery is complete.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Assign|Dispatch|Mark delivered/ })).toHaveCount(0);
});

test("unknown reference shows Delivery not found with a way back", async ({ page }) => {
  await page.goto("/deliveries/FOS-999999");
  await expect(page.getByRole("heading", { name: "Delivery not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to deliveries" })).toBeVisible();
});

test("360px delivery page has no horizontal scroll and puts actions before details", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/deliveries/FOS-000001");
  await expect(page.getByRole("heading", { name: "Dispatcher actions" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const y = async (name: string) => (await page.getByRole("heading", { name }).boundingBox())!.y;
  expect(await y("Dispatcher actions")).toBeLessThan(await y("Details"));
});

test("resolving a breakdown updates the exceptions card and the timeline", async ({ page }) => {
  // Staged own delivery: the seeded breakdown must stay open for the dashboard specs.
  const st = stage({ status: "in_transit", openException: true });
  try {
    await page.goto(`/deliveries/${st.reference}`);
    await page.getByRole("button", { name: "Resolve Breakdown" }).click();
    await expect(page.getByText("Exception resolved", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Resolve Breakdown" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Timeline" }).getByText("Exception resolved: Breakdown")).toBeVisible({ timeout: 10000 });
  } finally { st.cleanup(); }
});

test("a failed server-action POST toasts, and the delivery page stays rendered", async ({ page }) => {
  const st = stage({ status: "in_transit", openException: true });
  try {
    await page.goto(`/deliveries/${st.reference}`);
    await expect(page.getByRole("button", { name: "Resolve Breakdown" })).toBeVisible();
    await page.route(`**/deliveries/${st.reference}`, (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
    await page.getByRole("button", { name: "Resolve Breakdown" }).click();
    await expect(page.getByText("Couldn't reach the server, try again.")).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { level: 1, name: st.reference })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Dispatcher actions" })).toBeVisible();
    await expect(page.getByText(/Application error|Something went wrong/i)).toHaveCount(0);
  } finally { st.cleanup(); }
});

test("an open exception shows the Exception badge in the delivery header, and it clears on resolve", async ({ page }) => {
  const st = stage({ status: "in_transit", openException: true });
  try {
    await page.goto(`/deliveries/${st.reference}`);
    const badge = page.locator("header").filter({ has: page.getByRole("heading", { level: 1, name: st.reference }) }).getByText("Exception", { exact: true });
    await expect(badge).toBeVisible();
    await page.getByRole("button", { name: "Resolve Breakdown" }).click();
    await expect(badge).toHaveCount(0, { timeout: 10000 });
  } finally { st.cleanup(); }
});
