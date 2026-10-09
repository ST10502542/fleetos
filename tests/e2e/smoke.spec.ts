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
