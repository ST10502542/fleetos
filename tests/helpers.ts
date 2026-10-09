import { createDb, runMigrations, type Db } from "@/server/db";
import { delivery, deliveryEvent, deliveryException, outboxMessage } from "@/server/db/schema";

export const T0 = Date.UTC(2026, 9, 9, 6, 0, 0); // 08:00 SAST
export const MIN = 60_000;

export function freshDb(): Db {
  const d = createDb(":memory:");
  runMigrations(d);
  return d;
}

/** Everything a tick can write, for equality checks. */
export const snapshot = (d: Db) => ({
  deliveries: d.select().from(delivery).orderBy(delivery.id).all(),
  events: d.select().from(deliveryEvent).orderBy(deliveryEvent.id).all(),
  exceptions: d.select().from(deliveryException).orderBy(deliveryException.id).all(),
  outbox: d.select().from(outboxMessage).orderBy(outboxMessage.id).all(),
});
