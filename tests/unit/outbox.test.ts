import { describe, expect, it } from "vitest";
import { delivery, outboxMessage } from "@/server/db/schema";
import { seedDemo } from "@/server/seed/demo";
import { listOutbox, OUTBOX_LIMIT } from "@/server/services/outbox";
import { freshDb, T0 } from "../helpers";

const d = freshDb();
seedDemo(T0, d);
const all = listOutbox({}, T0, d);

describe("listOutbox", () => {
  it("is newest first with raw enums beside labels", () => {
    expect(all.length).toBeGreaterThan(10);
    const rows = d.select().from(outboxMessage).all();
    const at = new Map(rows.map((r) => [r.id, r.createdAt]));
    for (let i = 1; i < all.length; i++) expect(at.get(all[i - 1].id)!).toBeGreaterThanOrEqual(at.get(all[i].id)!);
    const wa = all.find((m) => m.channel === "whatsapp")!;
    expect(wa).toMatchObject({ channelLabel: "WhatsApp", roleLabel: wa.recipientRole === "driver" ? "Driver" : "Customer" });
    expect(all.find((m) => m.channel === "email")).toMatchObject({ channelLabel: "Email", recipientRole: "customer", roleLabel: "Customer" });
  });

  it("filters by channel, role and reference (ANDed); unknown reference is empty", () => {
    expect(listOutbox({ channel: "email" }, T0, d).every((m) => m.channel === "email")).toBe(true);
    expect(listOutbox({ role: "driver" }, T0, d).every((m) => m.recipientRole === "driver")).toBe(true);
    const ref = all[0].reference;
    const one = listOutbox({ reference: ref }, T0, d);
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((m) => m.reference === ref)).toBe(true);
    expect(listOutbox({ reference: ref.toLowerCase() }, T0, d)).toEqual(one); // case-insensitive
    expect(listOutbox({ reference: ref, channel: "email", role: "driver" }, T0, d)).toEqual([]);
    expect(listOutbox({ reference: "FOS-999999" }, T0, d)).toEqual([]);
    // reference is a bound parameter: SQL-ish / LIKE-wildcard input matches nothing
    for (const r of ["' or 1=1 --", "%", "FOS-%", `${ref}' --`]) expect(listOutbox({ reference: r }, T0, d)).toEqual([]);
  });

  it("caps at 200", () => {
    const first = d.select().from(outboxMessage).limit(1).get()!;
    const del = d.select().from(delivery).get()!;
    for (let i = 0; i < 210; i++)
      d.insert(outboxMessage).values({ ...first, id: undefined, deliveryId: del.id, dedupeKey: `x:${i}`, createdAt: T0 + i }).run();
    expect(listOutbox({}, T0, d)).toHaveLength(OUTBOX_LIMIT);
  });
});
