import { eq, sql } from "drizzle-orm";
import { db as defaultDb, type Db } from "@/server/db";
import { customer, delivery, deliveryEvent, deliveryException, driver, location, outboxMessage, vehicle } from "@/server/db/schema";
import { rngFor } from "@/server/domain/rng";
import { COLLECT_DWELL_MS } from "@/server/domain/sim-config";
import { localDayKey, parseLocalDateTime } from "@/server/domain/time";
import { recordEvent, notify, raiseException } from "@/server/services/journal";
import { advance, dispatch } from "@/server/services/simulation";
import { CONTAINER_PREFIXES, CUSTOMERS, DRIVERS, INSTRUCTIONS, LOCATIONS, REGISTRATIONS, SEED_KEY, VEHICLE_MODELS } from "./data";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const N_DELIVERED = 22;

type NewDelivery = typeof delivery.$inferInsert;

/** Deterministic for a given `now`. Wipes ALL data first (the whole DB is demo data). */
export function seedDemo(now: number, target: Db = defaultDb): Record<string, number> {
  const rnd = rngFor(SEED_KEY);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const between = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

  return target.transaction((tx) => {
    for (const t of [outboxMessage, deliveryEvent, deliveryException, delivery, vehicle, driver, customer, location]) tx.delete(t).run();
    tx.run(sql`DELETE FROM sqlite_sequence`);

    const locs = LOCATIONS.map((l) => tx.insert(location).values({ ...l }).returning().get());
    const origins = locs.filter((l) => l.kind !== "site");
    const customers = CUSTOMERS.map(([name, first, slug], i) =>
      tx.insert(customer).values({ name, contactName: first, email: `${first.toLowerCase()}@${slug}.example.com`, phone: `+27 00 555 01${String(i + 1).padStart(2, "0")}` }).returning().get());
    const drivers = DRIVERS.map((name, i) => tx.insert(driver).values({ name, phone: `+27 00 555 02${String(i + 1).padStart(2, "0")}` }).returning().get());
    const depots = locs.filter((l) => l.code === "BAY" || l.code === "CDP");
    const vehicles = REGISTRATIONS.map((registration, i) => {
      const [make, model] = VEHICLE_MODELS[i % VEHICLE_MODELS.length];
      return tx.insert(vehicle).values({ registration, make, model, inMaintenance: i === REGISTRATIONS.length - 1, depotLocationId: depots[i % 2].id }).returning().get();
    });
    const usable = vehicles.filter((v) => !v.inMaintenance);

    const baseRow = (): Pick<NewDelivery, "customerId" | "containerNumber" | "containerSize" | "containerType" | "pickupLocationId" | "destinationLocationId" | "instructions"> => {
      const pickup = pick(origins);
      return {
        customerId: pick(customers).id,
        containerNumber: `${pick(CONTAINER_PREFIXES)}${String(between(0, 9_999_999)).padStart(7, "0")}`,
        containerSize: pick(["20ft", "40ft"] as const),
        containerType: pick(["dry", "dry", "reefer", "open_top"] as const),
        pickupLocationId: pickup.id,
        destinationLocationId: pick(locs.filter((l) => l.id !== pickup.id)).id,
        instructions: pick(INSTRUCTIONS),
      };
    };

    const insert = (v: NewDelivery) => {
      const row = tx.insert(delivery).values(v).returning().get();
      const reference = `FOS-${String(row.id).padStart(6, "0")}`;
      tx.update(delivery).set({ reference }).where(eq(delivery.id, row.id)).run();
      return { ...row, reference };
    };
    const assignedLabel = (di: number, vi: number) => `Driver assigned: ${drivers[di].name} / ${usable[vi].registration}`;

    // 22 Delivered, hour-scale timelines over the last 3 local days.
    for (let j = 0; j < N_DELIVERED; j++) {
      const dayStart = parseLocalDateTime(`${localDayKey(now - (1 + (j % 3)) * DAY)}T00:00`);
      const assignedAt = dayStart + 5 * HOUR + (Math.floor(j / 3) % 6) * HOUR + between(0, 3) * 10 * MIN;
      const departedAt = assignedAt + between(20, 40) * MIN;
      const arrivedPickupAt = departedAt + between(60, 90) * MIN;
      const collectedAt = arrivedPickupAt + between(20, 40) * MIN;
      const arrivedAt = collectedAt + between(80, 120) * MIN;
      const deliveredAt = arrivedAt + between(10, 30) * MIN;
      const late = j % 7 === 3; // j = 3, 10, 17 (N_LATE = 3)
      const di = j % drivers.length;
      const vi = j % usable.length;
      const d = insert({
        ...baseRow(),
        driverId: drivers[di].id,
        vehicleId: usable[vi].id,
        scheduledDepartureAt: assignedAt + 15 * MIN,
        scheduledDeliveryAt: late ? deliveredAt - between(10, 50) * MIN : deliveredAt + between(15, 60) * MIN,
        status: "delivered",
        version: 5,
        createdAt: assignedAt - between(30, 120) * MIN,
        assignedAt, dispatchedAt: departedAt, arrivedAt, deliveredAt,
      });
      recordEvent(tx, d.id, "created", d.createdAt, "Delivery created");
      recordEvent(tx, d.id, "assigned", assignedAt, assignedLabel(di, vi));
      notify(tx, d, "assigned", assignedAt);
      recordEvent(tx, d.id, "departed", departedAt, "Vehicle departed");
      notify(tx, d, "departed", departedAt);
      recordEvent(tx, d.id, "arrived_pickup", arrivedPickupAt, "Arrived at collection point");
      recordEvent(tx, d.id, "collected", collectedAt, "Container collected");
      recordEvent(tx, d.id, "arrived_destination", arrivedAt, "Arrived at destination");
      notify(tx, d, "arrived", arrivedAt);
      recordEvent(tx, d.id, "delivered", deliveredAt, "Delivery completed");
      notify(tx, d, "delivered", deliveredAt);
    }

    // 8 Scheduled: 7 in the future, 1 already 40 min past its departure (Delayed).
    const offsets = [30 * MIN, 60 * MIN, 90 * MIN, 2 * HOUR, 3 * HOUR, 4.5 * HOUR, 6 * HOUR, -40 * MIN];
    offsets.forEach((off, i) => {
      const dep = now + off;
      const d = insert({
        ...baseRow(), driverId: null, vehicleId: null,
        scheduledDepartureAt: dep, scheduledDeliveryAt: dep + between(20, 60) * MIN,
        status: "scheduled", createdAt: now - (20 + i * 5) * MIN,
      });
      recordEvent(tx, d.id, "created", d.createdAt, "Delivery created");
    });

    // 3 Assigned, departing in 3, 6, 9 minutes. Driver/vehicle indexes 0-2 are reserved for these.
    [3, 6, 9].forEach((min, i) => {
      const dep = now + min * MIN;
      const assignedAt = now - (i + 1) * MIN;
      const d = insert({
        ...baseRow(), driverId: drivers[i].id, vehicleId: usable[i].id,
        scheduledDepartureAt: dep, scheduledDeliveryAt: dep + 20 * MIN,
        status: "assigned", createdAt: assignedAt - MIN, assignedAt,
      });
      recordEvent(tx, d.id, "created", d.createdAt, "Delivery created");
      recordEvent(tx, d.id, "assigned", assignedAt, assignedLabel(i, i));
      notify(tx, d, "assigned", assignedAt);
    });

    // 7 staged for live: 6 In Transit + 1 Arrived, driver/vehicle indexes 3-9. Inserted as assigned, then run through the real simulation.
    const LIVE_PLANNED_MS = 8 * MIN;
    const staged = [1, 2, 3, 4, 5, 6, (8 * MIN + COLLECT_DWELL_MS + 30_000) / MIN]; // minutes before now each was dispatched
    staged.forEach((ago, i) => {
      const dispatchedAt = now - ago * MIN;
      const assignedAt = dispatchedAt - 5 * MIN;
      const d = insert({
        ...baseRow(), driverId: drivers[3 + i].id, vehicleId: usable[3 + i].id,
        scheduledDepartureAt: dispatchedAt, scheduledDeliveryAt: dispatchedAt + 20 * MIN,
        status: "assigned", createdAt: assignedAt - MIN, assignedAt,
      });
      recordEvent(tx, d.id, "created", d.createdAt, "Delivery created");
      recordEvent(tx, d.id, "assigned", assignedAt, assignedLabel(3 + i, 3 + i));
      notify(tx, d, "assigned", assignedAt);
      dispatch(tx, d.id, dispatchedAt, dispatchedAt, { plannedMovingMs: LIVE_PLANNED_MS });
      if (ago === 6) {
        // Open breakdown 2 min ago; the truck stays put from then on.
        advance(tx, d.id, now - 2 * MIN, { exceptions: false });
        raiseException(tx, tx.select().from(delivery).where(eq(delivery.id, d.id)).get()!, "breakdown", "Air pressure warning, driver stopped on the hard shoulder", now - 2 * MIN);
      }
      advance(tx, d.id, now, { exceptions: false });
    });

    const counts = Object.fromEntries(
      tx.select({ status: delivery.status, n: sql<number>`count(*)` }).from(delivery).groupBy(delivery.status).all().map((r) => [r.status, r.n]),
    );
    return counts;
  });
}
