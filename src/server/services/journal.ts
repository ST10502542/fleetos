import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/server/db";
import { customer, deliveryEvent, deliveryException, driver, location, outboxMessage, type DeliveryRow } from "@/server/db/schema";
import { messagesFor, type Trigger } from "@/server/domain/messages";

type EventKind = typeof deliveryEvent.$inferInsert.kind;

/** The ONLY writer of timeline events (with notify). Deduped by key, so repeats are no-ops. */
export function recordEvent(tx: DbOrTx, deliveryId: number, kind: EventKind, at: number, label: string, dedupeKey = `${deliveryId}:${kind}`) {
  tx.insert(deliveryEvent).values({ deliveryId, at, kind, label, dedupeKey }).onConflictDoNothing().run();
}

/** Writes simulated email/WhatsApp rows to the outbox plus a timeline event each. Never does network I/O. */
export function notify(tx: DbOrTx, d: Pick<DeliveryRow, "id" | "reference" | "customerId" | "driverId" | "containerNumber" | "containerSize" | "containerType" | "pickupLocationId" | "destinationLocationId" | "scheduledDepartureAt" | "scheduledDeliveryAt">, trigger: Trigger, at: number) {
  const cust = tx.select().from(customer).where(eq(customer.id, d.customerId)).get();
  if (!cust || !d.reference) return;
  const drv = d.driverId ? tx.select().from(driver).where(eq(driver.id, d.driverId)).get() : undefined;
  const loc = (id: number) => tx.select().from(location).where(eq(location.id, id)).get()?.name ?? "";
  const exId = trigger.startsWith("exception-") ? Number(trigger.slice("exception-".length)) : null;
  const ex = exId ? tx.select().from(deliveryException).where(eq(deliveryException.id, exId)).get() : undefined;

  const msgs = messagesFor(trigger, {
    reference: d.reference,
    containerNumber: d.containerNumber,
    containerSize: d.containerSize,
    containerType: d.containerType,
    pickup: loc(d.pickupLocationId),
    destination: loc(d.destinationLocationId),
    scheduledDepartureAt: d.scheduledDepartureAt,
    scheduledDeliveryAt: d.scheduledDeliveryAt,
    customer: cust,
    driver: drv ?? null,
    at,
    exception: ex ? { type: ex.type, description: ex.description } : undefined,
  });
  for (const m of msgs) {
    const key = `${d.id}:${trigger}:${m.channel}:${m.recipientRole}`;
    const res = tx.insert(outboxMessage).values({ deliveryId: d.id, ...m, createdAt: at, dedupeKey: key }).onConflictDoNothing().run();
    if (res.changes) {
      recordEvent(tx, d.id, "notification", at, `${m.channel === "email" ? "Email" : "WhatsApp"} sent to ${m.recipientName}`, `notification:${key}`);
    }
  }
}
