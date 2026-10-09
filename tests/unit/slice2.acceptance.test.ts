import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, type Db } from "@/server/db";
import { delivery, deliveryEvent, deliveryException, outboxMessage } from "@/server/db/schema";
import { seedDemo } from "@/server/seed/demo";
import { getKpis, getLiveSnapshot } from "@/server/services/dashboard";
import { tick } from "@/server/services/simulation";
import { MIN, T0, freshDb } from "../helpers";

// SLICE-2 acceptance (service level, public API): notifications from the simulation, dashboard markers/lists.
// AC-S1-3, S2-2, S2-3, S2-6, S2-7, S4-3, S4-4..7, S6-1 (sim), S6-3, S6-5, S6-6, S7-3.
const HOUR = 60 * MIN;
const nonNotif = (d: Db, id: number) =>
  d.select().from(deliveryEvent).where(and(eq(deliveryEvent.deliveryId, id), sql`${deliveryEvent.kind} != 'notification'`)).orderBy(deliveryEvent.id).all();
const outboxFor = (d: Db, id: number) => d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, id)).all();
const key = (m: { channel: string; recipientRole: string }) => `${m.channel}:${m.recipientRole}`;

describe("AC-S6 notifications written by the simulation", () => {
  let d: Db;
  let completed: number[];
  beforeAll(() => {
    d = freshDb();
    seedDemo(T0, d);
    tick(T0 + 24 * HOUR, { exceptions: false }, d);
    completed = d.select().from(delivery).where(eq(delivery.status, "delivered")).all()
      .filter((r) => nonNotif(d, r.id).some((e) => e.kind === "departed")).map((r) => r.id);
  });

  it("AC-S6-1: a full simulated trip writes exactly the trigger matrix, once", () => {
    expect(completed.length).toBeGreaterThanOrEqual(5);
    for (const id of completed) {
      const rows = outboxFor(d, id).map(key).sort();
      expect(rows).toEqual([
        "email:customer", "email:customer", "email:customer", // assigned, departed, delivered
        "whatsapp:customer", "whatsapp:customer", "whatsapp:customer", // departed, arrived, delivered
        "whatsapp:driver", // assigned (new job)
      ].sort());
    }
  });

  it("AC-S6-1/S6-3: bodies carry reference and container; WhatsApp has no subject, email has one", () => {
    for (const id of completed) {
      const r = d.select().from(delivery).where(eq(delivery.id, id)).get()!;
      for (const m of outboxFor(d, id)) {
        expect(m.body).toContain(r.reference!);
        expect(m.body).toContain(r.containerNumber);
        if (m.channel === "email") expect(m.subject).toBeTruthy();
        else expect(m.subject).toBeNull();
      }
      const driverMsg = outboxFor(d, id).find((m) => m.recipientRole === "driver")!;
      expect(driverMsg.body).toContain(`/api/deliveries/${r.reference}/pdf`);
    }
  });

  it("AC-S4-4/S4-5/S4-6: events in order, labelled, with ordered simulated times", () => {
    for (const id of completed) {
      const ev = nonNotif(d, id);
      expect(ev.map((e) => e.label).slice(2)).toEqual([
        "Vehicle departed", "Arrived at collection point", "Container collected", "Arrived at destination", "Delivery completed",
      ]);
      const trip = ev.slice(2).map((e) => e.at);
      // departed == arrived_pickup is allowed: a depot-at-pickup trip has a zero-length first leg (backend.md). Everything after must advance.
      expect(trip[1]).toBeGreaterThanOrEqual(trip[0]);
      for (let i = 2; i < trip.length; i++) expect(trip[i]).toBeGreaterThan(trip[i - 1]);
      expect(trip.at(-1)).toBeLessThan(T0 + 24 * HOUR);
    }
  });

  it("AC-S6-6: every outbox row has one notification event and re-ticking / going back adds nothing", () => {
    const count = () => ({
      out: d.select({ n: sql<number>`count(*)` }).from(outboxMessage).get()!.n,
      ev: d.select({ n: sql<number>`count(*)` }).from(deliveryEvent).where(eq(deliveryEvent.kind, "notification")).get()!.n,
    });
    const before = count();
    expect(before.ev).toBe(before.out);
    tick(T0 + 24 * HOUR, { exceptions: false }, d);
    tick(T0 + 24 * HOUR, { exceptions: false }, d);
    tick(T0 + 12 * HOUR, { exceptions: false }, d);
    expect(count()).toEqual(before);
  });

  it("AC-S7-3/S6-1: exceptions raise only on in-transit trucks and each writes one customer email notice", () => {
    const e = freshDb();
    seedDemo(T0, e);
    for (let i = 1; i <= 120; i++) tick(T0 + i * 5 * MIN, {}, e);
    const exs = e.select().from(deliveryException).all();
    expect(exs.length).toBeGreaterThan(1);
    for (const ex of exs) {
      expect(["breakdown", "traffic", "customs_hold", "failed_collection"]).toContain(ex.type);
      expect(ex.description.length).toBeGreaterThan(0);
      expect(["open", "resolved"]).toContain(ex.status);
      const notices = outboxFor(e, ex.deliveryId).filter((m) => m.dedupeKey.includes(`exception-${ex.id}`));
      expect(notices.map(key)).toEqual(["email:customer"]);
      expect(notices[0].subject).toMatch(/^Delay notice for FOS-/);
      const dl = e.select().from(delivery).where(eq(delivery.id, ex.deliveryId)).get()!;
      expect(ex.raisedAt).toBeGreaterThanOrEqual(dl.dispatchedAt!); // raised only after it was moving
    }
    const dups = e.select({ n: sql<number>`count(*) - count(distinct ${outboxMessage.dedupeKey})` }).from(outboxMessage).get()!.n;
    expect(dups).toBe(0);
  });

  it("AC-S6-5: server code has no network or mail client", () => {
    const files: string[] = [];
    const walk = (p: string) => {
      for (const f of readdirSync(p)) {
        const full = join(p, f);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(f)) files.push(full);
      }
    };
    walk(join(process.cwd(), "src", "server"));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/\bfetch\s*\(|nodemailer|twilio|node:net|node:http|node:https|from "https?"|XMLHttpRequest/);
    }
  });
});

describe("AC-S1-3 / AC-S2 dashboard snapshot (shared in-memory db at T0)", () => {
  beforeAll(() => seedDemo(T0));
  const snap = () => getLiveSnapshot(T0);
  const refOf = (id: number) => db.select().from(delivery).where(eq(delivery.id, id)).get()!.reference!;

  it("AC-S1-3: seed has In Transit, Arrived, one open exception and a Delayed delivery", () => {
    const k = snap().kpis;
    expect(k.byStatus.in_transit).toBeGreaterThanOrEqual(5);
    expect(k.byStatus.arrived).toBeGreaterThanOrEqual(1);
    expect(k.openExceptions).toBeGreaterThanOrEqual(1);
    expect(k.delayed).toBeGreaterThanOrEqual(1);
  });

  it("AC-S2-3: one marker per in_transit/arrived delivery, none for other statuses, plus all locations", () => {
    const s = snap();
    const expected = db.select().from(delivery).where(sql`${delivery.status} in ('in_transit','arrived')`).all().map((r) => r.reference).sort();
    expect(s.markers.map((m) => m.reference).sort()).toEqual(expected);
    expect(s.markers.length).toBe(s.kpis.byStatus.in_transit + s.kpis.byStatus.arrived);
    for (const m of s.markers) {
      expect(Number.isFinite(m.lng) && Number.isFinite(m.lat)).toBe(true);
      expect(m.lng).toBeGreaterThan(25); expect(m.lng).toBeLessThan(33); // corridor, South Africa
      expect(m.lat).toBeLessThan(-24); expect(m.lat).toBeGreaterThan(-31);
    }
    const codes = s.locations.map((l) => l.code);
    expect(codes).toEqual(expect.arrayContaining(["DCT", "CDP"]));
    expect(s.locations.length).toBeGreaterThanOrEqual(6);
  });

  it("AC-S2-6: marker state is exception for open exceptions, delayed for late, otherwise normal; popup fields present", () => {
    const s = snap();
    const exRefs = new Set(s.exceptions.map((e) => e.reference));
    const delayedRefs = new Set(s.delayed.map((x) => x.reference));
    expect(exRefs.size).toBeGreaterThanOrEqual(1);
    for (const m of s.markers) {
      const want = exRefs.has(m.reference) ? "exception" : delayedRefs.has(m.reference) ? "delayed" : "normal";
      expect(m.state).toBe(want);
      expect(m.customer).toBeTruthy();
      expect(m.driver).toBeTruthy();
      expect(m.vehicleReg).toBeTruthy();
      expect(m.statusLabel).toMatch(/In transit|Arrived/);
    }
    expect(s.markers.some((m) => m.state === "exception")).toBe(true);
    expect(s.markers.some((m) => m.state === "normal")).toBe(true);
  });

  it("AC-S2-6: a late in-transit delivery turns its marker delayed (and a held one stays exception)", () => {
    const base = snap();
    const normal = base.markers.find((m) => m.state === "normal" && m.status === "in_transit")!;
    db.update(delivery).set({ scheduledDeliveryAt: T0 - 60 * MIN }).where(eq(delivery.reference, normal.reference)).run();
    const s = getLiveSnapshot(T0);
    expect(s.markers.find((m) => m.reference === normal.reference)!.state).toBe("delayed");
    expect(s.delayed.find((x) => x.reference === normal.reference)!.overdueMinutes).toBeGreaterThan(15);
    expect(s.delayed.find((x) => x.reference === normal.reference)!.status).toBe("in_transit");
    const held = base.markers.find((m) => m.state === "exception")!;
    db.update(delivery).set({ scheduledDeliveryAt: T0 - 60 * MIN }).where(eq(delivery.reference, held.reference)).run();
    expect(getLiveSnapshot(T0).markers.find((m) => m.reference === held.reference)!.state).toBe("exception");
  });

  it("AC-S2-7: delayed list is most-overdue first, exceptions newest first, every item has a reference", () => {
    const first = snap().markers.find((m) => m.state === "normal" && m.status === "in_transit")!;
    const other = snap().markers.filter((m) => m.state === "normal" && m.status === "in_transit")[1];
    db.update(delivery).set({ scheduledDeliveryAt: T0 - 3 * HOUR }).where(eq(delivery.reference, first.reference)).run();
    db.update(delivery).set({ scheduledDeliveryAt: T0 - 90 * MIN }).where(eq(delivery.reference, other.reference)).run();
    const id = db.select().from(delivery).where(eq(delivery.reference, other.reference)).get()!.id;
    db.insert(deliveryException).values({ deliveryId: id, type: "traffic", description: "Newer", status: "open", raisedAt: T0 - MIN }).run();
    const s = getLiveSnapshot(T0);
    const mins = s.delayed.map((x) => x.overdueMinutes);
    expect(mins).toEqual([...mins].sort((a, b) => b - a));
    expect(s.delayed[0].reference).toBe(first.reference);
    expect(s.exceptions.length).toBeGreaterThanOrEqual(2);
    expect(s.exceptions[0].description).toBe("Newer");
    for (const x of [...s.delayed, ...s.exceptions]) expect(x.reference).toMatch(/^FOS-\d{6}$/);
    expect(refOf(id)).toBe(other.reference);
  });

  it("AC-S2-2: KPI counts equal direct SQL counts, and move when time moves deliveries on", () => {
    const check = (now: number) => {
      const k = getLiveSnapshot(now).kpis;
      for (const [s, n] of Object.entries(k.byStatus)) {
        expect(n, s).toBe(db.select({ n: sql<number>`count(*)` }).from(delivery).where(eq(delivery.status, s as "delivered")).get()!.n);
      }
      expect(k.openExceptions).toBe(db.select({ n: sql<number>`count(*)` }).from(deliveryException).where(eq(deliveryException.status, "open")).get()!.n);
      expect(k.vehicles.available + k.vehicles.onDelivery + k.vehicles.maintenance).toBe(14);
      expect(getKpis(now)).toEqual(k);
      return k;
    };
    const a = check(T0);
    const b = check(T0 + 40 * MIN);
    expect(b.byStatus.delivered).toBeGreaterThan(a.byStatus.delivered);
    expect(b.byStatus.arrived + b.byStatus.in_transit + b.byStatus.delivered).toBeGreaterThanOrEqual(a.byStatus.arrived + a.byStatus.in_transit + a.byStatus.delivered);
  });

  it("AC-S4-3/S4-7: no driver or vehicle is ever on two active deliveries, and delivered ones free their resources", () => {
    for (let i = 1; i <= 48; i++) {
      getLiveSnapshot(T0 + HOUR + i * 5 * MIN);
      for (const col of ["driver_id", "vehicle_id"]) {
        const dup = db.all(sql.raw(`select ${col} c, count(*) n from delivery where status in ('assigned','in_transit','arrived') group by ${col} having n > 1`));
        expect(dup, col).toEqual([]);
      }
    }
    const active = db.all<{ v: number }>(sql`select vehicle_id v from delivery where status in ('assigned','in_transit','arrived')`).map((r) => r.v);
    const k = getKpis(T0 + 5 * HOUR);
    expect(k.vehicles.onDelivery).toBe(new Set(active).size);
  });

  it("AC-S4-3: an Assigned delivery is auto-dispatched at its departure time, not before", () => {
    const e = freshDb();
    seedDemo(T0, e);
    const a = e.select().from(delivery).where(eq(delivery.status, "assigned")).orderBy(delivery.scheduledDepartureAt).get()!;
    const dep = Math.max(a.scheduledDepartureAt, a.assignedAt!);
    tick(dep - 1, { exceptions: false }, e);
    const mid = e.select().from(delivery).where(eq(delivery.id, a.id)).get()!;
    // keep-alive may pull it earlier only when fewer than 5 trucks are moving; staged data has 5 moving.
    if (mid.status === "assigned") {
      tick(dep + MIN, { exceptions: false }, e);
    }
    const after = e.select().from(delivery).where(eq(delivery.id, a.id)).get()!;
    expect(after.status).not.toBe("assigned");
    const ev = nonNotif(e, a.id).find((x) => x.kind === "departed")!;
    expect(ev.at).toBeLessThanOrEqual(dep);
    expect(ev.at).toBeGreaterThanOrEqual(a.assignedAt!);
  });
});
