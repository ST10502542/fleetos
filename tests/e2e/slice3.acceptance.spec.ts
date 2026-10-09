import { expect, test, type Page } from "@playwright/test";
import { stage } from "./stage";

// SLICE-3 acceptance (HTTP + delivery page UI). Every mutating test stages its own delivery/crew (./stage.ts) and removes it,
// so nothing here consumes seeded rows other specs rely on. Deterministic time cases (midnight, pinned now) live in
// tests/unit/slice3.acceptance.test.ts.
// AC-S4-1/2/3/6/7/8/9, AC-S5-1/2/4/6/7, AC-S7-2/5/6, plus the raw type/status/channel DTO fields.
type Detail = {
  reference: string; status: string; statusLabel: string; version: number; delayed: boolean; etaLabel: string | null;
  lateness: { late: boolean; minutes: number } | null;
  customer: { name: string }; driver: { name: string } | null; vehicle: { registration: string } | null;
  container: { number: string; size: string; typeLabel: string }; pickup: string; destination: string;
  scheduledDepartureLabel: string; scheduledDeliveryLabel: string; instructions: string;
  actions: { assign: boolean; dispatch: boolean; markDelivered: boolean };
  timeline: { kind: string; channel: string | null; label: string; timeLabel: string; dateLabel: string | null }[];
  exceptions: { id: number; type: string; typeLabel: string; status: string }[];
};
const sast = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
const nearNow = (label: string) => [sast(Date.now()), sast(Date.now() - 60_000), sast(Date.now() + 60_000)].includes(label);
const timeline = (p: Page) => p.getByRole("region", { name: "Timeline" });
const btn = (p: Page, name: string) => p.getByRole("button", { name, exact: true });

test.describe("GET /api/deliveries/[reference]", () => {
  test("AC-S5-1/S5-2/S7-2: 200 JSON no-store, full shape, ordered HH:mm timeline, delivered is never Delayed", async ({ request }) => {
    const res = await request.get("/api/deliveries/FOS-000001");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const d = (await res.json()) as Detail;
    expect(d).toMatchObject({ reference: "FOS-000001", status: "delivered", delayed: false, etaLabel: null, actions: { assign: false, dispatch: false, markDelivered: false } });
    expect(d.lateness).toEqual({ late: expect.any(Boolean), minutes: expect.any(Number) });
    for (const k of ["customer", "driver", "vehicle", "container", "pickup", "destination", "scheduledDepartureLabel", "scheduledDeliveryLabel", "instructions"] as const) expect(d[k]).toBeTruthy();
    const labels = d.timeline.map((t) => t.label);
    expect(labels[0]).toBe("Delivery created");
    expect(labels.at(-1)).toMatch(/^(Email|WhatsApp) sent|^Delivery completed$/);
    const nonNote = d.timeline.filter((t) => t.kind !== "notification").map((t) => t.kind);
    expect(nonNote).toEqual(["created", "assigned", "departed", "arrived_pickup", "collected", "arrived_destination", "delivered"]);
    for (const t of d.timeline) expect(t.timeLabel).toMatch(/^\d{2}:\d{2}$/);
    // chronological: HH:mm never goes backwards within one dated block
    let prev = "";
    for (const t of d.timeline) {
      if (t.dateLabel) prev = "";
      expect(t.timeLabel >= prev).toBe(true);
      prev = t.timeLabel;
    }
  });

  test("AC-S5-7: unknown and malformed references return 404 JSON, not a server error", async ({ request }) => {
    for (const ref of ["FOS-999999", "nope", "FOS-1"]) {
      const res = await request.get(`/api/deliveries/${ref}`);
      expect(res.status()).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });

  test("AC-S7-2: no delivered delivery is flagged Delayed and each reports its lateness", async ({ request }) => {
    let seen = 0;
    for (let n = 1; n <= 45; n++) {
      const res = await request.get(`/api/deliveries/FOS-${String(n).padStart(6, "0")}`);
      if (!res.ok()) continue;
      const d = (await res.json()) as Detail;
      if (d.status !== "delivered") continue;
      seen++;
      expect(d.delayed).toBe(false);
      expect(d.lateness).not.toBeNull();
    }
    expect(seen).toBeGreaterThan(10);
  });

  test("raw fields: exceptions[].type, delayed[].status on /api/live, timeline[].channel on notification rows only", async ({ request }) => {
    const s = stage({ status: "in_transit", openException: true });
    try {
      const live = (await (await request.get("/api/live")).json()) as { exceptions: { reference: string; type: string }[]; delayed: { status: string; statusLabel: string }[] };
      expect(live.exceptions.find((e) => e.reference === s.reference)?.type).toBe("breakdown");
      for (const x of live.delayed) expect(["scheduled", "assigned", "in_transit", "arrived"]).toContain(x.status);
      const d = (await (await request.get(`/api/deliveries/${s.reference}`)).json()) as Detail;
      expect(d.exceptions[0]).toMatchObject({ type: "breakdown", typeLabel: "Breakdown", status: "open" });
      const done = (await (await request.get("/api/deliveries/FOS-000001")).json()) as Detail;
      const notes = done.timeline.filter((t) => t.kind === "notification");
      expect(notes.length).toBeGreaterThan(0);
      for (const n of notes) expect(n.channel).toBe(n.label.startsWith("Email") ? "email" : "whatsapp");
      for (const t of done.timeline.filter((x) => x.kind !== "notification")) expect(t.channel).toBeNull();
    } finally { s.cleanup(); }
  });
});

test.describe("delivery page", () => {
  test("AC-S5-7: nonexistent reference shows the Delivery not found page", async ({ page }) => {
    const res = await page.goto("/deliveries/FOS-999999");
    expect(res?.status()).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: "Delivery not found" })).toBeVisible();
  });

  test("AC-S5-1/S4-8: scheduled delivery shows every field and offers only Assign", async ({ page }) => {
    const s = stage({ status: "scheduled" });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await expect(page.getByRole("heading", { level: 1, name: s.reference })).toBeVisible();
      await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
      for (const t of ["Customer", "Driver", "Vehicle", "Container", "Pickup", "Destination", "Scheduled departure", "Scheduled delivery", "Estimated completion", "Instructions"]) {
        await expect(page.getByText(t, { exact: true }).first()).toBeVisible();
      }
      await expect(page.getByText("E2EU1234567")).toBeVisible();
      await expect(page.getByText("e2e", { exact: true })).toBeVisible();
      await expect(btn(page, "Assign")).toBeVisible();
      await expect(btn(page, "Dispatch")).toHaveCount(0);
      await expect(btn(page, "Mark delivered")).toHaveCount(0);
    } finally { s.cleanup(); }
  });

  test("AC-S4-8: assigned offers only Dispatch; arrived only Mark delivered", async ({ page }) => {
    const a = stage({ status: "assigned" });
    const r = stage({ status: "arrived" });
    try {
      await page.goto(`/deliveries/${a.reference}`);
      await expect(btn(page, "Dispatch")).toBeVisible();
      await expect(btn(page, "Assign")).toHaveCount(0);
      await expect(btn(page, "Mark delivered")).toHaveCount(0);
      await page.goto(`/deliveries/${r.reference}`);
      await expect(btn(page, "Mark delivered")).toBeVisible();
      await expect(btn(page, "Assign")).toHaveCount(0);
      await expect(btn(page, "Dispatch")).toHaveCount(0);
    } finally { a.cleanup(); r.cleanup(); }
  });

  test("AC-S4-2/S5-2/S5-4: assigning sets Assigned, stamps the event with the Johannesburg time, adds notification rows", async ({ page }) => {
    const s = stage({ status: "scheduled" });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await page.getByLabel("Driver").selectOption({ label: s.driverName });
      await page.getByLabel("Vehicle").selectOption({ label: `${s.vehicleReg} - E2E Truck` });
      await btn(page, "Assign").click();
      await expect(page.getByText("Assigned", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await expect(btn(page, "Assign")).toHaveCount(0);
      await expect(btn(page, "Dispatch")).toBeVisible();
      const row = timeline(page).getByRole("listitem").filter({ hasText: `Driver assigned: ${s.driverName} / ${s.vehicleReg}` });
      await expect(row).toBeVisible();
      expect(nearNow((await row.locator("time").innerText()).trim())).toBe(true);
      await expect(timeline(page).getByText(/^Email sent to /).first()).toBeVisible();
      await expect(timeline(page).getByText(/^WhatsApp sent to /).first()).toBeVisible();
      // order: created, then assigned, then its notifications
      const text = await timeline(page).innerText();
      expect(text.indexOf("Delivery created")).toBeLessThan(text.indexOf("Driver assigned"));
      expect(text.indexOf("Driver assigned")).toBeLessThan(text.indexOf("sent to"));
    } finally { s.cleanup(); }
  });

  test("AC-S4-3/S5-2: Dispatch moves Assigned to In transit and adds Vehicle departed", async ({ page }) => {
    const s = stage({ status: "assigned" });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await btn(page, "Dispatch").click();
      await expect(page.getByText("In transit", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await expect(btn(page, "Dispatch")).toHaveCount(0);
      const row = timeline(page).getByRole("listitem").filter({ hasText: "Vehicle departed" });
      await expect(row).toBeVisible();
      expect(nearNow((await row.locator("time").innerText()).trim())).toBe(true);
    } finally { s.cleanup(); }
  });

  test("AC-S4-6/S4-7/S7-2: Mark delivered completes the job, adds Delivery completed, frees the crew", async ({ page }) => {
    const r = stage({ status: "arrived" });
    const next = stage({ status: "scheduled" });
    try {
      await page.goto(`/deliveries/${r.reference}`);
      await btn(page, "Mark delivered").click();
      await expect(page.getByText("Delivered", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByText(/Completed (on time|\d+ min late)/)).toBeVisible();
      await expect(page.getByText("Delayed", { exact: true })).toHaveCount(0);
      await expect(timeline(page).getByText("Delivery completed")).toBeVisible();
      await expect(btn(page, "Mark delivered")).toHaveCount(0);
      await expect(page.getByText("This delivery is complete.")).toBeVisible();
      // the freed driver and vehicle can be picked for a new delivery
      await page.goto(`/deliveries/${next.reference}`);
      await page.getByLabel("Driver").selectOption({ label: r.driverName });
      await page.getByLabel("Vehicle").selectOption({ label: `${r.vehicleReg} - E2E Truck` });
      await btn(page, "Assign").click();
      await expect(page.getByText("Assigned", { exact: true }).first()).toBeVisible({ timeout: 10000 });
    } finally { next.cleanup(); r.cleanup(); }
  });

  test("double-booking via the UI: a busy driver/vehicle is rejected inline and the status is unchanged", async ({ page }) => {
    const a = stage({ status: "scheduled" });
    const b = stage({ status: "scheduled" });
    try {
      const pick = async (p: Page) => {
        await p.getByLabel("Driver").selectOption({ label: a.driverName });
        await p.getByLabel("Vehicle").selectOption({ label: `${a.vehicleReg} - E2E Truck` });
        await btn(p, "Assign").click();
      };
      await page.goto(`/deliveries/${b.reference}`);
      await expect(btn(page, "Assign")).toBeVisible();
      await page.route("**/api/deliveries/**", (r) => r.abort()); // keep this tab's option lists stale

      const other = await page.context().newPage();
      await other.goto(`/deliveries/${a.reference}`);
      await pick(other);
      await expect(other.getByText("Assigned", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await other.close();

      await pick(page);
      await expect(page.getByText("Driver is no longer available")).toBeVisible();
      await expect(page.getByText("Vehicle is no longer available")).toBeVisible();
      await page.unroute("**/api/deliveries/**");
      await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
      await expect(btn(page, "Assign")).toBeVisible();
    } finally { b.cleanup(); a.cleanup(); }
  });

  test("AC-S4-9: two tabs, exactly one assign wins; the other sees the refresh message", async ({ page, context }) => {
    const s = stage({ status: "scheduled" });
    const spare = stage({ status: "scheduled" });
    try {
      const pick = async (p: Page, who: { driverName: string; vehicleReg: string }) => {
        await p.getByLabel("Driver").selectOption({ label: who.driverName });
        await p.getByLabel("Vehicle").selectOption({ label: `${who.vehicleReg} - E2E Truck` });
        await btn(p, "Assign").click();
      };
      await page.goto(`/deliveries/${s.reference}`);
      await expect(btn(page, "Assign")).toBeVisible();
      await page.route("**/api/deliveries/**", (r) => r.abort());
      const other = await context.newPage();
      await other.goto(`/deliveries/${s.reference}`);
      await pick(other, s);
      await expect(other.getByText("Assigned", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await other.close();
      await pick(page, spare); // free crew, stale version
      await expect(page.getByText("This delivery was updated, refresh")).toBeVisible();
      await page.unroute("**/api/deliveries/**");
      await expect(page.getByText("Assigned", { exact: true }).first()).toBeVisible({ timeout: 10000 }); // refetch shows the winner
      await expect(page.getByText(s.driverName).first()).toBeVisible();
    } finally { spare.cleanup(); s.cleanup(); }
  });

  test("AC-S5-6: an open page picks up a status change made elsewhere without a reload", async ({ page, context }) => {
    const s = stage({ status: "assigned" });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await expect(btn(page, "Dispatch")).toBeVisible();
      await page.evaluate(() => { (window as unknown as { __kept: boolean }).__kept = true; });
      const other = await context.newPage();
      await other.goto(`/deliveries/${s.reference}`);
      await btn(other, "Dispatch").click();
      await expect(other.getByText("In transit", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await other.close();
      await expect(page.getByText("In transit", { exact: true }).first()).toBeVisible({ timeout: 10000 });
      await expect(timeline(page).getByText("Vehicle departed")).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true); // same document, no reload
    } finally { s.cleanup(); }
  });

  test("AC-S7-5/S5-4: Resolve closes the open exception, resumes the delivery and adds a timeline event", async ({ page }) => {
    const s = stage({ status: "in_transit", openException: true });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await expect(page.getByText("(open)")).toBeVisible();
      await page.getByRole("button", { name: "Resolve Breakdown" }).click();
      await expect(page.getByText("(resolved)")).toBeVisible({ timeout: 10000 });
      await expect(page.getByRole("button", { name: "Resolve Breakdown" })).toHaveCount(0);
      await expect(page.getByText(/resolved \d\d:\d\d/)).toBeVisible();
      await expect(timeline(page).getByText("Exception resolved: Breakdown")).toBeVisible({ timeout: 10000 });
      await expect(page.getByText("In transit", { exact: true }).first()).toBeVisible(); // resumes: still moving, not stuck
    } finally { s.cleanup(); }
  });

  test("AC-S7-6: resolving an already-resolved exception from a stale tab changes nothing and shows no error", async ({ page, context }) => {
    const s = stage({ status: "in_transit", openException: true });
    try {
      await page.goto(`/deliveries/${s.reference}`);
      await expect(page.getByRole("button", { name: "Resolve Breakdown" })).toBeVisible();
      await page.route("**/api/deliveries/**", (r) => r.abort()); // stale tab still shows Resolve
      const other = await context.newPage();
      await other.goto(`/deliveries/${s.reference}`);
      await other.getByRole("button", { name: "Resolve Breakdown" }).click();
      await expect(other.getByText("(resolved)")).toBeVisible({ timeout: 10000 });
      await other.close();

      await page.getByRole("button", { name: "Resolve Breakdown" }).click();
      await page.waitForTimeout(1500);
      await expect(page.getByText(/went wrong|not found|error/i)).toHaveCount(0);
      await page.unroute("**/api/deliveries/**");
      await expect(page.getByText("(resolved)")).toBeVisible({ timeout: 10000 });
      await expect(timeline(page).getByText("Exception resolved: Breakdown")).toHaveCount(1);
    } finally { s.cleanup(); }
  });

  test("AC-S5-2: a delivered job's timeline is chronological with HH:mm times", async ({ page }) => {
    await page.goto("/deliveries/FOS-000001");
    const items = await timeline(page).getByRole("listitem").allInnerTexts();
    const order = ["Delivery created", "Driver assigned", "Vehicle departed", "Arrived at collection point", "Container collected", "Arrived at destination", "Delivery completed"];
    const idx = order.map((l) => items.findIndex((t) => t.includes(l)));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((x, y) => x - y)).toEqual(idx);
    for (const t of await timeline(page).locator("time").allInnerTexts()) expect(t.trim()).toMatch(/^\d\d:\d\d$/);
  });
});
