import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const ms = (name: string) => integer(name, { mode: "number" });

export const location = sqliteTable("location", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["port", "depot", "site"] }).notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  corridorIdx: integer("corridor_idx"),
});

export const customer = sqliteTable("customer", {
  id: id(),
  name: text("name").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
});

export const driver = sqliteTable("driver", {
  id: id(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
});

export const vehicle = sqliteTable("vehicle", {
  id: id(),
  registration: text("registration").notNull().unique(),
  make: text("make").notNull(),
  model: text("model").notNull(),
  inMaintenance: integer("in_maintenance", { mode: "boolean" }).notNull().default(false),
  depotLocationId: integer("depot_location_id").notNull().references(() => location.id),
});

const ACTIVE = sql`status in ('assigned','in_transit','arrived')`;

export const delivery = sqliteTable(
  "delivery",
  {
    id: id(),
    reference: text("reference").unique(),
    createToken: text("create_token").unique(),
    customerId: integer("customer_id").notNull().references(() => customer.id),
    driverId: integer("driver_id").references(() => driver.id),
    vehicleId: integer("vehicle_id").references(() => vehicle.id),
    containerNumber: text("container_number").notNull(),
    containerSize: text("container_size", { enum: ["20ft", "40ft"] }).notNull(),
    containerType: text("container_type", { enum: ["dry", "reefer", "open_top"] }).notNull(),
    pickupLocationId: integer("pickup_location_id").notNull().references(() => location.id),
    destinationLocationId: integer("destination_location_id").notNull().references(() => location.id),
    scheduledDepartureAt: ms("scheduled_departure_at").notNull(),
    scheduledDeliveryAt: ms("scheduled_delivery_at").notNull(),
    instructions: text("instructions").notNull().default(""),
    status: text("status", { enum: ["scheduled", "assigned", "in_transit", "arrived", "delivered"] }).notNull(),
    version: integer("version").notNull().default(1),
    createdAt: ms("created_at").notNull(),
    assignedAt: ms("assigned_at"),
    dispatchedAt: ms("dispatched_at"),
    arrivedAt: ms("arrived_at"),
    deliveredAt: ms("delivered_at"),
    // Simulation state (null until dispatch)
    phase: text("phase", { enum: ["to_pickup", "collecting", "to_destination"] }),
    route: text("route"), // JSON [lng,lat][]
    routeKm: real("route_km"),
    pickupKm: real("pickup_km"),
    plannedMovingMs: integer("planned_moving_ms"),
    distanceKm: real("distance_km").notNull().default(0),
    phaseUntil: ms("phase_until"),
    simCursorAt: ms("sim_cursor_at"),
    nextCheckAt: ms("next_check_at"),
    checkIndex: integer("check_index").notNull().default(0),
    lng: real("lng"),
    lat: real("lat"),
  },
  (t) => [
    index("delivery_status_idx").on(t.status),
    uniqueIndex("delivery_active_driver_uq").on(t.driverId).where(ACTIVE),
    uniqueIndex("delivery_active_vehicle_uq").on(t.vehicleId).where(ACTIVE),
  ],
);

export const EVENT_KINDS = [
  "created",
  "assigned",
  "departed",
  "arrived_pickup",
  "collected",
  "arrived_destination",
  "delivered",
  "exception_raised",
  "exception_resolved",
  "notification",
] as const;

export const deliveryEvent = sqliteTable(
  "delivery_event",
  {
    id: id(),
    deliveryId: integer("delivery_id").notNull().references(() => delivery.id),
    at: ms("at").notNull(),
    kind: text("kind", { enum: EVENT_KINDS }).notNull(),
    label: text("label").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
  },
  (t) => [index("delivery_event_delivery_at_idx").on(t.deliveryId, t.at)],
);

export const deliveryException = sqliteTable(
  "delivery_exception",
  {
    id: id(),
    deliveryId: integer("delivery_id").notNull().references(() => delivery.id),
    type: text("type", { enum: ["breakdown", "traffic", "customs_hold", "failed_collection"] }).notNull(),
    description: text("description").notNull(),
    status: text("status", { enum: ["open", "resolved"] }).notNull(),
    raisedAt: ms("raised_at").notNull(),
    resolvedAt: ms("resolved_at"),
  },
  (t) => [uniqueIndex("delivery_exception_one_open_uq").on(t.deliveryId).where(sql`status = 'open'`)],
);

export const outboxMessage = sqliteTable(
  "outbox_message",
  {
    id: id(),
    deliveryId: integer("delivery_id").notNull().references(() => delivery.id),
    channel: text("channel", { enum: ["email", "whatsapp"] }).notNull(),
    recipientRole: text("recipient_role", { enum: ["customer", "driver"] }).notNull(),
    recipientName: text("recipient_name").notNull(),
    recipientAddress: text("recipient_address").notNull(),
    subject: text("subject"),
    body: text("body").notNull(),
    createdAt: ms("created_at").notNull(),
    dedupeKey: text("dedupe_key").notNull().unique(),
  },
  (t) => [index("outbox_created_idx").on(t.createdAt), index("outbox_delivery_idx").on(t.deliveryId)],
);

export type DeliveryRow = typeof delivery.$inferSelect;
export type LocationRow = typeof location.$inferSelect;
