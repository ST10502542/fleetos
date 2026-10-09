CREATE TABLE `customer` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`contact_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `delivery` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reference` text,
	`create_token` text,
	`customer_id` integer NOT NULL,
	`driver_id` integer,
	`vehicle_id` integer,
	`container_number` text NOT NULL,
	`container_size` text NOT NULL,
	`container_type` text NOT NULL,
	`pickup_location_id` integer NOT NULL,
	`destination_location_id` integer NOT NULL,
	`scheduled_departure_at` integer NOT NULL,
	`scheduled_delivery_at` integer NOT NULL,
	`instructions` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`assigned_at` integer,
	`dispatched_at` integer,
	`arrived_at` integer,
	`delivered_at` integer,
	`phase` text,
	`route` text,
	`route_km` real,
	`pickup_km` real,
	`planned_moving_ms` integer,
	`distance_km` real DEFAULT 0 NOT NULL,
	`phase_until` integer,
	`sim_cursor_at` integer,
	`next_check_at` integer,
	`check_index` integer DEFAULT 0 NOT NULL,
	`lng` real,
	`lat` real,
	FOREIGN KEY (`customer_id`) REFERENCES `customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`driver_id`) REFERENCES `driver`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicle`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`pickup_location_id`) REFERENCES `location`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`destination_location_id`) REFERENCES `location`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_reference_unique` ON `delivery` (`reference`);--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_create_token_unique` ON `delivery` (`create_token`);--> statement-breakpoint
CREATE INDEX `delivery_status_idx` ON `delivery` (`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_active_driver_uq` ON `delivery` (`driver_id`) WHERE status in ('assigned','in_transit','arrived');--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_active_vehicle_uq` ON `delivery` (`vehicle_id`) WHERE status in ('assigned','in_transit','arrived');--> statement-breakpoint
CREATE TABLE `delivery_event` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`delivery_id` integer NOT NULL,
	`at` integer NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`dedupe_key` text NOT NULL,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_event_dedupe_key_unique` ON `delivery_event` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `delivery_event_delivery_at_idx` ON `delivery_event` (`delivery_id`,`at`);--> statement-breakpoint
CREATE TABLE `delivery_exception` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`delivery_id` integer NOT NULL,
	`type` text NOT NULL,
	`description` text NOT NULL,
	`status` text NOT NULL,
	`raised_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `delivery_exception_one_open_uq` ON `delivery_exception` (`delivery_id`) WHERE status = 'open';--> statement-breakpoint
CREATE TABLE `driver` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `location` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`corridor_idx` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `location_code_unique` ON `location` (`code`);--> statement-breakpoint
CREATE TABLE `outbox_message` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`delivery_id` integer NOT NULL,
	`channel` text NOT NULL,
	`recipient_role` text NOT NULL,
	`recipient_name` text NOT NULL,
	`recipient_address` text NOT NULL,
	`subject` text,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`dedupe_key` text NOT NULL,
	FOREIGN KEY (`delivery_id`) REFERENCES `delivery`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_message_dedupe_key_unique` ON `outbox_message` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `outbox_created_idx` ON `outbox_message` (`created_at`);--> statement-breakpoint
CREATE INDEX `outbox_delivery_idx` ON `outbox_message` (`delivery_id`);--> statement-breakpoint
CREATE TABLE `vehicle` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`registration` text NOT NULL,
	`make` text NOT NULL,
	`model` text NOT NULL,
	`in_maintenance` integer DEFAULT false NOT NULL,
	`depot_location_id` integer NOT NULL,
	FOREIGN KEY (`depot_location_id`) REFERENCES `location`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vehicle_registration_unique` ON `vehicle` (`registration`);