// Single source for Status / ExceptionType (dto.ts re-exports the types).
export const STATUSES = ["scheduled", "assigned", "in_transit", "arrived", "delivered"] as const;
export const EXCEPTION_TYPES = ["breakdown", "traffic", "customs_hold", "failed_collection"] as const;
export type Status = (typeof STATUSES)[number];
export type ExceptionType = (typeof EXCEPTION_TYPES)[number];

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

export const ACTIVE_STATUSES: Status[] = ["assigned", "in_transit", "arrived"];
