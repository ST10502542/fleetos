import { eq, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { customer, delivery, deliveryEvent, driver, location, outboxMessage, vehicle } from "@/server/db/schema";
import { STATUSES } from "@/server/domain/status";
import { seedDemo } from "@/server/seed/demo";
import { getKpis } from "@/server/services/dashboard";

const T0 = Date.UTC(2026, 9, 9, 6, 0, 0);
const count = (t: SQLiteTable) => db.select({ n: sql<number>`count(*)` }).from(t).get()!.n;

describe("seedDemo (slice 1)", () => {
  beforeAll(() => { seedDemo(T0); });

  it("seeds reference data counts", () => {
    expect(count(customer)).toBe(8);
    expect(count(driver)).toBe(14);
    expect(count(vehicle)).toBe(14);
    expect(count(delivery)).toBe(40);
    const codes = db.select().from(location).all().map((l) => l.code);
    expect(codes.length).toBeGreaterThanOrEqual(6);
    expect(codes).toEqual(expect.arrayContaining(["DCT", "CDP"]));
  });

  it("has delivered, scheduled and assigned rows, exactly one maintenance vehicle", () => {
    const by = Object.fromEntries(db.select({ s: delivery.status, n: sql<number>`count(*)` }).from(delivery).groupBy(delivery.status).all().map((r) => [r.s, r.n]));
    expect(by).toEqual({ delivered: 22, scheduled: 8, assigned: 3, in_transit: 6, arrived: 1 });
    expect(db.select().from(vehicle).where(eq(vehicle.inMaintenance, true)).all()).toHaveLength(1);
  });

  it("no driver or vehicle on two active deliveries; maintenance vehicle never active", () => {
    const active = db.select().from(delivery).all().filter((d) => ["assigned", "in_transit", "arrived"].includes(d.status));
    expect(new Set(active.map((d) => d.driverId)).size).toBe(active.length);
    expect(new Set(active.map((d) => d.vehicleId)).size).toBe(active.length);
    const maint = db.select().from(vehicle).where(eq(vehicle.inMaintenance, true)).get()!;
    expect(active.some((d) => d.vehicleId === maint.id)).toBe(false);
  });

  it("every delivered job has its lifecycle events in order, all before now", () => {
    const delivered = db.select().from(delivery).where(eq(delivery.status, "delivered")).all();
    const order = ["created", "assigned", "departed", "arrived_pickup", "collected", "arrived_destination", "delivered"];
    for (const d of delivered) {
      const ev = db.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, d.id)).orderBy(deliveryEvent.at, deliveryEvent.id).all();
      const kinds = ev.map((e) => e.kind).filter((k) => k !== "notification");
      expect(kinds).toEqual(order);
      expect(ev.at(-1)!.at).toBeLessThan(T0);
    }
    expect(delivered.filter((d) => d.deliveredAt! > d.scheduledDeliveryAt)).toHaveLength(3);
  });

  it("is rerunnable: same counts, FOS-000001 exists", () => {
    seedDemo(T0);
    expect(count(delivery)).toBe(40);
    expect(db.select().from(delivery).where(eq(delivery.reference, "FOS-000001")).get()).toBeTruthy();
    expect(count(outboxMessage)).toBeGreaterThan(0);
  });

  it("fake contacts only", () => {
    for (const c of db.select().from(customer).all()) {
      expect(c.email.endsWith("example.com")).toBe(true);
      expect(c.phone).toMatch(/^\+27 00 555 /);
    }
    for (const d of db.select().from(driver).all()) expect(d.phone).toMatch(/^\+27 00 555 /);
  });

  it("KPIs match the data", () => {
    const k = getKpis(T0);
    expect(STATUSES.map((s) => k.byStatus[s])).toEqual([8, 3, 6, 1, 22]);
    expect(k.delayed).toBe(1);
    expect(k.vehicles).toEqual({ available: 3, onDelivery: 10, maintenance: 1 });
    expect(k.openExceptions).toBe(1);
  });
});
