import type { Status } from "@/server/dto";

export type { Status };
export type ExceptionType = "breakdown" | "traffic" | "customs_hold" | "failed_collection";

export const NEXT: Record<Status, Status | null> = {
  scheduled: "assigned",
  assigned: "in_transit",
  in_transit: "arrived",
  arrived: "delivered",
  delivered: null,
};

export const canTransition = (from: Status, to: Status) => NEXT[from] === to;

export const allowedActions = (status: Status) => ({
  assign: status === "scheduled",
  dispatch: status === "assigned",
  markDelivered: status === "arrived",
});

export const STATUS_LABEL: Record<Status, string> = {
  scheduled: "Scheduled",
  assigned: "Assigned",
  in_transit: "In transit",
  arrived: "Arrived",
  delivered: "Delivered",
};

export const EXCEPTION_LABEL: Record<ExceptionType, string> = {
  breakdown: "Breakdown",
  traffic: "Traffic incident",
  customs_hold: "Customs hold",
  failed_collection: "Failed collection",
};

export const STATUSES = Object.keys(NEXT) as Status[];
export const ACTIVE_STATUSES: Status[] = ["assigned", "in_transit", "arrived"];
