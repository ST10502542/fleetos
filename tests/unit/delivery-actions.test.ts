import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/deliveries", async (orig) => ({
  ...(await orig<object>()),
  dispatchDelivery: () => {
    throw new Error("SQLITE_CORRUPT at /secret/path/fleetos.db");
  },
}));

import { assignDeliveryAction, dispatchDeliveryAction, markDeliveredAction, resolveExceptionAction } from "@/server/actions/deliveries";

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
});
