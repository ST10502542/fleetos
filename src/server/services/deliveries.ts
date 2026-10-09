import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, type Db, type DbOrTx } from "@/server/db";
import { customer, delivery, deliveryEvent, deliveryException, driver, location, outboxMessage, vehicle } from "@/server/db/schema";
import { estimateCompletion, isDelayed, lateness } from "@/server/domain/delay";
import { CHECK_MS, COLLECT_DWELL_MS, DEFAULT_TRIP_MS } from "@/server/domain/sim-config";
import { ACTIVE_STATUSES, EXCEPTION_LABEL, STATUS_LABEL, allowedActions, canTransition } from "@/server/domain/status";
import { formatDateTime, formatWhen, timelineItems, toLocalInput } from "@/server/domain/time";
import { PAGE_SIZE, type CreateDeliveryInput, type ListQuery } from "@/server/domain/validation";
import type { DeliveryDetail, DeliveryList, NewDeliveryOptions } from "@/server/dto";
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
    timeline: timelineItems(events, now).map((e) => ({ id: e.id, kind: e.kind, channel: e.kind === "notification" ? (/:(email|whatsapp):/.exec(e.dedupeKey)?.[1] as "email" | "whatsapp" | undefined) ?? null : null, label: e.label, timeLabel: e.timeLabel, dateLabel: e.dateLabel })),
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

const isConstraint = (e: unknown) => e instanceof Error && "code" in e && String(e.code).startsWith("SQLITE_CONSTRAINT");

export function createDelivery(input: CreateDeliveryInput, now: number, target: Db = db) {
  return acting(now, target, (tx) => {
    const prior = tx.select({ reference: delivery.reference }).from(delivery).where(eq(delivery.createToken, input.createToken)).get();
    if (prior?.reference) return { reference: prior.reference }; // double submit (AC-S3-11)

    const exists = (t: typeof customer | typeof location, id: number) => tx.select({ id: t.id }).from(t).where(eq(t.id, id)).get();
    if (!exists(customer, input.customerId) || !exists(location, input.pickupLocationId) || !exists(location, input.destinationLocationId)) throw notFound();
    const fields: Record<string, string[]> = {};
    if (input.pickupLocationId === input.destinationLocationId) fields.destinationLocationId = ["Destination must differ from pickup"];
    if (input.scheduledDelivery <= input.scheduledDeparture) fields.scheduledDelivery = ["Delivery time must be after departure"];
    if (Object.keys(fields).length) throw validation(fields);

    // Both a driver and a vehicle are needed to be Assigned; a lone one is ignored (assign later on the delivery page).
    const assign = input.driverId !== undefined && input.vehicleId !== undefined;
    const drv = assign ? freeDrivers(tx).find((r) => r.id === input.driverId) : undefined;
    const veh = assign ? freeVehicles(tx).find((r) => r.id === input.vehicleId) : undefined;
    if (assign && (!drv || !veh)) {
      throw validation({ ...(drv ? {} : { driverId: ["Driver is no longer available"] }), ...(veh ? {} : { vehicleId: ["Vehicle is no longer available"] }) });
    }

    let row;
    try {
      row = tx.insert(delivery).values({
        createToken: input.createToken, customerId: input.customerId, driverId: drv?.id ?? null, vehicleId: veh?.id ?? null,
        containerNumber: input.containerNumber, containerSize: input.containerSize, containerType: input.containerType,
        pickupLocationId: input.pickupLocationId, destinationLocationId: input.destinationLocationId,
        scheduledDepartureAt: input.scheduledDeparture, scheduledDeliveryAt: input.scheduledDelivery, instructions: input.instructions,
        status: drv ? "assigned" : "scheduled", createdAt: now, assignedAt: drv ? now : null,
      }).returning().get();
    } catch (e) {
      // The partial unique indexes are the double-booking backstop.
      if (isConstraint(e)) throw validation({ driverId: ["Driver or vehicle is no longer available"] });
      throw e;
    }
    const reference = `FOS-${String(row.id).padStart(6, "0")}`;
    tx.update(delivery).set({ reference }).where(eq(delivery.id, row.id)).run();
    recordEvent(tx, row.id, "created", now, "Delivery created");
    if (drv && veh) {
      recordEvent(tx, row.id, "assigned", now, `Driver assigned: ${drv.name} / ${veh.registration}`);
      notify(tx, { ...row, reference }, "assigned", now);
    }
    return { reference };
  });
}

export function getNewDeliveryOptions(now: number, target: Db = db): NewDeliveryOptions {
  tick(now, {}, target);
  const departure = now + 60 * 60_000;
  return {
    customers: target.select({ id: customer.id, name: customer.name }).from(customer).orderBy(asc(customer.name)).all(),
    drivers: freeDrivers(target).map((r) => ({ id: r.id, name: r.name })),
    vehicles: freeVehicles(target).map((r) => ({ id: r.id, label: `${r.registration} - ${r.make} ${r.model}` })),
    locations: target.select({ id: location.id, name: location.name }).from(location).orderBy(asc(location.name)).all(),
    defaults: { departure: toLocalInput(departure), delivery: toLocalInput(departure + DEFAULT_TRIP_MS) },
  };
}

/** Filters combine with AND; newest first; delayed/exception use the same definitions as the dashboard and detail page. */
export function listDeliveries(q: Partial<ListQuery>, now: number, target: Db = db): DeliveryList {
  tick(now, {}, target);
  const open = new Map(target.select().from(deliveryException).where(eq(deliveryException.status, "open")).all().map((e) => [e.deliveryId, e]));
  const names = <T extends { id: number }>(rows: T[], pick: (r: T) => string) => new Map(rows.map((r) => [r.id, pick(r)]));
  const customers = names(target.select().from(customer).all(), (r) => r.name);
  const drivers = names(target.select().from(driver).all(), (r) => r.name);
  const regs = names(target.select().from(vehicle).all(), (r) => r.registration);

  const all = target.select().from(delivery).where(q.status ? eq(delivery.status, q.status) : undefined).orderBy(desc(delivery.id)).all()
    .map((d) => ({ d, delayed: d.status !== "delivered" && isDelayed(d, estimateCompletion(d, open.get(d.id) ?? null, now), now), hasOpenException: open.has(d.id) }))
    .filter((r) => (!q.delayed || r.delayed) && (!q.exception || r.hasOpenException));

  const pageSize = PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(all.length / pageSize));
  const page = Math.min(Math.max(1, q.page ?? 1), pageCount);
  return {
    total: all.length, page, pageSize, pageCount,
    rows: all.slice((page - 1) * pageSize, page * pageSize).map(({ d, delayed, hasOpenException }) => ({
      reference: d.reference!, customer: customers.get(d.customerId) ?? "", status: d.status, statusLabel: STATUS_LABEL[d.status],
      driver: d.driverId ? drivers.get(d.driverId) ?? null : null, vehicleReg: d.vehicleId ? regs.get(d.vehicleId) ?? null : null,
      containerNumber: d.containerNumber, scheduledDeliveryLabel: formatDateTime(d.scheduledDeliveryAt), delayed, hasOpenException,
    })),
  };
}
