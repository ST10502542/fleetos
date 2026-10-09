import { COLLECT_DWELL_MS, DEFAULT_TRIP_MS, DELAY_THRESHOLD_MS, TRAFFIC_SPEED_FACTOR, UNLOAD_DWELL_MS } from "./sim-config";
import type { ExceptionType, Status } from "./status";

export type DelayInput = {
  status: Status;
  scheduledDepartureAt: number;
  scheduledDeliveryAt: number;
  deliveredAt: number | null;
  routeKm: number | null;
  distanceKm: number;
  plannedMovingMs: number | null;
  phase: "to_pickup" | "collecting" | "to_destination" | null;
  phaseUntil: number | null;
};
export type OpenException = { type: ExceptionType } | null;

export function estimateCompletion(d: DelayInput, ex: OpenException, now: number): number {
  switch (d.status) {
    case "scheduled":
    case "assigned":
      return Math.max(now, d.scheduledDepartureAt) + DEFAULT_TRIP_MS;
    case "in_transit": {
      const speed = (d.routeKm ?? 0) / (d.plannedMovingMs ?? 1); // km per ms
      const factor = ex?.type === "traffic" ? TRAFFIC_SPEED_FACTOR : 1;
      const remainingMoving = speed > 0 ? ((d.routeKm ?? 0) - d.distanceKm) / speed / factor : 0;
      const remainingCollect =
        d.phase === "to_pickup" || ex?.type === "failed_collection"
          ? COLLECT_DWELL_MS
          : d.phase === "collecting"
            ? Math.max(0, (d.phaseUntil ?? now) - now)
            : 0;
      return now + remainingMoving + remainingCollect + UNLOAD_DWELL_MS;
    }
    case "arrived":
      return d.phaseUntil ?? now;
    case "delivered":
      return d.deliveredAt ?? now;
  }
}

/** Strict `>`: exactly 15 minutes is not delayed. */
export function isDelayed(d: DelayInput, eta: number, now: number): boolean {
  return overdueMs(d, eta, now) > DELAY_THRESHOLD_MS;
}

function overdueMs(d: DelayInput, eta: number, now: number): number {
  if (d.status === "delivered") return 0;
  if (d.status === "scheduled" || d.status === "assigned") return now - d.scheduledDepartureAt;
  return eta - d.scheduledDeliveryAt;
}

export const overdueMinutes = (d: DelayInput, eta: number, now: number) => Math.max(0, Math.ceil(overdueMs(d, eta, now) / 60_000));

/** Delivered only: late = deliveredAt > scheduledDeliveryAt. */
export function lateness(d: Pick<DelayInput, "deliveredAt" | "scheduledDeliveryAt">): { late: boolean; minutes: number } {
  const over = (d.deliveredAt ?? 0) - d.scheduledDeliveryAt;
  return over > 0 ? { late: true, minutes: Math.ceil(over / 60_000) } : { late: false, minutes: 0 };
}
