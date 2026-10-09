import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/deliveries", async (orig) => ({
  ...(await orig<object>()),
  dispatchDelivery: () => {
    throw new Error("SQLITE_CORRUPT at /secret/path/fleetos.db");
  },
}));

import { assignDeliveryAction, createDeliveryAction, dispatchDeliveryAction, markDeliveredAction, resolveExceptionAction } from "@/server/actions/deliveries";

// Trust boundary: the action schemas, called the way a hostile client could call them.
describe("delivery server actions: input validation and error leakage", () => {
  const ok = { reference: "FOS-000001", driverId: 1, vehicleId: 1, version: 1 };

  it.each([
    ["non-numeric version", { ...ok, version: "1; drop table delivery" }],
    ["negative id", { ...ok, driverId: -1 }],
    ["fractional id", { ...ok, vehicleId: 1.5 }],
    ["overflowing number", { ...ok, version: "1e400" }],
    ["unsafe integer", { ...ok, driverId: 2 ** 60 }],
    ["object id", { ...ok, vehicleId: { $gt: 0 } }],
    ["missing reference", { driverId: 1, vehicleId: 1, version: 1 }],
    ["non-string reference", { ...ok, reference: ["FOS-000001"] }],
  ])("assign rejects %s with VALIDATION before touching the db", async (_name, input) => {
    const r = await assignDeliveryAction(input as never);
    expect(r).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("dispatch / delivered / resolve reject bad ids and versions", async () => {
    expect(await dispatchDeliveryAction({ reference: "FOS-000001", version: "x" } as never)).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await markDeliveredAction({ reference: "", version: 1 })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await resolveExceptionAction({ exceptionId: 0 })).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("an unexpected service error returns a generic INTERNAL message and logs only the error name", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await dispatchDeliveryAction({ reference: "FOS-000001", version: 1 });
    expect(r).toEqual({ ok: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/SQLITE_CORRUPT|secret|fleetos\.db/);
    log.mockRestore();
  });

  // SLICE-4: create is the widest write boundary; all of these must fail in zod, before any db access.
  const create = {
    createToken: "6f1c1f3e-8a7b-4c2d-9e0f-1a2b3c4d5e6f", customerId: 1, containerNumber: "MSCU1234567", containerSize: "40ft",
    pickupLocationId: 1, destinationLocationId: 2, scheduledDeparture: "2026-10-09T12:00", scheduledDelivery: "2026-10-09T16:00",
  };
  it.each([
    ["non-uuid createToken", { ...create, createToken: "' or 1=1 --" }],
    ["array createToken", { ...create, createToken: [create.createToken] }],
    ["SQL-ish customer id", { ...create, customerId: "1 or 1=1" }],
    ["object location id", { ...create, pickupLocationId: { $ne: 0 } }],
    ["overflowing driver id", { ...create, driverId: "1e400", vehicleId: 1 }],
    ["unsafe integer vehicle id", { ...create, driverId: 1, vehicleId: 2 ** 60 }],
    ["1001-char instructions", { ...create, instructions: "x".repeat(1001) }],
    ["non-string instructions", { ...create, instructions: { toString: "<script>" } }],
    ["unknown enum", { ...create, containerType: "flatbed" }],
    ["non-ISO datetime", { ...create, scheduledDeparture: "tomorrow" }],
    ["container number with injected suffix", { ...create, containerNumber: "MSCU1234567<script>" }],
  ])("create rejects %s with VALIDATION", async (_name, input) => {
    expect(await createDeliveryAction(input as never)).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });
});
