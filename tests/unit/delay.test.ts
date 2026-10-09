import { describe, expect, it } from "vitest";
import { isDelayed, overdueMinutes, type DelayInput } from "@/server/domain/delay";

const MIN = 60_000;
const now = Date.UTC(2026, 0, 1, 10, 0, 0); // pinned
const base: DelayInput = {
  status: "scheduled", scheduledDepartureAt: now, scheduledDeliveryAt: now + 60 * MIN, deliveredAt: null,
  routeKm: null, distanceKm: 0, plannedMovingMs: null, phase: null, phaseUntil: null,
};

describe("delay boundary (pre-departure)", () => {
  for (const status of ["scheduled", "assigned"] as const) {
    const at = (behind: number) => ({ ...base, status, scheduledDepartureAt: now - behind * MIN });
    it(`${status}: 14 min behind is not delayed`, () => {
      expect(isDelayed(at(14), 0, now)).toBe(false);
      expect(overdueMinutes(at(14), 0, now)).toBe(14);
    });
    it(`${status}: exactly 15 min behind is not delayed (strict >)`, () => {
      expect(isDelayed(at(15), 0, now)).toBe(false);
    });
    it(`${status}: 16 min behind is delayed`, () => {
      expect(isDelayed(at(16), 0, now)).toBe(true);
      expect(overdueMinutes(at(16), 0, now)).toBe(16);
    });
    it(`${status}: not yet due is not delayed, 0 overdue`, () => {
      const d = { ...base, status, scheduledDepartureAt: now + 5 * MIN };
      expect(isDelayed(d, 0, now)).toBe(false);
      expect(overdueMinutes(d, 0, now)).toBe(0);
    });
  }
});
