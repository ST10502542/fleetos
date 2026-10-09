import { and, desc, eq } from "drizzle-orm";
import { db, type Db } from "@/server/db";
import { delivery, outboxMessage } from "@/server/db/schema";
import { formatWhen } from "@/server/domain/time";
import type { OutboxItem } from "@/server/dto";
import { tick } from "./simulation";

export const OUTBOX_LIMIT = 200;
export type OutboxQuery = { channel?: "email" | "whatsapp"; role?: "customer" | "driver"; reference?: string };

/** Newest 200 messages matching the filters (AND). Unknown reference -> empty list. */
export function listOutbox(q: OutboxQuery, now: number, target: Db = db): OutboxItem[] {
  tick(now, {}, target);
  const where = and(
    q.channel ? eq(outboxMessage.channel, q.channel) : undefined,
    q.role ? eq(outboxMessage.recipientRole, q.role) : undefined,
    q.reference ? eq(delivery.reference, q.reference.toUpperCase()) : undefined,
  );
  return target.select({ m: outboxMessage, reference: delivery.reference }).from(outboxMessage)
    .innerJoin(delivery, eq(delivery.id, outboxMessage.deliveryId)).where(where)
    .orderBy(desc(outboxMessage.createdAt), desc(outboxMessage.id)).limit(OUTBOX_LIMIT).all()
    .map(({ m, reference }) => ({
      id: m.id, channel: m.channel, channelLabel: m.channel === "email" ? "Email" : "WhatsApp",
      recipientRole: m.recipientRole, roleLabel: m.recipientRole === "customer" ? "Customer" : "Driver",
      recipientName: m.recipientName, recipientAddress: m.recipientAddress, subject: m.subject, body: m.body,
      reference: reference as string, createdLabel: formatWhen(m.createdAt, now),
    }));
}
