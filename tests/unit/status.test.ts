import { describe, expect, it } from "vitest";
import { allowedActions, canTransition, STATUSES } from "@/server/domain/status";

describe("status machine", () => {
  it("allows only the 4 forward steps", () => {
    const ok = [["scheduled", "assigned"], ["assigned", "in_transit"], ["in_transit", "arrived"], ["arrived", "delivered"]];
    for (const a of STATUSES) for (const b of STATUSES) {
      expect(canTransition(a, b), `${a}->${b}`).toBe(ok.some(([x, y]) => x === a && y === b));
    }
  });
  it("allowedActions per status", () => {
    expect(allowedActions("scheduled")).toEqual({ assign: true, dispatch: false, markDelivered: false });
    expect(allowedActions("assigned")).toEqual({ assign: false, dispatch: true, markDelivered: false });
    expect(allowedActions("in_transit")).toEqual({ assign: false, dispatch: false, markDelivered: false });
    expect(allowedActions("arrived")).toEqual({ assign: false, dispatch: false, markDelivered: true });
    expect(allowedActions("delivered")).toEqual({ assign: false, dispatch: false, markDelivered: false });
  });
});
