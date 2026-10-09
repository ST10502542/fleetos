import Database from "better-sqlite3";

// Test isolation for e2e: every test that mutates state stages its OWN delivery (+ driver/vehicle) in the e2e DB
// and removes it afterwards, so no test consumes seeded rows another spec relies on. Needs workers: 1.
const E2E_DB = "./data/e2e.db";
const MIN = 60_000;

export type Staged = { id: number; reference: string; driverName: string; vehicleReg: string };
type Status = "scheduled" | "assigned" | "arrived" | "in_transit";

let seq = 0;

export function stage(opts: { status: Status; openException?: boolean; departInMin?: number; withCrew?: boolean }): Staged & { cleanup: () => void } {
  const db = new Database(E2E_DB);
  db.pragma("busy_timeout = 10000");
  const now = Date.now();
  ++seq;
  let reference = "";
  do reference = `FOS-${900000 + Math.floor(Math.random() * 99999)}`; // outside the seeded range
  while (db.prepare("select 1 from delivery where reference=?").get(reference));
  const loc = (code: string) => (db.prepare("select id from location where code=?").get(code) as { id: number }).id;
  const cust = (db.prepare("select id from customer order by id").get() as { id: number }).id;
  const tag = `${process.pid}${seq}`;
  const drv = db.prepare("insert into driver (name, phone) values (?, ?)").run(`E2E Driver ${tag}`, "+27000000000").lastInsertRowid as number;
  const veh = db.prepare("insert into vehicle (registration, make, model, in_maintenance, depot_location_id) values (?, 'E2E', 'Truck', 0, ?)").run(`E2E ${tag}`, loc("DCT")).lastInsertRowid as number;
  const crew = opts.status !== "scheduled";
  const depart = now + (opts.departInMin ?? 120) * MIN;
  const moving = opts.status === "arrived" || opts.status === "in_transit";
  const route = JSON.stringify([[28.0, -26.0], [28.1, -26.1]]);
  const id = db.prepare(
    `insert into delivery (reference, customer_id, driver_id, vehicle_id, container_number, container_size, container_type, pickup_location_id, destination_location_id,
       scheduled_departure_at, scheduled_delivery_at, instructions, status, version, created_at, assigned_at, dispatched_at, arrived_at,
       phase, route, route_km, pickup_km, planned_moving_ms, distance_km, phase_until, sim_cursor_at, next_check_at, check_index, lng, lat)
     values (@reference, @cust, @drv, @veh, 'E2EU1234567', '20ft', 'dry', @pickup, @dest,
       @depart, @due, 'e2e', @status, 1, @created, @assigned, @dispatched, @arrived,
       @phase, @route, @routeKm, 0, 480000, @km, @phaseUntil, @cursor, @nextCheck, 0, 28.1, -26.1)`,
  ).run({
    reference, cust, drv: crew ? drv : null, veh: crew ? veh : null, pickup: loc("DCT"), dest: loc("CDP"), depart, due: depart + 60 * MIN,
    status: opts.status, created: now - MIN, assigned: crew ? now - MIN : null, dispatched: moving ? now - 5 * MIN : null,
    arrived: opts.status === "arrived" ? now : null, phase: moving ? "to_destination" : null, route: moving ? route : null, routeKm: moving ? 10 : null,
    km: opts.status === "arrived" ? 10 : moving ? 5 : 0,
    // arrived: unload dwell far in the future, so only the dispatcher click delivers it
    phaseUntil: opts.status === "arrived" ? now + 60 * MIN : null, cursor: moving ? now : null, nextCheck: moving ? now + 60 * MIN : null,
  }).lastInsertRowid as number;
  db.prepare("insert into delivery_event (delivery_id, at, kind, label, dedupe_key) values (?, ?, 'created', 'Delivery created', ?)").run(id, now - MIN, `${id}:created`);
  if (opts.openException) {
    db.prepare("insert into delivery_exception (delivery_id, type, description, status, raised_at) values (?, 'breakdown', 'E2E staged breakdown', 'open', ?)").run(id, now - MIN);
  }
  db.close();

  const cleanup = () => {
    const c = new Database(E2E_DB);
    c.pragma("busy_timeout = 10000");
    c.transaction(() => {
      for (const t of ["delivery_event", "delivery_exception", "outbox_message"]) c.prepare(`delete from ${t} where delivery_id=?`).run(id);
      c.prepare("delete from delivery where id=?").run(id);
      // A test may have assigned other staged crews to other staged deliveries; those are removed by their own cleanup.
      c.prepare("delete from vehicle where id=? and not exists (select 1 from delivery where vehicle_id=?)").run(veh, veh);
      c.prepare("delete from driver where id=? and not exists (select 1 from delivery where driver_id=?)").run(drv, drv);
    })();
    c.close();
  };
  return { id, reference, driverName: `E2E Driver ${tag}`, vehicleReg: `E2E ${tag}`, cleanup };
}
