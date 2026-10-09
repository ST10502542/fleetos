// Contract file: the frontend may only `import type` from here.
export type Status = "scheduled" | "assigned" | "in_transit" | "arrived" | "delivered";
export type ExceptionType = "breakdown" | "traffic" | "customs_hold" | "failed_collection";
export type MarkerState = "normal" | "delayed" | "exception";
export type Kpis = {
  byStatus: Record<Status, number>;
  delayed: number;
  openExceptions: number;
  vehicles: { available: number; onDelivery: number; maintenance: number };
};
export type LiveSnapshot = {
  nowLabel: string;
  kpis: Kpis;
  markers: { reference: string; lng: number; lat: number; status: Status; statusLabel: string; state: MarkerState;
             customer: string; driver: string | null; vehicleReg: string | null }[];   // in_transit + arrived only
  locations: { code: string; name: string; kind: "port" | "depot" | "site"; lng: number; lat: number }[];
  delayed: { reference: string; customer: string; status: Status; statusLabel: string; overdueMinutes: number }[]; // most overdue first
  exceptions: { id: number; reference: string; type: ExceptionType; typeLabel: string; description: string; raisedLabel: string }[]; // open, newest first
};
export type DeliveryDetail = {
  reference: string; status: Status; statusLabel: string; version: number; delayed: boolean;
  etaLabel: string | null; lateness: { late: boolean; minutes: number } | null;
  customer: { name: string; contactName: string; email: string; phone: string };
  driver: { name: string; phone: string } | null; vehicle: { registration: string; make: string; model: string } | null;
  container: { number: string; size: "20ft" | "40ft"; type: "dry" | "reefer" | "open_top"; typeLabel: string };
  pickup: string; destination: string; scheduledDepartureLabel: string; scheduledDeliveryLabel: string;
  instructions: string;
  actions: { assign: boolean; dispatch: boolean; markDelivered: boolean };
  assignOptions: { drivers: { id: number; name: string }[]; vehicles: { id: number; label: string }[] } | null; // only when scheduled
  timeline: { id: number; kind: string; channel: "email" | "whatsapp" | null; label: string; timeLabel: string; dateLabel: string | null }[];
  exceptions: { id: number; type: ExceptionType; typeLabel: string; description: string; status: "open" | "resolved"; raisedLabel: string; resolvedLabel: string | null }[];
  outboxCount: number;
};
export type DeliveryRow = { reference: string; customer: string; status: Status; statusLabel: string; driver: string | null;
  vehicleReg: string | null; containerNumber: string; scheduledDeliveryLabel: string; delayed: boolean; hasOpenException: boolean };
export type OutboxItem = { id: number; channel: "email" | "whatsapp"; recipientName: string; recipientAddress: string;
  subject: string | null; body: string; reference: string; createdLabel: string };
export type NewDeliveryOptions = { customers: { id: number; name: string }[]; drivers: { id: number; name: string }[];
  vehicles: { id: number; label: string }[]; locations: { id: number; name: string }[]; defaults: { departure: string; delivery: string } };
