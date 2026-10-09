import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { delivery, deliveryException, vehicle } from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { seedDemo } from "@/server/seed/demo";
import { getLiveSnapshot } from "@/server/services/dashboard";
import { assignDelivery, dispatchDelivery, freeDrivers, freeVehicles, getDeliveryDetail, markDelivered, resolveException } from "@/server/services/deliveries";
import { raiseException } from "@/server/services/journal";
import { MIN, T0, freshDb } from "../helpers";

// SLICE-3 acceptance at service level with a pinned `now` (T0 = 06:00Z = 08:00 Africa/Johannesburg), so timeline times are deterministic.
// AC-S4-1/2/3/6/7/8/9, AC-S5-1..5, AC-S5-7, AC-S7-2/5/6 and the raw type/status/channel DTO fields.
type Status = "scheduled" | "assigned" | "in_transit" | "arrived" | "delivered";
let d: Db;
beforeEach(() => {
  d = freshDb();
  seedDemo(T0, d);
});
const rows = (s: Status) => d.select().from(delivery).where(eq(delivery.status, s)).orderBy(delivery.id).all();
const row = (id: number) => d.select().from(delivery).where(eq(delivery.id, id)).get()!;
const code = (fn: () => unknown) => {
  try { fn(); } catch (e) { return e instanceof AppError ? e.code : e; }
  return null;
};
const free = () => ({ driverId: freeDrivers(d)[0].id, vehicleId: freeVehicles(d)[0].id });
const detail = (ref: string, now = T0) => getDeliveryDetail(ref, now, d)!;
const futureAssigned = () => rows("assigned").find((r) => r.scheduledDepartureAt > T0)!;

describe("AC-S4-1/S4-8: only legal actions are offered and illegal ones are rejected", () => {
  it("offers exactly the legal action per status", () => {
    const want: Record<Status, { assign: boolean; dispatch: boolean; markDelivered: boolean }> = {
      scheduled: { assign: true, dispatch: false, markDelivered: false },
      assigned: { assign: false, dispatch: true, markDelivered: false },
      in_transit: { assign: false, dispatch: false, markDelivered: false },
      arrived: { assign: false, dispatch: false, markDelivered: true },
      delivered: { assign: false, dispatch: false, markDelivered: false },
    };
    const pick = (s: Status) => (s === "assigned" ? futureAssigned() : rows(s)[0]);
    for (const s of Object.keys(want) as Status[]) expect(detail(pick(s).reference!).actions, s).toEqual(want[s]);
  });

  it("skipping a step, going backwards or touching a Delivered delivery is a CONFLICT and changes nothing", () => {
    const f = free();
    const attempts: [Status, "assign" | "dispatch" | "markDelivered"][] = [
      ["scheduled", "dispatch"], ["scheduled", "markDelivered"],
      ["assigned", "assign"], ["assigned", "markDelivered"],
      ["in_transit", "assign"], ["in_transit", "dispatch"], ["in_transit", "markDelivered"],
      ["arrived", "assign"], ["arrived", "dispatch"],
      ["delivered", "assign"], ["delivered", "dispatch"], ["delivered", "markDelivered"],
    ];
    for (const [s, act] of attempts) {
      const r = s === "assigned" ? futureAssigned() : rows(s)[0];
      const before = row(r.id);
      const run = () => (act === "assign" ? assignDelivery({ reference: r.reference!, ...f, version: r.version }, T0, d)
        : act === "dispatch" ? dispatchDelivery({ reference: r.reference!, version: r.version }, T0, d)
        : markDelivered({ reference: r.reference!, version: r.version }, T0, d));
      expect(code(run), `${s} ${act}`).toBe("CONFLICT");
      expect(row(r.id).status, `${s} ${act}`).toBe(before.status);
      expect(row(r.id).version).toBe(before.version);
    }
  });
});

describe("AC-S4-2/S4-3/S4-6/S4-7: lifecycle through the dispatcher actions", () => {
  it("Scheduled -> Assigned needs a free driver AND a free vehicle", () => {
    const s = rows("scheduled")[0];
    const f = free();
    expect(code(() => assignDelivery({ reference: s.reference!, driverId: f.driverId, vehicleId: 0, version: s.version }, T0, d))).toBe("VALIDATION");
    expect(code(() => assignDelivery({ reference: s.reference!, driverId: 0, vehicleId: f.vehicleId, version: s.version }, T0, d))).toBe("VALIDATION");
    expect(row(s.id).status).toBe("scheduled");
    assignDelivery({ reference: s.reference!, ...f, version: s.version }, T0, d);
    expect(row(s.id)).toMatchObject({ status: "assigned", driverId: f.driverId, vehicleId: f.vehicleId });
    expect(freeDrivers(d).some((x) => x.id === f.driverId)).toBe(false);
    expect(freeVehicles(d).some((x) => x.id === f.vehicleId)).toBe(false);
  });

  it("double-booking: busy driver, busy vehicle and a vehicle in maintenance are all refused with field errors", () => {
    const [a, b] = rows("scheduled");
    const f = free();
    assignDelivery({ reference: a.reference!, ...f, version: a.version }, T0, d);
    const fields = (driverId: number, vehicleId: number) => {
      try { assignDelivery({ reference: b.reference!, driverId, vehicleId, version: b.version }, T0, d); } catch (e) { return (e as AppError).fieldErrors; }
      return null;
    };
    expect(fields(f.driverId, freeVehicles(d)[0].id)).toMatchObject({ driverId: ["Driver is no longer available"] });
    expect(fields(freeDrivers(d)[0].id, f.vehicleId)).toMatchObject({ vehicleId: ["Vehicle is no longer available"] });
    const maint = d.select().from(vehicle).where(eq(vehicle.inMaintenance, true)).get()!;
    expect(fields(freeDrivers(d)[0].id, maint.id)).toMatchObject({ vehicleId: expect.any(Array) });
    expect(row(b.id)).toMatchObject({ status: "scheduled", driverId: null, vehicleId: null });
  });

  it("Dispatch click: Assigned -> In Transit immediately, stamped 08:00 SAST", () => {
    const a = futureAssigned();
    dispatchDelivery({ reference: a.reference!, version: a.version }, T0, d);
    const x = detail(a.reference!);
    expect(x.status).toBe("in_transit");
    expect(x.timeline.find((t) => t.kind === "departed")).toMatchObject({ label: "Vehicle departed", timeLabel: "08:00" });
  });

  it("Mark delivered click: Arrived -> Delivered with 'Delivery completed', and the crew can be picked again", () => {
    const r = rows("arrived")[0];
    markDelivered({ reference: r.reference!, version: r.version }, T0, d);
    const x = detail(r.reference!);
    expect(x.status).toBe("delivered");
    expect(x.timeline.at(-1)!.kind === "delivered" || x.timeline.some((t) => t.label === "Delivery completed")).toBe(true);
    expect(x.timeline.find((t) => t.label === "Delivery completed")!.timeLabel).toBe("08:00");
    const s = rows("scheduled")[0];
    assignDelivery({ reference: s.reference!, driverId: r.driverId!, vehicleId: r.vehicleId!, version: s.version }, T0, d);
    expect(row(s.id)).toMatchObject({ status: "assigned", driverId: r.driverId, vehicleId: r.vehicleId });
  });

  it("AC-S4-9: two requests on the same version, exactly one wins; the loser sees the refresh message", () => {
    const s = rows("scheduled")[0];
    const f = free();
    const second = { driverId: freeDrivers(d)[1].id, vehicleId: freeVehicles(d)[1].id };
    assignDelivery({ reference: s.reference!, ...f, version: s.version }, T0, d);
    let msg = "";
    try { assignDelivery({ reference: s.reference!, ...second, version: s.version }, T0, d); } catch (e) { msg = (e as AppError).message; }
    expect(msg).toBe("This delivery was updated, refresh");
    expect(row(s.id).driverId).toBe(f.driverId);
    const a = futureAssigned();
    dispatchDelivery({ reference: a.reference!, version: a.version }, T0, d);
    expect(code(() => dispatchDelivery({ reference: a.reference!, version: a.version }, T0, d))).toBe("CONFLICT");
  });
});

describe("AC-S5-1/S5-7: delivery page data", () => {
  it("carries every displayed field", () => {
    const a = futureAssigned();
    const x = detail(a.reference!);
    expect(x).toMatchObject({ reference: a.reference, status: "assigned", delayed: expect.any(Boolean), version: a.version });
    expect(x.customer.name && x.driver?.name && x.vehicle?.registration).toBeTruthy();
    expect(x.container).toMatchObject({ number: a.containerNumber, size: a.containerSize, typeLabel: expect.any(String) });
    expect(x.pickup && x.destination && x.scheduledDepartureLabel && x.scheduledDeliveryLabel && x.etaLabel).toBeTruthy();
    expect(typeof x.instructions).toBe("string");
  });

  it("unknown or malformed reference gives null (page and API render Not found)", () => {
    for (const ref of ["FOS-999999", "FOS-1", "", "../etc"]) expect(getDeliveryDetail(ref, T0, d)).toBeNull();
  });
});

describe("AC-S5-2/S5-3/S5-4/S5-5: timeline", () => {
  it("06:00Z shows as 08:00 and events are chronological with HH:mm labels", () => {
    const s = rows("scheduled")[0];
    assignDelivery({ reference: s.reference!, ...free(), version: s.version }, T0, d);
    const x = detail(s.reference!);
    const ev = x.timeline.find((t) => t.kind === "assigned")!;
    expect(ev.timeLabel).toBe("08:00");
    expect(ev.label).toMatch(/^Driver assigned: /);
    const done = detail(rows("delivered")[0].reference!);
    const kinds = done.timeline.filter((t) => t.kind !== "notification").map((t) => t.kind);
    expect(kinds).toEqual(["created", "assigned", "departed", "arrived_pickup", "collected", "arrived_destination", "delivered"]);
    expect(done.timeline.map((t) => t.timeLabel)).toSatisfy((ls: string[]) => ls.every((l) => /^\d\d:\d\d$/.test(l)));
  });

  it("exceptions raised and resolved, and every notification, appear as timeline events (notifications carry the channel)", () => {
    const r = rows("in_transit").find((t) => !d.select().from(deliveryException).where(eq(deliveryException.deliveryId, t.id)).all().length)!;
    const ex = raiseException(d, r, "customs_hold", "Documents under review", T0);
    let x = detail(r.reference!);
    expect(x.timeline.some((t) => t.kind === "exception_raised" && t.label.includes("Customs hold"))).toBe(true);
    const notes = x.timeline.filter((t) => t.kind === "notification");
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n.channel).toBe(n.label.startsWith("Email") ? "email" : "whatsapp");
    for (const t of x.timeline.filter((t) => t.kind !== "notification")) expect(t.channel).toBeNull();
    expect(x.exceptions[0]).toMatchObject({ id: ex.id, type: "customs_hold", status: "open" });
    resolveException({ exceptionId: ex.id }, T0 + 5 * MIN, d);
    x = detail(r.reference!, T0 + 5 * MIN);
    expect(x.timeline.find((t) => t.kind === "exception_resolved")).toMatchObject({ label: "Exception resolved: Customs hold", timeLabel: "08:05" });
    expect(x.exceptions[0]).toMatchObject({ status: "resolved", type: "customs_hold" });
  });

  it("AC-S5-5: a trip spanning SAST midnight shows the date, in order", () => {
    const late = Date.UTC(2026, 9, 9, 21, 50); // 23:50 SAST, 9 Oct
    const s = rows("scheduled")[0];
    getDeliveryDetail(s.reference!, late, d); // catch the simulation up first
    const cur = row(s.id);
    assignDelivery({ reference: s.reference!, ...free(), version: cur.version }, late, d);
    // its scheduled departure has passed, so the next tick auto-dispatches and runs the trip
    const x = detail(s.reference!, late + 6 * 60 * MIN); // trip finished by ~02:00 SAST on 10 Oct
    const labelled = x.timeline.filter((t) => t.dateLabel);
    expect(labelled.length).toBeGreaterThanOrEqual(1);
    expect(x.timeline.map((t) => t.dateLabel).filter(Boolean)).toContain("10 Oct");
    const iMid = x.timeline.findIndex((t) => t.dateLabel === "10 Oct");
    expect(Number(x.timeline[iMid - 1].timeLabel.slice(0, 2))).toBeGreaterThanOrEqual(20); // before it: late evening of 9 Oct
    expect(Number(x.timeline[iMid].timeLabel.slice(0, 2))).toBeLessThan(6);
    expect(x.timeline.some((t) => t.label === "Delivery completed")).toBe(true);
  });
});

describe("AC-S7-2: Delivered is never Delayed and states its lateness", () => {
  it("on time vs late by N minutes", () => {
    const a = rows("arrived")[0];
    markDelivered({ reference: a.reference!, version: a.version }, T0, d);
    d.update(delivery).set({ scheduledDeliveryAt: T0 - 30 * MIN }).where(eq(delivery.id, a.id)).run();
    expect(detail(a.reference!)).toMatchObject({ status: "delivered", delayed: false, lateness: { late: true, minutes: 30 } });
    d.update(delivery).set({ scheduledDeliveryAt: T0 + 10 * MIN }).where(eq(delivery.id, a.id)).run();
    expect(detail(a.reference!)).toMatchObject({ delayed: false, lateness: { late: false } });
    for (const r of rows("delivered")) expect(detail(r.reference!).delayed).toBe(false);
  });
});

describe("AC-S7-5/S7-6: Resolve", () => {
  it("Open -> Resolved with a resolved time; repeating is ok and writes nothing more", () => {
    const ex = d.select().from(deliveryException).where(eq(deliveryException.status, "open")).get()!;
    const ref = row(ex.deliveryId).reference!;
    expect(resolveException({ exceptionId: ex.id }, T0, d)).toEqual({ resolved: true });
    const once = detail(ref);
    expect(once.exceptions.find((e) => e.id === ex.id)).toMatchObject({ status: "resolved", resolvedLabel: "08:00" });
    expect(once.timeline.filter((t) => t.kind === "exception_resolved")).toHaveLength(1);
    expect(resolveException({ exceptionId: ex.id }, T0, d)).toEqual({ resolved: false });
    expect(detail(ref).timeline.filter((t) => t.kind === "exception_resolved")).toHaveLength(1);
      });
});

describe("raw DTO fields", () => {
  it("/api/live exceptions[].type and delayed[].status; detail exceptions[].type", () => {
    seedDemo(T0); // getLiveSnapshot has no db parameter: it reads the file-level in-memory db
    const live = getLiveSnapshot(T0);
    expect(live.exceptions.length).toBeGreaterThan(0); // seeded open breakdown
    for (const e of live.exceptions) expect(["breakdown", "traffic", "customs_hold", "failed_collection"]).toContain(e.type);
    for (const x of live.delayed) expect(["scheduled", "assigned", "in_transit", "arrived"]).toContain(x.status);
    const e = live.exceptions[0];
    expect(getDeliveryDetail(e.reference, T0)!.exceptions.find((x) => x.id === e.id)!.type).toBe(e.type);
  });
});
