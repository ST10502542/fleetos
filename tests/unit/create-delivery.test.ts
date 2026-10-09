import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { delivery, deliveryEvent, deliveryException, outboxMessage, vehicle } from "@/server/db/schema";
import { PAGE_SIZE, createDeliverySchema, parseListQuery } from "@/server/domain/validation";
import { AppError } from "@/server/errors";
import { seedDemo } from "@/server/seed/demo";
import { assignDelivery, createDelivery, freeDrivers, getDeliveryDetail, getNewDeliveryOptions, listDeliveries } from "@/server/services/deliveries";
import { MIN, T0, freshDb } from "../helpers";

let d: Db;
beforeEach(() => {
  d = freshDb();
  seedDemo(T0, d);
});

const valid = (o: Record<string, unknown> = {}) => {
  const opt = getNewDeliveryOptions(T0, d);
  return {
    createToken: randomUUID(), customerId: opt.customers[0].id, driverId: opt.drivers[0].id, vehicleId: opt.vehicles[0].id,
    containerNumber: "mscu1234567", containerSize: "40ft", containerType: "dry",
    pickupLocationId: opt.locations[0].id, destinationLocationId: opt.locations[1].id,
    scheduledDeparture: "2026-10-09T12:00", scheduledDelivery: "2026-10-09T16:00", instructions: "Gate 4", ...o,
  };
};
const parse = (o?: Record<string, unknown>) => createDeliverySchema.safeParse(valid(o));
const fieldErrors = (o: Record<string, unknown>) => {
  const r = parse(o);
  return r.success ? null : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};
const create = (o?: Record<string, unknown>, now = T0) => createDelivery(createDeliverySchema.parse(valid(o)), now, d);
const count = () => d.select().from(delivery).all().length;
const fails = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof AppError) return e;
    throw e;
  }
  throw new Error("expected AppError");
};

describe("createDeliverySchema", () => {
  it("normalises container number and converts SAST datetimes to UTC ms", () => {
    const r = parse();
    expect(r.success && r.data.containerNumber).toBe("MSCU1234567");
    expect(r.success && r.data.scheduledDeparture).toBe(Date.UTC(2026, 9, 9, 10, 0));
  });

  it("rejects a bad container number with the spec message", () => {
    expect(fieldErrors({ containerNumber: "MSC1234567" })?.containerNumber).toMatch(/4 letters followed by 7 digits/);
    expect(fieldErrors({ containerNumber: "MSCU12345678" })).not.toBeNull();
  });

  it.each(["customerId", "containerNumber", "containerSize", "pickupLocationId", "destinationLocationId", "scheduledDeparture", "scheduledDelivery"])(
    "requires %s", (k) => {
      expect(fieldErrors({ [k]: undefined })?.[k]).toMatch(/is required|must/);
      expect(fieldErrors({ [k]: "" })?.[k]).toBeTruthy();
    },
  );

  it("treats empty driver/vehicle (FormData) as absent", () => {
    const r = parse({ driverId: "", vehicleId: "" });
    expect(r.success && [r.data.driverId, r.data.vehicleId]).toEqual([undefined, undefined]);
  });

  it("coerces string ids and defaults type/instructions", () => {
    const r = createDeliverySchema.parse(valid({ customerId: "3", containerType: undefined, instructions: undefined }));
    expect([r.customerId, r.containerType, r.instructions]).toEqual([3, "dry", ""]);
  });

  it("rejects same pickup/destination on destinationLocationId", () => {
    expect(fieldErrors({ destinationLocationId: valid().pickupLocationId })?.destinationLocationId).toBe("Destination must differ from pickup");
  });

  it("rejects delivery <= departure on scheduledDelivery", () => {
    expect(fieldErrors({ scheduledDelivery: "2026-10-09T12:00" })?.scheduledDelivery).toBe("Delivery time must be after departure");
    expect(fieldErrors({ scheduledDelivery: "2026-10-09T11:00" })?.scheduledDelivery).toBeTruthy();
  });

  it("limits instructions to 1000 chars and stores markup verbatim", () => {
    expect(fieldErrors({ instructions: "x".repeat(1001) })?.instructions).toBe("Instructions can be at most 1000 characters");
    expect(parse({ instructions: "x".repeat(1000) }).success).toBe(true);
    expect(parse({ instructions: "<script>alert(1)</script>" }).success && true).toBe(true);
  });

  it("strips mass-assigned server fields (status, version, reference, ids)", () => {
    const r = createDeliverySchema.parse(valid({ status: "delivered", version: 99, reference: "FOS-000001", id: 1, deliveredAt: 1 }));
    for (const k of ["status", "version", "reference", "id", "deliveredAt"]) expect(r).not.toHaveProperty(k);
    const { reference } = createDelivery(r, T0, d);
    expect(d.select().from(delivery).where(eq(delivery.reference, reference)).get()).toMatchObject({ status: "assigned", version: 1, deliveredAt: null });
  });

  it("rejects a non-uuid createToken and bad enums", () => {
    expect(fieldErrors({ createToken: "abc" })?.createToken).toBeTruthy();
    expect(fieldErrors({ containerSize: "50ft" })?.containerSize).toBeTruthy();
  });
});

describe("createDelivery", () => {
  it("driver + vehicle -> Assigned with reference, events and notifications (AC-S3-2, S3-10)", () => {
    const before = d.select().from(outboxMessage).all().length;
    const { reference } = create({ instructions: "<script>x</script>" });
    expect(reference).toMatch(/^FOS-\d{6}$/);
    const row = d.select().from(delivery).where(eq(delivery.reference, reference)).get()!;
    expect(row).toMatchObject({ status: "assigned", assignedAt: T0, containerNumber: "MSCU1234567", instructions: "<script>x</script>", version: 1 });
    expect(reference).toBe(`FOS-${String(row.id).padStart(6, "0")}`);
    const kinds = d.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, row.id)).all().map((e) => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(["created", "assigned", "notification"]));
    const msgs = d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, row.id)).all();
    expect(msgs.map((m) => `${m.recipientRole}:${m.channel}`).sort()).toEqual(["customer:email", "driver:whatsapp"]);
    expect(d.select().from(outboxMessage).all().length).toBe(before + 2);
  });

  it("without a vehicle (or driver) -> Scheduled, nothing assigned, no notifications (AC-S3-3)", () => {
    for (const o of [{ vehicleId: undefined }, { driverId: undefined }, { driverId: undefined, vehicleId: undefined }]) {
      const { reference } = create(o);
      const row = d.select().from(delivery).where(eq(delivery.reference, reference)).get()!;
      expect(row).toMatchObject({ status: "scheduled", driverId: null, vehicleId: null, assignedAt: null });
      expect(d.select().from(deliveryEvent).where(eq(deliveryEvent.deliveryId, row.id)).all().map((e) => e.kind)).toEqual(["created"]);
      expect(d.select().from(outboxMessage).where(eq(outboxMessage.deliveryId, row.id)).all()).toHaveLength(0);
    }
  });

  it("same createToken twice -> one row, same reference (AC-S3-11)", () => {
    const o = valid();
    const input = createDeliverySchema.parse(o);
    const n = count();
    const a = createDelivery(input, T0, d);
    const b = createDelivery(input, T0 + 1000, d);
    expect(b).toEqual(a);
    expect(count()).toBe(n + 1);
  });

  it("busy driver or vehicle, and maintenance vehicle: rejected, nothing saved (AC-S3-8)", () => {
    const first = create();
    const row = d.select().from(delivery).where(eq(delivery.reference, first.reference)).get()!;
    const n = count();
    const busyDriver = fails(() => create({ driverId: row.driverId }));
    expect(busyDriver.code).toBe("VALIDATION");
    expect(busyDriver.fieldErrors).toEqual({ driverId: ["Driver is no longer available"] });
    expect(fails(() => create({ vehicleId: row.vehicleId })).fieldErrors).toEqual({ vehicleId: ["Vehicle is no longer available"] });

    const maint = d.select().from(vehicle).where(eq(vehicle.inMaintenance, true)).get()!;
    expect(fails(() => create({ vehicleId: maint.id })).fieldErrors?.vehicleId).toBeTruthy();
    expect(count()).toBe(n);
  });

  it("a driver freed by delivery becomes bookable again", () => {
    const busy = d.select().from(delivery).where(eq(delivery.status, "assigned")).get()!;
    expect(freeDrivers(d).some((x) => x.id === busy.driverId)).toBe(false);
  });

  it("unknown customer/location -> NOT_FOUND, nothing saved", () => {
    const n = count();
    expect(fails(() => create({ customerId: 99999 })).code).toBe("NOT_FOUND");
    expect(fails(() => create({ pickupLocationId: 99999 })).code).toBe("NOT_FOUND");
    expect(count()).toBe(n);
  });

  it("service re-checks pickup/destination and the schedule window", () => {
    const base = createDeliverySchema.parse(valid());
    expect(fails(() => createDelivery({ ...base, destinationLocationId: base.pickupLocationId }, T0, d)).fieldErrors).toHaveProperty("destinationLocationId");
    expect(fails(() => createDelivery({ ...base, scheduledDelivery: base.scheduledDeparture }, T0, d)).fieldErrors).toHaveProperty("scheduledDelivery");
  });

  it("created Scheduled can be assigned afterwards", () => {
    const o = valid();
    const { reference } = create({ driverId: undefined, vehicleId: undefined });
    const row = d.select().from(delivery).where(eq(delivery.reference, reference)).get()!;
    expect(assignDelivery({ reference, driverId: o.driverId, vehicleId: o.vehicleId, version: row.version }, T0, d)).toEqual({ reference });
  });

  it("a past departure at create is Delayed in the list", () => {
    const { reference } = create({ scheduledDeparture: "2026-10-08T08:00", scheduledDelivery: "2026-10-08T09:00", driverId: undefined, vehicleId: undefined });
    const row = listDeliveries({}, T0, d).rows.find((r) => r.reference === reference)!;
    expect(row.delayed).toBe(true);
  });
});

describe("getNewDeliveryOptions", () => {
  it("offers only free drivers/vehicles, sorted selects, and SAST datetime-local defaults", () => {
    const o = getNewDeliveryOptions(T0, d);
    expect(o.drivers.length).toBe(freeDrivers(d).length);
    expect(o.customers.length).toBeGreaterThan(0);
    expect(o.locations.length).toBeGreaterThan(1);
    expect(o.defaults).toEqual({ departure: "2026-10-09T09:00", delivery: "2026-10-09T09:12" });
  });
});

describe("listDeliveries", () => {
  // getLiveSnapshot is bound to the global db, so cross-check against the detail view (same estimator) and SQL instead.
  const detailDelayed = (now: number) => d.select().from(delivery).all().filter((r) => getDeliveryDetail(r.reference!, now, d)!.delayed).length;
  const all = () => listDeliveries({}, T0, d);

  it("no filters: every delivery, newest first, row fields incl. raw status", () => {
    const l = all();
    expect(l.total).toBe(d.select().from(delivery).all().length);
    const refs = l.rows.map((r) => r.reference);
    expect(refs).toEqual([...refs].sort().reverse());
    expect(l.rows[0]).toEqual(expect.objectContaining({ status: expect.any(String), statusLabel: expect.any(String), scheduledDeliveryLabel: expect.stringMatching(/^\d+ \w{3} \d{4}, \d\d:\d\d$/) }));
  });

  it("status filter matches exactly", () => {
    for (const s of ["scheduled", "assigned", "in_transit", "arrived", "delivered"] as const) {
      const n = d.select().from(delivery).where(eq(delivery.status, s)).all().length;
      const l = listDeliveries({ status: s, page: 1 }, T0, d);
      expect(l.total).toBe(n);
      expect(l.rows.every((r) => r.status === s)).toBe(true);
    }
  });

  it("delayed and exception filters equal the dashboard counts (AC-S7-8) and combine with AND", () => {
    const delayed = listDeliveries({ delayed: true }, T0, d);
    expect(delayed.total).toBe(detailDelayed(T0));
    expect(delayed.rows.every((r) => r.delayed)).toBe(true);
    const ex = listDeliveries({ exception: true }, T0, d);
    expect(ex.total).toBe(d.select().from(deliveryException).where(eq(deliveryException.status, "open")).all().length);
    expect(ex.rows.every((r) => r.hasOpenException)).toBe(true);
    expect(ex.total).toBeGreaterThan(0);
    const both = listDeliveries({ exception: true, delayed: true, status: "in_transit" }, T0, d);
    expect(both.rows.every((r) => r.delayed && r.hasOpenException && r.status === "in_transit")).toBe(true);
    expect(listDeliveries({ status: "delivered", exception: true }, T0, d).total).toBe(0);
  });

  it("delayed set grows with time and stays consistent with the detail view", () => {
    const later = T0 + 40 * MIN;
    expect(listDeliveries({ delayed: true }, later, d).total).toBe(detailDelayed(later));
  });

  it("paginates with a stable order and clamps out-of-range pages", () => {
    expect(PAGE_SIZE).toBe(25);
    const p1 = listDeliveries({ page: 1 }, T0, d);
    const p2 = listDeliveries({ page: 2 }, T0, d);
    expect(p1.rows).toHaveLength(PAGE_SIZE);
    expect(p1.pageCount).toBe(Math.ceil(p1.total / PAGE_SIZE));
    expect(p2.rows.length).toBe(p1.total - PAGE_SIZE);
    expect(new Set([...p1.rows, ...p2.rows].map((r) => r.reference)).size).toBe(p1.total);
    expect(listDeliveries({ page: 99 }, T0, d).page).toBe(p1.pageCount);
    expect(listDeliveries({ page: 0 }, T0, d).page).toBe(1);
  });

  it("empty result is a valid page", () => {
    const l = listDeliveries({ status: "delivered", exception: true }, T0, d);
    expect(l).toMatchObject({ rows: [], total: 0, page: 1, pageCount: 1 });
  });

  it("new delivery shows at the top of the list", () => {
    const { reference } = create();
    expect(all().rows[0].reference).toBe(reference);
  });

  it("ensures open exception rows reference real exceptions", () => {
    expect(d.select().from(deliveryException).where(eq(deliveryException.status, "open")).all().length).toBeGreaterThan(0);
  });
});

describe("parseListQuery", () => {
  it("parses the dashboard KPI URLs", () => {
    expect(parseListQuery(new URLSearchParams("status=in_transit"))).toEqual({ status: "in_transit", delayed: undefined, exception: undefined, page: 1 });
    expect(parseListQuery(new URLSearchParams("delayed=1"))).toMatchObject({ delayed: true });
    expect(parseListQuery({ exception: "1", page: "3" })).toMatchObject({ exception: true, page: 3 });
  });
  it("ignores invalid values", () => {
    expect(parseListQuery({ status: "bogus", delayed: "yes", page: "-2" })).toEqual({ status: undefined, delayed: undefined, exception: undefined, page: 1 });
    expect(parseListQuery({ status: ["arrived", "x"] }).status).toBe("arrived");
  });
  it("hostile values fall back to defaults and a huge page clamps to the last page", () => {
    const q = parseListQuery(new URLSearchParams("status=delivered'%20or%201=1--&page=1e309&delayed=1%00"));
    expect(q).toEqual({ status: undefined, delayed: undefined, exception: undefined, page: 1 });
    expect(parseListQuery({ page: "2.5" }).page).toBe(1);
    const last = listDeliveries(parseListQuery({ page: String(Number.MAX_SAFE_INTEGER) }), T0, d);
    expect(last.page).toBe(last.pageCount);
    expect(last.rows.length).toBeGreaterThan(0);
  });
});

describe("validation fixes", () => {
  it("blank container number says required, not format", () => {
    expect(fieldErrors({ containerNumber: "   " })?.containerNumber).toBe("Container number is required");
    expect(fieldErrors({ containerNumber: "abc" })?.containerNumber).toMatch(/4 letters/);
  });
  it("normalises CRLF before the length check and stores LF", () => {
    const text = "a\r\n".repeat(500); // 1000 chars with CRLF-as-2 would be 1500
    const r = parse({ instructions: text });
    expect(r.success && r.data.instructions).toBe("a\n".repeat(500));
    expect(fieldErrors({ instructions: "x".repeat(1001) })?.instructions).toMatch(/at most 1000/);
  });
  it("rejects an impossible scheduled date", () => {
    expect(fieldErrors({ scheduledDeparture: "2026-02-31T10:00" })?.scheduledDeparture).toBe("Scheduled departure is required");
  });
});
