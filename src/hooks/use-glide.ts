"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type Pos = { lng: number; lat: number };
export type Positions = Record<string, Pos>;

/** Linear interpolation per key; keys missing from `from` start at their target. */
export function lerpPositions(from: Positions, to: Positions, t: number): Positions {
  const out: Positions = {};
  for (const k of Object.keys(to)) {
    const a = from[k] ?? to[k];
    out[k] = { lng: a.lng + (to[k].lng - a.lng) * t, lat: a.lat + (to[k].lat - a.lat) * t };
  }
  return out;
}

const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Glides displayed positions toward `targets` over `durationMs` (constant speed); jumps under reduced motion. */
export function useGlide(targets: Positions, durationMs: number): Positions {
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);
  const [shown, setShown] = useState<Positions>({});
  const current = useRef<Positions>({});

  useEffect(() => {
    if (reduced) return;
    const from = { ...current.current };
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      current.current = lerpPositions(from, targets, t);
      setShown(current.current);
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [targets, durationMs, reduced]);

  if (reduced) return targets;
  const out: Positions = {};
  for (const k of Object.keys(targets)) out[k] = shown[k] ?? targets[k];
  return out;
}
