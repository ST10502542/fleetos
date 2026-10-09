const MIN = 60_000;

export const COLLECT_DWELL_MS = 90_000;
export const UNLOAD_DWELL_MS = 120_000;
export const CHECK_MS = MIN;
export const EXCEPTION_CHANCE = 0.02;
export const FAILED_COLLECTION_CHANCE = 0.05;
export const TRAFFIC_SPEED_FACTOR = 0.4;
export const MAX_OPEN_HOLDS = 2;
export const KEEP_ALIVE_MIN = 5;
export const KEEP_ALIVE_MAX_NEW_PER_TICK = 5;
export const DELAY_THRESHOLD_MS = 15 * MIN;
export const DEFAULT_TRIP_MS = 12 * MIN;
export const GENERATED_DEADLINE_MS = 20 * MIN;
export const PLANNED_MOVING_MIN_MS = 7 * MIN;
export const PLANNED_MOVING_MAX_MS = 10 * MIN;
/** Cumulative weights: breakdown 0.3 / traffic 0.5 / customs_hold 0.2. */
export const EXCEPTION_TYPE_WEIGHTS = [
  ["breakdown", 0.3],
  ["traffic", 0.5],
  ["customs_hold", 0.2],
] as const;
export const HOLD_TYPES = ["breakdown", "customs_hold", "failed_collection"] as const;
