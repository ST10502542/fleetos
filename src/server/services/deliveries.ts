import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, type Db, type DbOrTx } from "@/server/db";
import { customer, delivery, deliveryEvent, deliveryException, driver, location, outboxMessage, vehicle } from "@/server/db/schema";
import { estimateCompletion, isDelayed, lateness } from "@/server/domain/delay";
import { CHECK_MS, COLLECT_DWELL_MS } from "@/server/domain/sim-config";
import { ACTIVE_STATUSES, EXCEPTION_LABEL, STATUS_LABEL, allowedActions, canTransition } from "@/server/domain/status";
import { formatDateTime, formatWhen, timelineItems } from "@/server/domain/time";
import type { DeliveryDetail } from "@/server/dto";
import { conflict, notFound, validation } from "@/server/errors";
import { closeException, notify, recordEvent } from "./journal";
import { deliver, dispatch, tick } from "./simulation";

const REF = /^FOS-\d{6}$/;
const STALE = "This delivery was updated, refresh";
const CONTAINER_TYPE_LABEL = { dry: "Dry", reefer: "Reefer", open_top: "Open top" } as const;

/** Runs `fn` after a tick in ONE write-locked transaction (immediate: a deferred read-then-write can hit SQLITE_BUSY). */
function acting<T>(now: number, target: Db, fn: (tx: DbOrTx) => T): T {
  return target.transaction((tx) => {
    tick(now, {}, tx);
    return fn(tx);
  }, { behavior: "immediate" });
}

function load(tx: DbOrTx, reference: string) {
  const d = REF.test(reference) ? tx.select().from(delivery).where(eq(delivery.reference, reference)).get() : undefined;
  if (!d) throw notFound();
  return d;
}

/** Drivers/vehicles not on an ACTIVE delivery (vehicles also not in maintenance). */
export function freeDrivers(tx: DbOrTx = db) {
  const busy = tx.select({ id: delivery.driverId }).from(delivery).where(inArray(delivery.status, ACTIVE_STATUSES)).all().map((r) => r.id);
  return tx.select().from(driver).orderBy(asc(driver.name)).all().filter((r) => !busy.includes(r.id));
}
export function freeVehicles(tx: DbOrTx = db) {
  const busy = tx.select({ id: delivery.vehicleId }).from(delivery).where(inArray(delivery.status, ACTIVE_STATUSES)).all().map((r) => r.id);
  return tx.select().from(vehicle).where(eq(vehicle.inMaintenance, false)).orderBy(asc(vehicle.registration)).all().filter((r) => !busy.includes(r.id));
}

export function getDeliveryDetail(reference: string, now: number, target: Db = db): DeliveryDetail | null {
  if (!REF.test(reference)) return null;
  tick(now, {}, target);
  const d = target.select().from(delivery).where(eq(delivery.reference, reference)).get();
  if (!d) return null;
  const exs = target.select().from(deliveryException).where(eq(deliveryException.deliveryId, d.id)).orderBy(desc(deliveryException.raisedAt), desc(deliveryException.id)).all();
  const eta = estimateCompletion(d, exs.find((e) => e.status === "open") ?? null, now);
  const cust = target.select().from(customer).where(eq(customer.id, d.customerId)).get()!;
  const drv = d.driverId ? target.select().from(driver).where(eq(driver.id, d.driverId)).get() : undefined;
  const veh = d.vehicleId ? target.select().from(vehicle).where(eq(vehicle.id, d.vehicleId)).get() : undefined;
  const locName = (id: number) => target.select().from(location).where(eq(location.id, id)).get()?.name ?? "";
  const events = target.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, d.id)).all();
  const outboxCount = target.select({ n: sql<number>`count(*)` }).from(outboxMessage).where(eq(outboxMessage.deliveryId, d.id)).get()?.n ?? 0;
  const actions = allowedActions(d.status);

  return {
    reference, status: d.status, statusLabel: STATUS_LABEL[d.status], version: d.version, delayed: isDelayed(d, eta, now),
    etaLabel: d.status === "delivered" ? null : formatWhen(eta, now),
    lateness: d.status === "delivered" ? lateness(d) : null,
    customer: { name: cust.name, contactName: cust.contactName, email: cust.email, phone: cust.phone },
    driver: drv ? { name: drv.name, phone: drv.phone } : null,
    vehicle: veh ? { registration: veh.registration, make: veh.make, model: veh.model } : null,
    container: { number: d.containerNumber, size: d.containerSize, type: d.containerType, typeLabel: CONTAINER_TYPE_LABEL[d.containerType] },
    pickup: locName(d.pickupLocationId), destination: locName(d.destinationLocationId),
    scheduledDepartureLabel: formatDateTime(d.scheduledDepartureAt), scheduledDeliveryLabel: formatDateTime(d.scheduledDeliveryAt),
    instructions: d.instructions,
    actions,
    assignOptions: actions.assign
      ? { drivers: freeDrivers(target).map((r) => ({ id: r.id, name: r.name })), vehicles: freeVehicles(target).map((r) => ({ id: r.id, label: `${r.registration} - ${r.make} ${r.model}` })) }
      : null,
    timeline: timelineItems(events).map((e) => ({ id: e.id, kind: e.kind, channel: e.kind === "notification" ? (/:(email|whatsapp):/.exec(e.dedupeKey)?.[1] as "email" | "whatsapp" | undefined) ?? null : null, label: e.label, timeLabel: e.timeLabel, dateLabel: e.dateLabel })),
    exceptions: exs.map((e) => ({
      id: e.id, type: e.type, typeLabel: EXCEPTION_LABEL[e.type], description: e.description, status: e.status,
      raisedLabel: formatWhen(e.raisedAt, now), resolvedLabel: e.resolvedAt === null ? null : formatWhen(e.resolvedAt, now),
    })),
    outboxCount,
  };
}

export function assignDelivery(input: { reference: string; driverId: number; vehicleId: number; version: number }, now: number, target: Db = db) {
  return acting(now, target, (tx) => {
    const d = load(tx, input.reference);
    if (d.version !== input.version || !canTransition(d.status, "assigned")) throw conflict(STALE);
    const drv = freeDrivers(tx).find((r) => r.id === input.driverId);
    const veh = freeVehicles(tx).find((r) => r.id === input.vehicleId);
    if (!drv || !veh) {
      throw validation({ ...(drv ? {} : { driverId: ["Driver is no longer available"] }), ...(veh ? {} : { vehicleId: ["Vehicle is no longer available"] }) });
    }
    let changes = 0;
    try {
      changes = tx.update(delivery).set({ status: "assigned", driverId: drv.id, vehicleId: veh.id, assignedAt: now, version: d.version + 1 })
        .where(and(eq(delivery.id, d.id), eq(delivery.version, d.version), eq(delivery.status, "scheduled"))).run().changes;
    } catch (e) {
      // The partial unique indexes are the double-booking backstop.
      if (e instanceof Error && "code" in e && String(e.code).startsWith("SQLITE_CONSTRAINT")) throw validation({ driverId: ["Driver or vehicle is no longer available"] });
      throw e;
    }
    if (!changes) throw conflict(STALE);
    recordEvent(tx, d.id, "assigned", now, `Driver assigned: ${drv.name} / ${veh.registration}`);
    notify(tx, { ...d, driverId: drv.id }, "assigned", now);
    return { reference: d.reference! };
  });
}

export function dispatchDelivery(input: { reference: string; version: number }, now: number, target: Db = db) {
  return acting(now, target, (tx) => {
    const d = load(tx, input.reference);
    if (d.version !== input.version || d.status !== "assigned") throw conflict(STALE);
    dispatch(tx, d.id, now, now);
    return { reference: d.reference! };
  });
}

export function markDelivered(input: { reference: string; version: number }, now: number, target: Db = db) {
  return acting(now, target, (tx) => {
    const d = load(tx, input.reference);
    if (d.version !== input.version || d.status !== "arrived") throw conflict(STALE);
    deliver(tx, d.id, now);
    return { reference: d.reference! };
  });
}

export function resolveException(input: { exceptionId: number }, now: number, target: Db = db) {
  return acting(now, target, (tx) => {
    const ex = tx.select().from(deliveryException).where(eq(deliveryException.id, input.exceptionId)).get();
    if (!ex) throw notFound();
    if (!closeException(tx, { id: ex.deliveryId }, ex, now)) return { resolved: false }; // already resolved: ok, nothing changes
    // Motion resumes from now: the tick above left the cursor at now while the hold was open.
    if (ex.type === "failed_collection") tx.update(delivery).set({ phaseUntil: now + COLLECT_DWELL_MS }).where(eq(delivery.id, ex.deliveryId)).run();
    else if (ex.type !== "traffic") tx.update(delivery).set({ nextCheckAt: now + CHECK_MS }).where(eq(delivery.id, ex.deliveryId)).run();
    return { resolved: true };
  });
}
