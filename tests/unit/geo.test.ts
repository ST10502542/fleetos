import { describe, expect, it } from "vitest";
import { buildRoute, haversineKm, pointAlong, routeLengthKm } from "@/server/domain/geo";
import { N3_CORRIDOR } from "@/server/seed/routes";

const stop = (i: number | null, p: [number, number]) => ({ lng: p[0], lat: p[1], corridorIdx: i });

describe("geo", () => {
  it("haversine Durban -> City Deep is roughly 500 km", () => {
    const km = haversineKm(N3_CORRIDOR[0], N3_CORRIDOR[17]);
    expect(km).toBeGreaterThan(450);
    expect(km).toBeLessThan(550);
  });

  it("pointAlong clamps and handles degenerate routes", () => {
    const r: [number, number][] = [[0, 0], [0, 0], [1, 0]];
    expect(pointAlong(r, -5)).toEqual([0, 0]);
    expect(pointAlong(r, 1e9)).toEqual([1, 0]);
    const half = pointAlong(r, routeLengthKm(r) / 2);
    expect(half[0]).toBeCloseTo(0.5, 5);
    expect(pointAlong([[3, 4]], 10)).toEqual([3, 4]);
  });

  it("buildRoute follows the corridor in both directions and joins legs once", () => {
    const fwd = buildRoute([stop(1, N3_CORRIDOR[1]), stop(0, N3_CORRIDOR[0]), stop(6, N3_CORRIDOR[6])]);
    expect(fwd.route).toEqual([N3_CORRIDOR[1], ...N3_CORRIDOR.slice(0, 7)].filter((p, i, a) => i === 0 || p !== a[i - 1]));
    expect(fwd.legKm).toHaveLength(2);
    const back = buildRoute([stop(6, N3_CORRIDOR[6]), stop(3, N3_CORRIDOR[3])]);
    expect(back.route).toEqual([N3_CORRIDOR[6], N3_CORRIDOR[5], N3_CORRIDOR[4], N3_CORRIDOR[3]]);
  });

  it("off-corridor pairs are a straight two-point leg; same stop is zero km", () => {
    const rcb = stop(null, [32.038, -28.795]);
    expect(buildRoute([stop(0, N3_CORRIDOR[0]), rcb]).route).toHaveLength(2);
    expect(buildRoute([rcb, rcb]).legKm).toEqual([0]);
  });
});
