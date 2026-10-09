import { desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { customer, delivery, deliveryException, driver, location, vehicle } from "@/server/db/schema";
import { estimateCompletion, isDelayed, overdueMinutes } from "@/server/domain/delay";
import { ACTIVE_STATUSES, EXCEPTION_LABEL, STATUSES, STATUS_LABEL, type Status } from "@/server/domain/status";
import { formatTime, formatWhen } from "@/server/domain/time";
import type { Kpis, LiveSnapshot, MarkerState } from "@/server/dto";
import { tick } from "./simulation";

/** KPI counts (no tick; callers tick first). Pass `delayedCount` when already computed. */
export function getKpis(now: number, delayedCount?: number): Kpis {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const r of db.select({ s: delivery.status, n: sql<number>`count(*)` }).from(delivery).groupBy(delivery.status).all()) byStatus[r.s] = r.n;

  const open = new Map(db.select().from(deliveryException).where(eq(deliveryException.status, "open")).all().map((e) => [e.deliveryId, e]));
  const delayed = delayedCount ?? db.select().from(delivery).where(ne(delivery.status, "delivered")).all()
    .filter((d) => isDelayed(d, estimateCompletion(d, open.get(d.id) ?? null, now), now)).length;

  const onDelivery = db.select({ n: sql<number>`count(distinct ${delivery.vehicleId})` }).from(delivery)
    .where(inArray(delivery.status, ACTIVE_STATUSES)).get()?.n ?? 0;
  const maintenance = db.select({ n: sql<number>`count(*)` }).from(vehicle).where(eq(vehicle.inMaintenance, true)).get()?.n ?? 0;
  const total = db.select({ n: sql<number>`count(*)` }).from(vehicle).where(eq(vehicle.inMaintenance, false)).get()?.n ?? 0;

  return { byStatus, delayed, openExceptions: open.size, vehicles: { available: total - onDelivery, onDelivery, maintenance } };
}

/** Ticks the simulation, then reads the dashboard/map snapshot. */
export function getLiveSnapshot(now: number): LiveSnapshot {
  tick(now);
  const open = db.select().from(deliveryException).where(eq(deliveryException.status, "open")).orderBy(desc(deliveryException.raisedAt), desc(deliveryException.id)).all();
  const openBy = new Map(open.map((e) => [e.deliveryId, e]));
  const names = (rows: { id: number; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
  const customers = names(db.select().from(customer).all());
  const drivers = names(db.select().from(driver).all());
  const regs = new Map(db.select().from(vehicle).all().map((v) => [v.id, v.registration]));

  const live = db.select().from(delivery).where(ne(delivery.status, "delivered")).all().map((d) => {
    const eta = estimateCompletion(d, openBy.get(d.id) ?? null, now);
    return { d, delayed: isDelayed(d, eta, now), overdue: overdueMinutes(d, eta, now) };
  });

  return {
    nowLabel: formatTime(now),
    kpis: getKpis(now, live.filter((r) => r.delayed).length),
    markers: live
      .filter(({ d }) => (d.status === "in_transit" || d.status === "arrived") && d.lng !== null && d.lat !== null)
      .map(({ d, delayed }) => ({
        reference: d.reference!, lng: d.lng!, lat: d.lat!, status: d.status, statusLabel: STATUS_LABEL[d.status],
        state: (openBy.has(d.id) ? "exception" : delayed ? "delayed" : "normal") satisfies MarkerState,
        customer: customers.get(d.customerId) ?? "", driver: d.driverId ? drivers.get(d.driverId) ?? null : null, vehicleReg: d.vehicleId ? regs.get(d.vehicleId) ?? null : null,
      })),
    locations: db.select().from(location).all().map((l) => ({ code: l.code, name: l.name, kind: l.kind, lng: l.lng, lat: l.lat })),
    delayed: live.filter((r) => r.delayed).sort((a, b) => b.overdue - a.overdue || a.d.id - b.d.id)
      .map(({ d, overdue }) => ({ reference: d.reference!, customer: customers.get(d.customerId) ?? "", status: d.status, statusLabel: STATUS_LABEL[d.status], overdueMinutes: overdue })),
    exceptions: open.map((e) => ({
      id: e.id, reference: live.find((r) => r.d.id === e.deliveryId)?.d.reference ?? "", type: e.type, typeLabel: EXCEPTION_LABEL[e.type], description: e.description, raisedLabel: formatWhen(e.raisedAt, now),
    })),
  };
}
