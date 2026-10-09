import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";

// SLICE-2 acceptance over HTTP (GET /api/live) and the dashboard UI. Port 3100, ./data/e2e.db.
// AC-S2-1..10, AC-S4-5/10 (via live), AC-S6-6, AC-S7-7. Tile loading is never required (offline CI safe).
const E2E_DB = "./data/e2e.db";
type Live = {
  nowLabel: string;
  kpis: { byStatus: Record<string, number>; delayed: number; openExceptions: number; vehicles: { available: number; onDelivery: number; maintenance: number } };
  markers: { reference: string; lng: number; lat: number; status: string; state: string; customer: string; driver: string | null; vehicleReg: string | null }[];
  locations: { code: string; lng: number; lat: number }[];
  delayed: { reference: string; overdueMinutes: number }[];
  exceptions: { id: number; reference: string; raisedLabel: string }[];
};

test.describe("GET /api/live", () => {
  test("AC-S2-1/S2-3: 200 JSON, no-store, full snapshot shape, markers only for in-transit/arrived", async ({ request }) => {
    const res = await request.get("/api/live");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect(res.headers()["cache-control"]).toContain("no-store");
    const s = (await res.json()) as Live;
    expect(s.nowLabel).toMatch(/^\d{2}:\d{2}$/);
    for (const k of ["scheduled", "assigned", "in_transit", "arrived", "delivered"]) expect(s.kpis.byStatus[k]).toBeGreaterThanOrEqual(0);
    expect(s.kpis.byStatus.in_transit).toBeGreaterThanOrEqual(5); // AC-S1-3 + keep-alive
    expect(s.kpis.vehicles.available + s.kpis.vehicles.onDelivery + s.kpis.vehicles.maintenance).toBe(14);
    expect(s.markers.length).toBe(s.kpis.byStatus.in_transit + s.kpis.byStatus.arrived);
    for (const m of s.markers) {
      expect(["in_transit", "arrived"]).toContain(m.status);
      expect(["normal", "delayed", "exception"]).toContain(m.state);
      expect(m.reference).toMatch(/^FOS-\d{6}$/);
      expect(m.customer).toBeTruthy();
    }
    expect(s.locations.map((l) => l.code)).toEqual(expect.arrayContaining(["DCT", "CDP"]));
  });

  test("AC-S2-2: KPI counts and markers equal the database", async ({ request }) => {
    const db = new Database(E2E_DB, { readonly: true });
    try {
      await expect.poll(async () => {
        const s = (await (await request.get("/api/live")).json()) as Live;
        const rows = db.prepare("select status s, count(*) c from delivery group by status").all() as { s: string; c: number }[];
        const by = Object.fromEntries(rows.map((r) => [r.s, r.c]));
        const open = (db.prepare("select count(*) n from delivery_exception where status='open'").get() as { n: number }).n;
        const refs = (db.prepare("select reference r from delivery where status in ('in_transit','arrived') order by 1").all() as { r: string }[]).map((r) => r.r);
        return JSON.stringify([
          ["scheduled", "assigned", "in_transit", "arrived", "delivered"].map((k) => s.kpis.byStatus[k] === (by[k] ?? 0)),
          s.kpis.openExceptions === open,
          s.markers.map((m) => m.reference).sort().join() === refs.join(),
        ]);
      }, { timeout: 10000 }).toBe(JSON.stringify([[true, true, true, true, true], true, true]));
    } finally { db.close(); }
  });

  test("AC-S2-4/S2-5/S4-10: moving markers advance between requests, held markers do not", async ({ request }) => {
    const get = async () => (await (await request.get("/api/live")).json()) as Live;
    const a = await get();
    await new Promise((r) => setTimeout(r, 3500));
    const b = await get();
    const pos = (s: Live) => new Map(s.markers.map((m) => [m.reference, `${m.lng},${m.lat}`]));
    const pa = pos(a), pb = pos(b);
    const db = new Database(E2E_DB, { readonly: true });
    const holdRefs = (db.prepare("select d.reference r from delivery_exception e join delivery d on d.id=e.delivery_id where e.status='open' and e.type in ('breakdown','customs_hold','failed_collection')").all() as { r: string }[]).map((r) => r.r);
    db.close();
    const held = holdRefs.filter((r) => a.exceptions.some((e) => e.reference === r) && b.exceptions.some((e) => e.reference === r) && pa.has(r) && pb.has(r));
    expect(held.length).toBeGreaterThan(0); // seeded breakdown stays open in SLICE-2
    for (const r of held) expect(pb.get(r)).toBe(pa.get(r));
    const movers = [...pa.keys()].filter((r) => pb.has(r) && !holdRefs.includes(r) && pa.get(r) !== pb.get(r));
    expect(movers.length).toBeGreaterThan(0);
  });

  test("AC-S2-7/S7-7: lists are ordered, reference-linked, one open exception per delivery", async ({ request }) => {
    const s = (await (await request.get("/api/live")).json()) as Live;
    const mins = s.delayed.map((x) => x.overdueMinutes);
    expect(mins).toEqual([...mins].sort((x, y) => y - x));
    for (const x of [...s.delayed, ...s.exceptions]) expect(x.reference).toMatch(/^FOS-\d{6}$/);
    expect(new Set(s.exceptions.map((e) => e.reference)).size).toBe(s.exceptions.length);
    expect(s.kpis.delayed).toBe(s.delayed.length);
    expect(s.kpis.openExceptions).toBe(s.exceptions.length);
    expect(s.kpis.delayed).toBeGreaterThanOrEqual(0);
  });

  test("AC-S6-6: polling repeatedly never duplicates outbox rows or notification events", async ({ request }) => {
    for (let i = 0; i < 5; i++) await request.get("/api/live");
    const db = new Database(E2E_DB, { readonly: true });
    try {
      const one = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
      expect(one("select count(*) n from outbox_message") - one("select count(distinct dedupe_key) n from outbox_message")).toBe(0);
      await expect.poll(() => one("select count(*) n from delivery_event where kind='notification'") - one("select count(*) n from outbox_message")).toBe(0);
      const dupEvents = one("select count(*) n from (select delivery_id, kind, at from delivery_event where kind in ('departed','arrived_destination','delivered') group by 1,2 having count(*) > 1)");
      expect(dupEvents).toBe(0);
    } finally { db.close(); }
  });

  test("failure cases: only GET is allowed; unknown sibling route is a clean 404", async ({ request }) => {
    const post = await request.post("/api/live", { data: {} });
    expect(post.status()).toBe(405);
    expect(await post.text()).not.toMatch(/at .*\.(ts|js):\d+/); // no stack trace leak
    const missing = await request.get("/api/livee");
    expect(missing.status()).toBe(404);
  });
});

test.describe("dashboard UI", () => {
  test("AC-S2-2: the page keeps polling /api/live without a reload", async ({ page }) => {
    await page.goto("/");
    await page.waitForResponse((r) => r.url().includes("/api/live") && r.status() === 200, { timeout: 15000 });
    await page.waitForResponse((r) => r.url().includes("/api/live") && r.status() === 200, { timeout: 15000 });
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  });

  test("AC-S2-7: delayed / exception list items link to their delivery page", async ({ page }) => {
    await page.goto("/");
    const links = page.locator('section[aria-labelledby="exceptions-heading"] a, section[aria-labelledby="delayed-heading"] a');
    await expect(links.first()).toBeVisible();
    for (const h of await links.evaluateAll((els) => els.map((e) => e.getAttribute("href")))) expect(h).toMatch(/^\/deliveries\/FOS-\d{6}$/);
  });

  test("AC-S2-3/S2-10: markers render with attribution visible (or the tile fallback)", async ({ page }) => {
    await page.goto("/");
    const fallback = page.getByText("Map tiles unavailable");
    await expect(page.locator(".fleet-marker").first().or(fallback).first()).toBeVisible({ timeout: 20000 });
    if (await fallback.isVisible()) return;
    await expect(page.locator(".maplibregl-ctrl-attrib")).toBeVisible();
    const api = (await (await page.request.get("/api/live")).json()) as Live;
    await expect.poll(() => page.locator(".fleet-marker").count()).toBeGreaterThanOrEqual(Math.min(api.markers.length, 5));
    await expect(page.locator(".fleet-location").first()).toBeAttached();
  });

  test("AC-S2-6: marker states are styled distinctly and the exception marker popup shows the delivery", async ({ page }) => {
    await page.goto("/");
    const held = page.locator('.fleet-marker[data-state="exception"]').first();
    await held.waitFor({ timeout: 20000 }).catch(() => undefined);
    test.skip(!(await held.count()), "map unavailable (no WebGL or tiles)");
    const colour = (state: string) => page.locator(`.fleet-marker[data-state="${state}"] .fleet-marker__puck`).first()
      .evaluate((el) => getComputedStyle(el).backgroundColor + "|" + getComputedStyle(el).borderColor).catch(() => null);
    const [ex, normal] = [await colour("exception"), await colour("normal")];
    if (ex && normal) expect(ex).not.toBe(normal);
    await held.click();
    const popup = page.getByTestId("marker-popup");
    await expect(popup).toContainText(/FOS-\d{6}/);
    await expect(popup.getByRole("link", { name: /Open delivery/ })).toHaveAttribute("href", /\/deliveries\/FOS-\d{6}/);
  });

  test("AC-S2-8: polling does not reset the map zoom", async ({ page }) => {
    await page.goto("/");
    const loc = page.locator(".fleet-location").first();
    await loc.waitFor({ timeout: 20000 }).catch(() => undefined);
    test.skip(!(await loc.count()), "map unavailable (no WebGL or tiles)");
    const box = await page.locator(".maplibregl-canvas").first().boundingBox();
    const tf = () => page.locator(".maplibregl-marker:has(.fleet-location)").first().evaluate((e) => (e as HTMLElement).style.transform);
    const initial = await tf();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.wheel(0, -600);
    await page.waitForTimeout(1500);
    const at = tf;
    const zoomed = await at();
    expect(zoomed).not.toBe(initial); // the wheel really zoomed, so the check below is not vacuous
    await page.waitForResponse((r) => r.url().includes("/api/live"));
    await page.waitForTimeout(3500); // at least one more poll
    expect(await at()).toBe(zoomed);
  });

  test("AC-S2-9: with tiles blocked KPIs and lists still render and the fallback text shows", async ({ page }) => {
    await page.route("https://tiles.openfreemap.org/**", (r) => r.abort());
    await page.goto("/");
    await expect(page.getByText("Map tiles unavailable")).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole("heading", { name: "Open exceptions" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Delayed" })).toBeVisible();
  });

  test("AC-S2-9: tile/style requests that hang (never respond) show the overlay within ~10s", async ({ page }) => {
    await page.route("https://tiles.openfreemap.org/**", () => { /* never fulfil, abort or continue: the request hangs */ });
    await page.goto("/");
    await expect(page.getByText("Map tiles unavailable")).toBeVisible({ timeout: 14000 });
    await expect(page.getByRole("heading", { name: "Open exceptions" })).toBeVisible();
  });
});
