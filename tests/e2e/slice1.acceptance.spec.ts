import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";
import { formatTime } from "../../src/server/domain/time";

// SLICE-1 acceptance: AC-S1-1,2,4,6,7,8, AC-S2-1 (counts), AC-S5-3. Reads the e2e DB the running app serves.
const E2E_DB = "./data/e2e.db";
const q = <T,>(db: Database.Database, sql: string) => db.prepare(sql).all() as T[];
const n = (db: Database.Database, sql: string) => (db.prepare(sql).get() as { n: number }).n;
const ACTIVE = "('assigned','in_transit','arrived')";

test.describe("SLICE-1 acceptance", () => {
  let db: Database.Database;
  test.beforeAll(() => { db = new Database(E2E_DB, { readonly: true }); });
  test.afterAll(() => db.close());

  test("AC-S1-2 seeded reference data counts", () => {
    expect(n(db, "select count(*) n from customer")).toBe(8);
    expect(n(db, "select count(*) n from vehicle")).toBe(14);
    expect(n(db, "select count(*) n from driver")).toBe(14);
    const codes = q<{ code: string }>(db, "select code from location").map((l) => l.code);
    expect(codes.length).toBeGreaterThanOrEqual(6);
    expect(codes).toEqual(expect.arrayContaining(["DCT", "CDP"]));
    const d = n(db, "select count(*) n from delivery");
    expect(d).toBeGreaterThanOrEqual(33); // 33 in SLICE-1, ~40 after SLICE-2
    expect(d).toBeLessThanOrEqual(45);
  });

  test("AC-S1-4 seeded dates are relative to seeding time", () => {
    const now = Date.now();
    const created = q<{ t: number }>(db, "select max(created_at) t from delivery")[0].t;
    expect(Math.abs(now - created)).toBeLessThan(6 * 3600_000); // seeded by playwright's setup this run
    const day = 86400_000;
    const delivered = q<{ t: number }>(db, "select delivered_at t from delivery where status='delivered'");
    for (const r of delivered) {
      expect(r.t).toBeLessThanOrEqual(created);
      expect(r.t).toBeGreaterThan(created - 4 * day);
    }
    const sched = q<{ t: number }>(db, "select scheduled_departure_at t from delivery where status='scheduled'");
    expect(sched.some((r) => r.t > created)).toBe(true);
    expect(sched.some((r) => r.t < created)).toBe(true);
  });

  test("AC-S1-7 fake emails and phones", () => {
    for (const c of q<{ email: string; phone: string }>(db, "select email, phone from customer")) {
      expect(c.email).toMatch(/@[a-z0-9.-]*example\.com$/);
      expect(c.phone).toMatch(/^\+27 00 555 /);
    }
    for (const d of q<{ phone: string }>(db, "select phone from driver")) expect(d.phone).toMatch(/^\+27 00 555 /);
  });

  test("AC-S1-8 vehicles: SA registrations, make/model, >=1 maintenance", () => {
    const vs = q<{ registration: string; make: string; model: string; in_maintenance: number }>(db, "select * from vehicle");
    for (const v of vs) {
      expect(v.registration).toMatch(/^([A-Z]{2} \d{3}-\d{3}|[A-Z]{3} \d{3} GP)$/);
      expect(v.make.length).toBeGreaterThan(0);
      expect(v.model.length).toBeGreaterThan(0);
    }
    expect(vs.filter((v) => v.in_maintenance).length).toBeGreaterThanOrEqual(1);
  });

  test("AC-S2-1 dashboard shows KPI counts matching the database", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    const val = async (label: string) => Number(await page.getByText(label, { exact: true }).first().locator("xpath=following-sibling::span[1]").innerText());
    const by = Object.fromEntries(q<{ s: string; c: number }>(db, "select status s, count(*) c from delivery group by status").map((r) => [r.s, r.c]));
    expect(await val("Scheduled")).toBe(by.scheduled ?? 0);
    expect(await val("Assigned")).toBe(by.assigned ?? 0);
    expect(await val("In transit")).toBe(by.in_transit ?? 0);
    expect(await val("Arrived")).toBe(by.arrived ?? 0);
    expect(await val("Delivered")).toBe(by.delivered ?? 0);
    expect(await val("Delayed")).toBeGreaterThanOrEqual(1);
    expect(await val("Open exceptions")).toBe(n(db, "select count(*) n from delivery_exception where status='open'"));
    const onDelivery = n(db, `select count(distinct vehicle_id) n from delivery where status in ${ACTIVE}`);
    const maint = n(db, "select count(*) n from vehicle where in_maintenance=1");
    expect(await val("On delivery")).toBe(onDelivery);
    expect(await val("Maintenance")).toBe(maint);
    expect(await val("Available")).toBe(14 - onDelivery - maint);
  });

  test("AC-S2-1 failure: unknown page gives not-found, not a crash", async ({ page }) => {
    const res = await page.goto("/nope-does-not-exist");
    expect(res?.status()).toBe(404);
  });

  test("AC-S5-3 06:00Z displays as 08:00 Johannesburg", () => {
    expect(formatTime(Date.UTC(2026, 9, 9, 6, 0))).toBe("08:00");
  });

  test("AC-S1-1 / AC-S1-6 fresh DB: migrate + seed with only DATABASE_URL, rerun resets without error", () => {
    const file = join(mkdtempSync(join(tmpdir(), "fleetos-")), "t.db");
    const run = (cmd: string) => execSync(cmd, { env: { ...process.env, DATABASE_URL: file }, stdio: "pipe" }).toString();
    run("npm run setup");
    const snap = () => {
      const t = new Database(file, { readonly: true });
      const r = { c: n(t, "select count(*) n from customer"), d: n(t, "select count(*) n from delivery"), ref: n(t, "select count(*) n from delivery where reference='FOS-000001'"), ob: n(t, "select count(*) n from outbox_message") };
      t.close();
      return r;
    };
    const first = snap();
    run("npm run setup"); // second run must not throw
    expect(snap()).toEqual(first);
    expect(first.ref).toBe(1);
    expect(first.c).toBe(8);
    expect(readFileSync(".env.example", "utf8").trim()).toBe("DATABASE_URL=./data/fleetos.db");
  });
});
