import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { delivery, deliveryEvent, outboxMessage, vehicle } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { seedDemo } from "@/server/seed/demo";
import { assignDelivery, dispatchDelivery, freeDrivers, freeVehicles, getDeliveryDetail, markDelivered } from "@/server/services/deliveries";
import { MIN, T0, freshDb } from "../helpers";

let d: Db;
beforeEach(() => {
  d = freshDb();
  seedDemo(T0, d);
});

const byStatus = (s: "scheduled" | "assigned" | "in_transit" | "arrived" | "delivered") => d.select().from(delivery).where(eq(delivery.status, s)).orderBy(delivery.id).all();
const row = (id: number) => d.select().from(delivery).where(eq(delivery.id, id)).get()!;
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? { code: e.code, fields: e.fieldErrors } : e;
  }
  return null;
};
const kinds = (id: number) => d.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, id)).all().map((e) => e.kind);

describe("getDeliveryDetail", () => {
  it("returns null for malformed or unknown references", () => {
    expect(getDeliveryDetail("nope", T0, d)).toBeNull();
    expect(getDeliveryDetail("FOS-999999", T0, d)).toBeNull();
  });

  it("scheduled: offers assign options and only the assign action", () => {
    const s = byStatus("scheduled")[0];
    const detail = getDeliveryDetail(s.reference!, T0, d)!;
    expect(detail.actions).toEqual({ assign: true, dispatch: false, markDelivered: false });
    expect(detail.driver).toBeNull();
    expect(detail.assignOptions!.drivers.length).toBe(freeDrivers(d).length);
    expect(detail.assignOptions!.vehicles.length).toBe(freeVehicles(d).length);
    expect(detail.timeline.map((t) => t.kind)).toEqual(["created"]);
    expect(detail.lateness).toBeNull();
    expect(detail.container.typeLabel).toMatch(/^(Dry|Reefer|Open top)$/);
  });

  it("assigned/in transit: no assign options; exceptions carry the raw type", () => {
    const stuck = byStatus("in_transit").find((r) => getDeliveryDetail(r.reference!, T0, d)!.exceptions.length)!;
    const detail = getDeliveryDetail(stuck.reference!, T0, d)!;
    expect(detail.assignOptions).toBeNull();
    expect(detail.actions).toEqual({ assign: false, dispatch: false, markDelivered: false });
    expect(detail.exceptions[0]).toMatchObject({ type: "breakdown", typeLabel: "Breakdown", status: "open", resolvedLabel: null });
    expect(detail.timeline.some((t) => t.kind === "exception_raised")).toBe(true);
  });

  it("delivered: lateness set, no ETA, full ordered timeline", () => {
    const x = byStatus("delivered")[0];
    const detail = getDeliveryDetail(x.reference!, T0, d)!;
    expect(detail.lateness).not.toBeNull();
    expect(detail.etaLabel).toBeNull();
    expect(detail.timeline.map((t) => t.kind)).toEqual(expect.arrayContaining(["created", "assigned", "departed", "delivered"]));
    expect(detail.timeline[0].dateLabel === null || typeof detail.timeline[0].dateLabel === "string").toBe(true);
  });
});

describe("assignDelivery", () => {
  const free = () => ({ driverId: freeDrivers(d)[0].id, vehicleId: freeVehicles(d)[0].id });

  it("assigns, bumps version, writes event and outbox", () => {
    const s = byStatus("scheduled")[0];
    const before = d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, s.id)).all().length;
    expect(assignDelivery({ reference: s.reference!, ...free(), version: s.version }, T0, d)).toEqual({ reference: s.reference });
    const after = row(s.id);
    expect(after).toMatchObject({ status: "assigned", version: s.version + 1, assignedAt: T0 });
    expect(after.driverId).not.toBeNull();
    expect(kinds(s.id)).toContain("assigned");
    expect(d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, s.id)).all().length).toBeGreaterThan(before);
  });

  it("two tabs: the second submit with the same version gets CONFLICT", () => {
    const s = byStatus("scheduled")[0];
    const f = free();
    assignDelivery({ reference: s.reference!, ...f, version: s.version }, T0, d);
    expect(code(() => assignDelivery({ reference: s.reference!, ...f, version: s.version }, T0 + 1000, d))).toMatchObject({ code: "CONFLICT" });
  });

  it("rejects a wrong status and a stale version", () => {
    const a = byStatus("assigned").find((r) => r.scheduledDepartureAt > T0)!;
    expect(code(() => assignDelivery({ reference: a.reference!, ...free(), version: a.version }, T0, d))).toMatchObject({ code: "CONFLICT" });
    const s = byStatus("scheduled")[0];
    expect(code(() => assignDelivery({ reference: s.reference!, ...free(), version: s.version + 5 }, T0, d))).toMatchObject({ code: "CONFLICT" });
    expect(row(s.id).status).toBe("scheduled");
  });

  it("double-booking: busy driver, busy vehicle and maintenance vehicle are VALIDATION errors", () => {
    const [s1, s2] = byStatus("scheduled");
    const f = free();
    assignDelivery({ reference: s1.reference!, ...f, version: s1.version }, T0, d);
    expect(code(() => assignDelivery({ reference: s2.reference!, driverId: f.driverId, vehicleId: freeVehicles(d)[0].id, version: s2.version }, T0, d)))
      .toMatchObject({ code: "VALIDATION", fields: { driverId: ["Driver is no longer available"] } });
    expect(code(() => assignDelivery({ reference: s2.reference!, driverId: freeDrivers(d)[0].id, vehicleId: f.vehicleId, version: s2.version }, T0, d)))
      .toMatchObject({ code: "VALIDATION", fields: { vehicleId: ["Vehicle is no longer available"] } });
    const maint = d.select().from(vehicle).where(eq(vehicle.inMaintenance, true)).get()!;
    expect(code(() => assignDelivery({ reference: s2.reference!, driverId: freeDrivers(d)[0].id, vehicleId: maint.id, version: s2.version }, T0, d)))
      .toMatchObject({ code: "VALIDATION" });
    expect(code(() => assignDelivery({ reference: s2.reference!, driverId: 99999, vehicleId: 99999, version: s2.version }, T0, d)))
      .toMatchObject({ code: "VALIDATION", fields: { driverId: expect.any(Array), vehicleId: expect.any(Array) } });
    expect(row(s2.id)).toMatchObject({ status: "scheduled", driverId: null });
  });

  it("double-booking backstop: the partial unique index rejects a second active booking with the error code assignDelivery matches", () => {
    // Guards the catch in assignDelivery: if drizzle ever wraps sync errors (it already does on its async path), this fails.
    const a = byStatus("assigned")[0];
    const s = byStatus("scheduled")[0];
    for (const set of [{ driverId: a.driverId }, { vehicleId: a.vehicleId }]) {
      const e = code(() => d.update(delivery).set({ status: "assigned", ...set }).where(eq(delivery.id, s.id)).run());
      expect(e).toMatchObject({ code: "SQLITE_CONSTRAINT_UNIQUE" });
    }
    expect(row(s.id).status).toBe("scheduled");
  });

  it("unknown reference is NOT_FOUND", () => {
    expect(code(() => assignDelivery({ reference: "FOS-999999", ...free(), version: 1 }, T0, d))).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("dispatchDelivery", () => {
  it("dispatches an assigned delivery now and records departure", () => {
    const a = byStatus("assigned").find((r) => r.scheduledDepartureAt > T0)!;
    dispatchDelivery({ reference: a.reference!, version: a.version }, T0, d);
    expect(row(a.id)).toMatchObject({ status: "in_transit", dispatchedAt: T0, version: a.version + 1 });
    expect(kinds(a.id)).toContain("departed");
  });

  it("second dispatch (other tab) is a CONFLICT; so is a scheduled delivery", () => {
    const a = byStatus("assigned").find((r) => r.scheduledDepartureAt > T0)!;
    dispatchDelivery({ reference: a.reference!, version: a.version }, T0, d);
    expect(code(() => dispatchDelivery({ reference: a.reference!, version: a.version }, T0 + 1000, d))).toMatchObject({ code: "CONFLICT" });
    const s = byStatus("scheduled")[0];
    expect(code(() => dispatchDelivery({ reference: s.reference!, version: s.version }, T0, d))).toMatchObject({ code: "CONFLICT" });
  });

  it("a delivery auto-dispatched by the pre-tick makes the click a CONFLICT", () => {
    const a = byStatus("assigned").find((r) => r.scheduledDepartureAt > T0)!;
    const later = a.scheduledDepartureAt + MIN;
    expect(code(() => dispatchDelivery({ reference: a.reference!, version: a.version }, later, d))).toMatchObject({ code: "CONFLICT" });
  });
});

describe("markDelivered", () => {
  it("delivers an arrived delivery and frees driver and vehicle", () => {
    const x = byStatus("arrived")[0];
    markDelivered({ reference: x.reference!, version: x.version }, T0, d);
    expect(row(x.id)).toMatchObject({ status: "delivered", deliveredAt: T0 });
    expect(kinds(x.id)).toContain("delivered");
    expect(freeDrivers(d).some((r) => r.id === x.driverId)).toBe(true);
    expect(freeVehicles(d).some((r) => r.id === x.vehicleId)).toBe(true);
  });

  it("conflicts on repeat and on non-arrived statuses", () => {
    const x = byStatus("arrived")[0];
    markDelivered({ reference: x.reference!, version: x.version }, T0, d);
    expect(code(() => markDelivered({ reference: x.reference!, version: x.version }, T0 + 1000, d))).toMatchObject({ code: "CONFLICT" });
    const t = byStatus("in_transit")[0];
    expect(code(() => markDelivered({ reference: t.reference!, version: t.version }, T0, d))).toMatchObject({ code: "CONFLICT" });
    expect(d.select().from(delivery).where(and(eq(delivery.id, t.id), eq(delivery.status, "in_transit"))).get()).toBeDefined();
  });
});
