import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, type Db, type DbOrTx } from "@/server/db";
import { customer, delivery, deliveryException, driver, location, vehicle } from "@/server/db/schema";
import { buildRoute, pointAlong, type LngLat } from "@/server/domain/geo";
import { rngFor } from "@/server/domain/rng";
import {
  CHECK_MS, COLLECT_DWELL_MS, EXCEPTION_CHANCE, EXCEPTION_TYPE_WEIGHTS, FAILED_COLLECTION_CHANCE, GENERATED_DEADLINE_MS, HOLD_TYPES,
  KEEP_ALIVE_MAX_NEW_PER_TICK, KEEP_ALIVE_MIN, MAX_OPEN_HOLDS, PLANNED_MOVING_MAX_MS, PLANNED_MOVING_MIN_MS, TRAFFIC_SPEED_FACTOR, UNLOAD_DWELL_MS,
} from "@/server/domain/sim-config";
import { ACTIVE_STATUSES, type ExceptionType } from "@/server/domain/status";
import { conflict } from "@/server/errors";
import { CONTAINER_PREFIXES, INSTRUCTIONS } from "@/server/seed/data";
import { closeException, notify, raiseException, recordEvent } from "./journal";

export type TickOpts = { exceptions?: boolean };

const DESCRIPTIONS = {
  breakdown: ["Air pressure warning, driver stopped on the hard shoulder", "Tyre blowout on trailer"],
  traffic: ["Accident on the N3 causing slow traffic", "Stop-and-go roadworks near Van Reenen's Pass"],
  customs_hold: ["Container flagged for SARS customs inspection"],
};
const FAILED_COLLECTION_DESCRIPTIONS = ["Container not released by terminal", "Collection slot missed, awaiting new slot"];
const isHold = (t: ExceptionType) => (HOLD_TYPES as readonly string[]).includes(t);

const getDelivery = (tx: DbOrTx, id: number) => tx.select().from(delivery).where(eq(delivery.id, id)).get()!;
const openException = (tx: DbOrTx, deliveryId: number) =>
  tx.select().from(deliveryException).where(and(eq(deliveryException.deliveryId, deliveryId), eq(deliveryException.status, "open"))).get();
const allOpen = (tx: DbOrTx) => tx.select().from(deliveryException).where(eq(deliveryException.status, "open")).all();
const openHoldCount = (tx: DbOrTx) => allOpen(tx).filter((e) => isHold(e.type)).length;

/** Runs the whole simulation up to `now` in ONE transaction. A repeated or older `now` changes nothing. */
export function tick(now: number, opts: TickOpts = {}, target: DbOrTx = db): void {
  (target as Db).transaction((tx) => {
    // 1. Auto-dispatch assigned deliveries whose departure time has passed.
    const assigned = tx.select().from(delivery).where(eq(delivery.status, "assigned")).orderBy(asc(delivery.scheduledDepartureAt), asc(delivery.id)).all();
    for (const d of assigned) {
      const at = Math.max(d.scheduledDepartureAt, d.assignedAt ?? 0);
      if (at <= now) dispatch(tx, d.id, at, now, opts);
    }
    // 2. Advance everything on the road.
    for (const d of tx.select({ id: delivery.id }).from(delivery).where(inArray(delivery.status, ["in_transit", "arrived"])).orderBy(asc(delivery.id)).all()) advance(tx, d.id, now, opts);
    // 3. Keep-alive, at `now` only (never retroactive).
    keepAlive(tx, now, opts);
  }, { behavior: "immediate" }); // take the write lock up front: a deferred read-then-write fails with SQLITE_BUSY when another process (dev + e2e, seed) writes first
}

function movingCount(tx: DbOrTx): number {
  const held = new Set(allOpen(tx).filter((e) => isHold(e.type)).map((e) => e.deliveryId));
  return tx.select({ id: delivery.id }).from(delivery).where(eq(delivery.status, "in_transit")).all().filter((r) => !held.has(r.id)).length;
}

function keepAlive(tx: DbOrTx, now: number, opts: TickOpts) {
  let generated = 0;
  while (movingCount(tx) < KEEP_ALIVE_MIN) {
    const next = tx.select({ id: delivery.id }).from(delivery).where(eq(delivery.status, "assigned")).orderBy(asc(delivery.scheduledDepartureAt), asc(delivery.id)).get();
    if (next) {
      dispatch(tx, next.id, now, now, opts);
      continue;
    }
    if (generated >= KEEP_ALIVE_MAX_NEW_PER_TICK) break;
    const id = generateAssigned(tx, now);
    if (id === null) break; // no free driver or vehicle: stop quietly
    generated++;
    dispatch(tx, id, now, now, opts);
  }
}

function generateAssigned(tx: DbOrTx, now: number): number | null {
  const active = tx.select({ d: delivery.driverId, v: delivery.vehicleId }).from(delivery).where(inArray(delivery.status, ACTIVE_STATUSES)).all();
  const busyD = new Set(active.map((r) => r.d));
  const busyV = new Set(active.map((r) => r.v));
  const drv = tx.select().from(driver).orderBy(asc(driver.id)).all().find((r) => !busyD.has(r.id));
  const veh = tx.select().from(vehicle).where(eq(vehicle.inMaintenance, false)).orderBy(asc(vehicle.id)).all().find((r) => !busyV.has(r.id));
  const customers = tx.select().from(customer).orderBy(asc(customer.id)).all();
  const locs = tx.select().from(location).orderBy(asc(location.id)).all();
  if (!drv || !veh || !customers.length || locs.length < 2) return null;

  const count = tx.select({ n: sql<number>`count(*)` }).from(delivery).get()!.n;
  const rnd = rngFor(`gen:${count}`);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const pickup = pick(locs.filter((l) => l.kind !== "site"));
  const row = tx.insert(delivery).values({
    customerId: pick(customers).id,
    driverId: drv.id,
    vehicleId: veh.id,
    containerNumber: `${pick(CONTAINER_PREFIXES)}${String(Math.floor(rnd() * 10_000_000)).padStart(7, "0")}`,
    containerSize: pick(["20ft", "40ft"] as const),
    containerType: pick(["dry", "dry", "reefer", "open_top"] as const),
    pickupLocationId: pickup.id,
    destinationLocationId: pick(locs.filter((l) => l.id !== pickup.id)).id,
    instructions: pick(INSTRUCTIONS),
    scheduledDepartureAt: now,
    scheduledDeliveryAt: now + GENERATED_DEADLINE_MS,
    status: "assigned",
    createdAt: now,
    assignedAt: now,
  }).returning().get();
  tx.update(delivery).set({ reference: `FOS-${String(row.id).padStart(6, "0")}` }).where(eq(delivery.id, row.id)).run();
  recordEvent(tx, row.id, "created", now, "Delivery created");
  recordEvent(tx, row.id, "assigned", now, `Driver assigned: ${drv.name} / ${veh.registration}`);
  notify(tx, getDelivery(tx, row.id), "assigned", now);
  return row.id;
}

/** assigned -> in_transit at `at`, then simulates up to `now`. `plannedMovingMs` is a seed-only override. */
export function dispatch(tx: DbOrTx, id: number, at: number, now: number = at, opts: TickOpts & { plannedMovingMs?: number } = {}) {
  const d = getDelivery(tx, id);
  if (d.status !== "assigned" || d.vehicleId === null) throw conflict("This delivery was updated, refresh");
  const veh = tx.select().from(vehicle).where(eq(vehicle.id, d.vehicleId)).get()!;
  const loc = (lid: number) => tx.select().from(location).where(eq(location.id, lid)).get()!;
  const { route, legKm } = buildRoute([loc(veh.depotLocationId), loc(d.pickupLocationId), loc(d.destinationLocationId)]);
  const atPickup = legKm[0] === 0;
  const plannedMovingMs = opts.plannedMovingMs ?? Math.round(PLANNED_MOVING_MIN_MS + rngFor(`dur:${id}`)() * (PLANNED_MOVING_MAX_MS - PLANNED_MOVING_MIN_MS));
  const res = tx.update(delivery).set({
    status: "in_transit", version: d.version + 1, dispatchedAt: at, route: JSON.stringify(route), routeKm: legKm[0] + legKm[1], pickupKm: legKm[0], plannedMovingMs,
    distanceKm: 0, phase: atPickup ? "collecting" : "to_pickup", phaseUntil: atPickup ? at + COLLECT_DWELL_MS : null,
    lng: route[0][0], lat: route[0][1], simCursorAt: at, nextCheckAt: at + CHECK_MS, checkIndex: 0,
  }).where(and(eq(delivery.id, id), eq(delivery.version, d.version), eq(delivery.status, "assigned"))).run();
  if (!res.changes) throw conflict("This delivery was updated, refresh");
  recordEvent(tx, id, "departed", at, "Vehicle departed");
  notify(tx, getDelivery(tx, id), "departed", at);
  if (atPickup) recordEvent(tx, id, "arrived_pickup", at, "Arrived at collection point");
  advance(tx, id, now, opts);
}

/** Simulates one delivery forward to `until`, event by event, so catch-up after idle time is exact and bounded. */
export function advance(tx: DbOrTx, id: number, until: number, opts: TickOpts = {}) {
  const s = getDelivery(tx, id);
  if ((s.status !== "in_transit" && s.status !== "arrived") || s.simCursorAt === null || until <= s.simCursorAt) return;
  const route = JSON.parse(s.route!) as LngLat[];
  const routeKm = s.routeKm!;
  const rollExceptions = opts.exceptions !== false;
  let cursor = s.simCursorAt;

  const save = () => {
    tx.update(delivery).set({
      status: s.status, version: s.version, phase: s.phase, phaseUntil: s.phaseUntil, distanceKm: s.distanceKm, arrivedAt: s.arrivedAt,
      nextCheckAt: s.nextCheckAt, checkIndex: s.checkIndex, lng: s.lng, lat: s.lat, simCursorAt: cursor,
    }).where(eq(delivery.id, id)).run();
  };

  // Every pass crosses a check, phase or dwell boundary or ends the loop, so a trip is ~20 passes however long we were idle. The cap is a safety net.
  for (let guard = 0; cursor < until && guard < 500; guard++) {
    const ex = openException(tx, id);

    if (s.status === "arrived") {
      if (s.phaseUntil! <= until) {
        cursor = s.phaseUntil!;
        save();
        deliver(tx, id, cursor);
        return;
      }
      cursor = until;
    } else if (s.phase === "collecting") {
      if (ex?.type === "failed_collection") cursor = until;
      else if (s.phaseUntil! <= until) {
        cursor = Math.max(cursor, s.phaseUntil!);
        recordEvent(tx, id, "collected", cursor, "Container collected");
        s.phase = "to_destination";
        s.nextCheckAt = cursor + CHECK_MS;
      } else cursor = until;
    } else if (ex?.type === "breakdown" || ex?.type === "customs_hold") {
      cursor = until; // stopped until the dispatcher resolves it
    } else {
      if (s.nextCheckAt! <= cursor) s.nextCheckAt = cursor + CHECK_MS;
      const speed = (routeKm / s.plannedMovingMs!) * (ex?.type === "traffic" ? TRAFFIC_SPEED_FACTOR : 1);
      const target = s.phase === "to_pickup" ? s.pickupKm! : routeKm;
      const left = target - s.distanceKm;
      const tFinish = left <= 0 || speed <= 0 ? cursor : cursor + Math.ceil(left / speed); // whole ms keeps the integer columns integer
      const t = Math.min(until, s.nextCheckAt!, tFinish);
      const reached = t === tFinish;
      s.distanceKm = reached ? target : Math.min(target, s.distanceKm + speed * (t - cursor));
      [s.lng, s.lat] = pointAlong(route, s.distanceKm);
      cursor = t;

      if (reached && s.phase === "to_pickup") {
        recordEvent(tx, id, "arrived_pickup", t, "Arrived at collection point");
        s.phase = "collecting";
        s.phaseUntil = t + COLLECT_DWELL_MS;
        const r = rngFor(`fc:${id}`);
        if (rollExceptions && !ex && r() < FAILED_COLLECTION_CHANCE && openHoldCount(tx) < MAX_OPEN_HOLDS) {
          raiseException(tx, s, "failed_collection", FAILED_COLLECTION_DESCRIPTIONS[Math.floor(r() * FAILED_COLLECTION_DESCRIPTIONS.length)], t);
        }
      } else if (reached) {
        if (ex?.type === "traffic") closeException(tx, s, ex, t); // OQ-3
        s.status = "arrived";
        s.version += 1;
        s.arrivedAt = t;
        s.phase = null;
        s.phaseUntil = t + UNLOAD_DWELL_MS;
        recordEvent(tx, id, "arrived_destination", t, "Arrived at destination");
        notify(tx, s, "arrived", t);
      } else if (t === s.nextCheckAt) {
        if (rollExceptions && !ex) {
          const r = rngFor(`check:${id}:${s.checkIndex}`);
          if (r() < EXCEPTION_CHANCE) {
            const roll = r();
            let acc = 0;
            let type = (EXCEPTION_TYPE_WEIGHTS.find(([, w]) => roll < (acc += w)) ?? EXCEPTION_TYPE_WEIGHTS[2])[0] as keyof typeof DESCRIPTIONS;
            if (type !== "traffic" && openHoldCount(tx) >= MAX_OPEN_HOLDS) type = "traffic"; // OQ-2
            const list = DESCRIPTIONS[type];
            raiseException(tx, s, type, list[Math.floor(r() * list.length)], t);
          }
        }
        s.checkIndex += 1;
        s.nextCheckAt = t + CHECK_MS;
      }
    }
  }
  save();
}

/** arrived -> delivered at `at`. Driver and vehicle free up implicitly (free = not on an active delivery). */
export function deliver(tx: DbOrTx, id: number, at: number) {
  const d = getDelivery(tx, id);
  if (d.status !== "arrived") throw conflict("This delivery was updated, refresh");
  const res = tx.update(delivery).set({ status: "delivered", deliveredAt: at, phase: null, phaseUntil: null, version: d.version + 1 })
    .where(and(eq(delivery.id, id), eq(delivery.version, d.version), eq(delivery.status, "arrived"))).run();
  if (!res.changes) throw conflict("This delivery was updated, refresh");
  recordEvent(tx, id, "delivered", at, "Delivery completed");
  notify(tx, getDelivery(tx, id), "delivered", at);
}
