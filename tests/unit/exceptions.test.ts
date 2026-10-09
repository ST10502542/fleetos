import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { delivery, deliveryEvent, deliveryException, outboxMessage } from "@/server/db/schema";
import { COLLECT_DWELL_MS } from "@/server/domain/sim-config";
import { AppError } from "@/server/errors";
import { seedDemo } from "@/server/seed/demo";
import { getDeliveryDetail, resolveException } from "@/server/services/deliveries";
import { raiseException } from "@/server/services/journal";
import { tick } from "@/server/services/simulation";
import { MIN, T0, freshDb } from "../helpers";

let d: Db;
beforeEach(() => {
  d = freshDb();
  seedDemo(T0, d);
});

const row = (id: number) => d.select().from(delivery).where(eq(delivery.id, id)).get()!;
const events = (id: number, kind: string) => d.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, id)).all().filter((e) => e.kind === kind);
const stuck = () => d.select().from(deliveryException).where(eq(deliveryException.status, "open")).get()!;

describe("resolveException", () => {
  it("resolves an open breakdown: status, resolvedAt, one event, motion resumes", () => {
    const ex = stuck();
    const before = row(ex.deliveryId);
    expect(resolveException({ exceptionId: ex.id }, T0, d)).toEqual({ resolved: true });
    expect(d.select().from(deliveryException).where(eq(deliveryException.id, ex.id)).get()).toMatchObject({ status: "resolved", resolvedAt: T0 });
    expect(events(ex.deliveryId, "exception_resolved")).toHaveLength(1);
    expect(row(ex.deliveryId).version).toBe(before.version); // no status/assignment change
    tick(T0 + 2 * MIN, { exceptions: false }, d);
    expect(row(ex.deliveryId).distanceKm).toBeGreaterThan(before.distanceKm);
  });

  it("resolving again is ok and writes nothing new", () => {
    const ex = stuck();
    resolveException({ exceptionId: ex.id }, T0, d);
    const outbox = d.select().from(outboxMessage).all().length;
    expect(resolveException({ exceptionId: ex.id }, T0 + MIN, d)).toEqual({ resolved: false });
    expect(events(ex.deliveryId, "exception_resolved")).toHaveLength(1);
    expect(d.select().from(outboxMessage).all().length).toBe(outbox);
  });

  it("unknown id is NOT_FOUND", () => {
    expect(() => resolveException({ exceptionId: 99999 }, T0, d)).toThrow(AppError);
  });

  it("failed_collection: resolving restarts the collect dwell, then the container is collected", () => {
    const run = d.select().from(delivery).where(eq(delivery.status, "in_transit")).all().find((r) => r.id !== stuck().deliveryId)!;
    // put it mid-collection, then fail the collection by hand
    d.update(delivery).set({ phase: "collecting", phaseUntil: T0 + 3 * MIN, simCursorAt: T0 }).where(eq(delivery.id, run.id)).run();
    const cur = row(run.id);
    const ex = raiseException(d, cur, "failed_collection", "Container not released by terminal", T0);
    resolveException({ exceptionId: ex.id }, T0, d);
    expect(row(run.id).phaseUntil).toBe(T0 + COLLECT_DWELL_MS);
    tick(T0 + COLLECT_DWELL_MS + 1, { exceptions: false }, d);
    expect(events(run.id, "collected")).toHaveLength(1);
  });

  it("raise writes a customer email and timeline events, exposed with the raw type in the detail DTO", () => {
    const ex = stuck();
    const detail = getDeliveryDetail(row(ex.deliveryId).reference!, T0, d)!;
    expect(detail.exceptions[0].type).toBe(ex.type);
    expect(events(ex.deliveryId, "exception_raised")).toHaveLength(1);
    expect(d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, ex.deliveryId)).all().some((m) => m.channel === "email" && m.subject?.startsWith("Delay notice"))).toBe(true);
    const notes = detail.timeline.filter((t) => t.kind === "notification");
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) expect(n.channel).toBe(n.label.startsWith("Email") ? "email" : "whatsapp");
    expect(detail.timeline.filter((t) => t.kind !== "notification").every((t) => t.channel === null)).toBe(true);
    resolveException({ exceptionId: ex.id }, T0, d);
    const after = getDeliveryDetail(row(ex.deliveryId).reference!, T0, d)!;
    expect(after.exceptions[0]).toMatchObject({ status: "resolved", resolvedLabel: "08:00" });
  });
});
