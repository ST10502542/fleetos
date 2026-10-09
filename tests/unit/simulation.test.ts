import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db, type Db } from "@/server/db";
import { delivery, deliveryEvent, deliveryException, outboxMessage } from "@/server/db/schema";
import { DELAY_THRESHOLD_MS, KEEP_ALIVE_MIN, MAX_OPEN_HOLDS } from "@/server/domain/sim-config";
import { seedDemo } from "@/server/seed/demo";
import { getLiveSnapshot } from "@/server/services/dashboard";
import { advance, tick } from "@/server/services/simulation";
import { MIN, T0, freshDb, snapshot } from "../helpers";

const HOUR = 60 * MIN;
const HOLDS = ["breakdown", "customs_hold", "failed_collection"];

const byStatus = (d: Db, s: string) => d.select().from(delivery).where(eq(delivery.status, s as "delivered")).all();
const openEx = (d: Db) => d.select().from(deliveryException).where(eq(deliveryException.status, "open")).all();
const moving = (d: Db) => {
  const held = new Set(openEx(d).filter((e) => HOLDS.includes(e.type)).map((e) => e.deliveryId));
  return byStatus(d, "in_transit").filter((r) => !held.has(r.id)).length;
};

let d: Db;
beforeEach(() => {
  d = freshDb();
  seedDemo(T0, d);
});

const row = (id: number) => d.select().from(delivery).where(eq(delivery.id, id)).get()!;
const stuckId = () => openEx(d)[0].deliveryId;
const freeRunner = () => byStatus(d, "in_transit").find((r) => r.id !== stuckId())!;

describe("seed live staging", () => {
  it("has 6 In Transit (5 moving), 1 Arrived and one open breakdown", () => {
    expect(byStatus(d, "in_transit")).toHaveLength(6);
    expect(byStatus(d, "arrived")).toHaveLength(1);
    expect(moving(d)).toBeGreaterThanOrEqual(KEEP_ALIVE_MIN);
    expect(openEx(d).map((e) => e.type)).toEqual(["breakdown"]);
    expect(d.select({ n: sql<number>`count(*)` }).from(delivery).get()!.n).toBe(40);
  });
});

describe("tick", () => {
  it("moves moving deliveries between ticks", () => {
    const before = byStatus(d, "in_transit").filter((r) => r.id !== stuckId() && r.phase !== "collecting");
    tick(T0 + 5_000, { exceptions: false }, d);
    expect(before.length).toBeGreaterThan(0);
    for (const b of before) expect(row(b.id).distanceKm).toBeGreaterThan(b.distanceKm);
  });

  it("is deterministic: same inputs give identical rows", () => {
    const e = freshDb();
    seedDemo(T0, e);
    for (const t of [T0 + 30_000, T0 + 7 * MIN, T0 + 3 * HOUR]) {
      tick(t, {}, d);
      tick(t, {}, e);
    }
    expect(snapshot(e)).toEqual(snapshot(d));
  });

  it("repeating a tick or going back in time changes nothing", () => {
    tick(T0 + 4 * MIN, {}, d);
    const snap = snapshot(d);
    tick(T0 + 4 * MIN, {}, d);
    tick(T0 + 4 * MIN - 1, {}, d);
    expect(snapshot(d)).toEqual(snap);
  });

  it("catches up after 24 h idle with simulated event times, quickly", () => {
    const ids = [...byStatus(d, "in_transit"), ...byStatus(d, "arrived"), ...byStatus(d, "assigned")].map((r) => r.id).filter((id) => id !== stuckId());
    const started = Date.now();
    tick(T0 + 24 * HOUR, { exceptions: false }, d);
    expect(Date.now() - started).toBeLessThan(1000);
    for (const id of ids) {
      expect(row(id).status).toBe("delivered");
      const ev = d.select().from(deliveryEvent).where(and(eq(deliveryEvent.deliveryId, id), sql`${deliveryEvent.kind} != 'notification'`)).orderBy(deliveryEvent.id).all();
      expect(ev.map((x) => x.kind)).toEqual(["created", "assigned", "departed", "arrived_pickup", "collected", "arrived_destination", "delivered"]);
      const ats = ev.map((x) => x.at);
      expect(ats.every((a, i) => i === 0 || a >= ats[i - 1])).toBe(true);
      expect(ats.at(-1)).toBeLessThan(T0 + 24 * HOUR - 10 * MIN);
      expect(row(id).deliveredAt).toBe(ats.at(-1));
    }
    expect(moving(d)).toBeGreaterThanOrEqual(KEEP_ALIVE_MIN); // refilled at now only
  });

  it("keeps >=5 moving after a long gap with exceptions on", () => {
    tick(T0 + 2 * HOUR, {}, d);
    expect(moving(d)).toBeGreaterThanOrEqual(KEEP_ALIVE_MIN);
  });

  it("never exceeds the hold cap or one open exception per delivery", () => {
    for (let i = 1; i <= 240; i++) {
      tick(T0 + i * 5 * MIN, {}, d);
      const open = openEx(d);
      expect(open.filter((e) => HOLDS.includes(e.type)).length).toBeLessThanOrEqual(MAX_OPEN_HOLDS);
      expect(new Set(open.map((e) => e.deliveryId)).size).toBe(open.length);
    }
    for (const e of d.select().from(deliveryException).all()) expect(e.raisedAt).toBeGreaterThanOrEqual(row(e.deliveryId).dispatchedAt!);
}, 30_000); // 240 ticks over 20 simulated hours: ~4.5 s alone (about 19 ms/tick), slower under load

  it("writes one notification event per outbox row and no duplicates", () => {
    tick(T0 + 30 * MIN, {}, d);
    tick(T0 + 30 * MIN, {}, d);
    const n = d.select({ n: sql<number>`count(*)` }).from(outboxMessage).get()!.n;
    const notif = d.select({ n: sql<number>`count(*)` }).from(deliveryEvent).where(eq(deliveryEvent.kind, "notification")).get()!.n;
    expect(notif).toBe(n);
  });
});

describe("exceptions", () => {
  it("an open breakdown freezes position and distance", () => {
    const b = row(stuckId());
    tick(T0 + 5 * MIN, { exceptions: false }, d);
    const a = row(b.id);
    expect([a.lng, a.lat, a.distanceKm]).toEqual([b.lng, b.lat, b.distanceKm]);
  });

  it("traffic slows the truck to 0.4x", () => {
    const t = byStatus(d, "in_transit").find((r) => r.id !== stuckId() && r.phase === "to_pickup" && r.distanceKm > 0)!;
    const e = freshDb();
    seedDemo(T0, e);
    e.insert(deliveryException).values({ deliveryId: t.id, type: "traffic", description: "t", status: "open", raisedAt: T0 }).run();
    advance(d, t.id, T0 + 20_000, { exceptions: false });
    advance(e, t.id, T0 + 20_000, { exceptions: false });
    const fast = row(t.id).distanceKm - t.distanceKm;
    const slow = e.select().from(delivery).where(eq(delivery.id, t.id)).get()!.distanceKm - t.distanceKm;
    expect(slow / fast).toBeCloseTo(0.4, 2);
  });

  it("an Open traffic incident is auto-resolved at arrival time", () => {
    const t = freeRunner();
    d.insert(deliveryException).values({ deliveryId: t.id, type: "traffic", description: "t", status: "open", raisedAt: T0 }).run();
    tick(T0 + 40 * MIN, { exceptions: false }, d);
    const ex = d.select().from(deliveryException).where(eq(deliveryException.deliveryId, t.id)).get()!;
    expect(ex.status).toBe("resolved");
    expect(ex.resolvedAt).toBeLessThan(T0 + 40 * MIN);
  });

  it("a failed collection holds the truck in collecting", () => {
    const t = freeRunner();
    d.update(delivery).set({ phase: "collecting", phaseUntil: T0 + MIN }).where(eq(delivery.id, t.id)).run();
    d.insert(deliveryException).values({ deliveryId: t.id, type: "failed_collection", description: "x", status: "open", raisedAt: T0 }).run();
    tick(T0 + 30 * MIN, { exceptions: false }, d);
    expect(row(t.id).phase).toBe("collecting");
    expect(row(t.id).status).toBe("in_transit");
  });
});

describe("15-minute delay boundary (global db, via snapshot)", () => {
  it("exactly 15 min late is not delayed; 1 ms more is", () => {
    seedDemo(T0);
    const sched = db.select().from(delivery).where(eq(delivery.status, "scheduled")).orderBy(delivery.id).get()!;
    const now = T0 + 3 * MIN;
    const listed = () => getLiveSnapshot(now).delayed.some((r) => r.reference === sched.reference);
    db.update(delivery).set({ scheduledDepartureAt: now - DELAY_THRESHOLD_MS }).where(eq(delivery.id, sched.id)).run();
    expect(listed()).toBe(false);
    db.update(delivery).set({ scheduledDepartureAt: now - DELAY_THRESHOLD_MS - 1 }).where(eq(delivery.id, sched.id)).run();
    expect(listed()).toBe(true);
  });
});
