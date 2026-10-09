import { eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { delivery, deliveryException, vehicle } from "@/server/db/schema";
import { estimateCompletion, isDelayed } from "@/server/domain/delay";
import { ACTIVE_STATUSES, STATUSES, type Status } from "@/server/domain/status";
import type { Kpis } from "@/server/dto";

/** KPI counts. SLICE-2 adds the tick(now) call and the rest of getLiveSnapshot. */
export function getKpis(now: number): Kpis {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const r of db.select({ s: delivery.status, n: sql<number>`count(*)` }).from(delivery).groupBy(delivery.status).all()) byStatus[r.s] = r.n;

  const open = new Map(db.select().from(deliveryException).where(eq(deliveryException.status, "open")).all().map((e) => [e.deliveryId, e]));
  const delayed = db.select().from(delivery).where(ne(delivery.status, "delivered")).all()
    .filter((d) => isDelayed(d, estimateCompletion(d, open.get(d.id) ?? null, now), now)).length;

  const onDelivery = db.select({ n: sql<number>`count(distinct ${delivery.vehicleId})` }).from(delivery)
    .where(inArray(delivery.status, ACTIVE_STATUSES)).get()?.n ?? 0;
  const maintenance = db.select({ n: sql<number>`count(*)` }).from(vehicle).where(eq(vehicle.inMaintenance, true)).get()?.n ?? 0;
  const total = db.select({ n: sql<number>`count(*)` }).from(vehicle).where(eq(vehicle.inMaintenance, false)).get()?.n ?? 0;

  return { byStatus, delayed, openExceptions: open.size, vehicles: { available: total - onDelivery, onDelivery, maintenance } };
}
