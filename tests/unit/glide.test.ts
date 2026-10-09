import { describe, expect, it } from "vitest";
import { lerpPositions } from "@/hooks/use-glide";

describe("lerpPositions", () => {
  const from = { a: { lng: 30, lat: -29 } };
  const to = { a: { lng: 32, lat: -27 }, b: { lng: 28, lat: -26 } };
  it("moves linearly and starts new keys at their target", () => {
    expect(lerpPositions(from, to, 0.5)).toEqual({ a: { lng: 31, lat: -28 }, b: { lng: 28, lat: -26 } });
  });
  it("lands exactly on the target at t=1 and drops removed keys", () => {
    expect(lerpPositions({ ...from, gone: { lng: 1, lat: 1 } }, to, 1)).toEqual(to);
  });
});
