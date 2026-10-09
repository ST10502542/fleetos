import Database from "better-sqlite3";
import { expect, test, type Page } from "@playwright/test";
import { stage } from "./stage";

// SLICE-4 UI: create form (AC-S3-1..6, S3-11) and filterable deliveries list (AC-S9-1..5).
// Deliveries created through the form are removed afterwards so global KPI counts stay stable for other specs.
function removeDelivery(reference: string) {
  const db = new Database("./data/e2e.db");
  db.pragma("busy_timeout = 10000");
  const row = db.prepare("select id from delivery where reference=?").get(reference) as { id: number } | undefined;
  if (row) {
    db.transaction(() => {
      for (const t of ["delivery_event", "delivery_exception", "outbox_message"]) db.prepare(`delete from ${t} where delivery_id=?`).run(row.id);
      db.prepare("delete from delivery where id=?").run(row.id);
    })();
  }
  db.close();
}

async function fillBasics(page: Page, container: string) {
  await page.getByLabel("Customer").selectOption({ index: 1 });
  await page.getByLabel("Container number").fill(container);
  await page.getByLabel("Container size").selectOption("20ft");
  await page.getByLabel("Pickup").selectOption({ index: 1 });
  await page.getByLabel("Destination").selectOption({ index: 2 });
}

test.describe("New delivery form", () => {
  test("AC-S3-1/2/5: fields in order; driver+vehicle create lands on the delivery page as Assigned, container uppercased", async ({ page }) => {
    const s = stage({ status: "scheduled" }); // gives a free driver and vehicle
    let ref = "";
    try {
      await page.goto("/deliveries/new");
      await expect(page.getByRole("heading", { name: "New delivery" })).toBeVisible();
      const labels = await page.locator("form label").allInnerTexts();
      expect(labels.map((l) => l.replace(" (required)", ""))).toEqual([
        "Customer", "Driver", "Vehicle", "Container number", "Container size", "Container type", "Pickup", "Destination",
        "Scheduled departure", "Scheduled delivery", "Delivery instructions",
      ]);
      await fillBasics(page, "mscu1234567");
      await page.getByLabel("Driver").selectOption({ label: s.driverName });
      const vehicleValue = await page.getByLabel("Vehicle").locator("option", { hasText: s.vehicleReg }).getAttribute("value");
      await page.getByLabel("Vehicle").selectOption(vehicleValue!);
      await page.getByLabel("Delivery instructions").fill("<b>Gate 4</b>");
      await page.getByRole("button", { name: "Create delivery" }).click();
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      ref = page.url().split("/").pop()!;
      await expect(page.getByRole("heading", { name: ref })).toBeVisible();
      await expect(page.getByText("Assigned", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("MSCU1234567").first()).toBeVisible();
      await expect(page.getByText("<b>Gate 4</b>")).toBeVisible(); // plain text, not markup
    } finally {
      if (ref) removeDelivery(ref);
      s.cleanup();
    }
  });

  test("AC-S3-3: no driver or vehicle saves as Scheduled", async ({ page }) => {
    let ref = "";
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "TEMU7654321");
      await page.getByRole("button", { name: "Create delivery" }).click();
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      ref = page.url().split("/").pop()!;
      await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
    } finally {
      if (ref) removeDelivery(ref);
    }
  });

  test("AC-S3-5: invalid container number shows a field error and stays on the form", async ({ page }) => {
    await page.goto("/deliveries/new");
    await fillBasics(page, "MSC1234567");
    await page.getByRole("button", { name: "Create delivery" }).click();
    const err = page.getByText("Container number must be 4 letters followed by 7 digits");
    await expect(err).toBeVisible();
    await expect(page.getByLabel("Container number")).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/deliveries\/new$/);
    await expect(page.getByLabel("Container number")).toHaveValue("MSC1234567"); // input is kept
  });

  test("AC-S3-6/7: same pickup and destination, and delivery before departure, are rejected inline", async ({ page }) => {
    await page.goto("/deliveries/new");
    await fillBasics(page, "MSCU1234567");
    await page.getByLabel("Destination").selectOption({ index: 1 });
    await page.getByLabel("Scheduled delivery").fill("2020-01-01T08:00");
    await page.getByRole("button", { name: "Create delivery" }).click();
    await expect(page.getByText("Destination must differ from pickup")).toBeVisible();
    await expect(page.getByText("Delivery time must be after departure")).toBeVisible();
    await expect(page).toHaveURL(/\/deliveries\/new$/);
  });

  test("AC-S3-11: a double click creates exactly one delivery", async ({ page }) => {
    let ref = "";
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "TEMU1111111");
      await page.getByRole("button", { name: "Create delivery" }).dblclick();
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      ref = page.url().split("/").pop()!;
      const db = new Database("./data/e2e.db", { readonly: true });
      const n = (db.prepare("select count(*) c from delivery where container_number='TEMU1111111'").get() as { c: number }).c;
      db.close();
      expect(n).toBe(1);
    } finally {
      if (ref) removeDelivery(ref);
    }
  });

  test("360px: no horizontal scroll and the submit button is reachable", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/deliveries/new");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expect(page.getByRole("button", { name: "Create delivery" })).toBeVisible();
  });
});

test.describe("Deliveries list", () => {
  test("AC-S9-1/5: table rows show badges and link to the delivery page", async ({ page }) => {
    await page.goto("/deliveries");
    await expect(page.getByRole("heading", { name: "Deliveries", level: 1 })).toBeVisible();
    for (const h of ["Reference", "Customer", "Status", "Driver", "Vehicle", "Container", "Scheduled delivery", "Flags"]) {
      await expect(page.getByRole("columnheader", { name: h })).toBeVisible();
    }
    const first = page.getByRole("table").getByRole("link", { name: /^FOS-\d{6}$/ }).first();
    const ref = (await first.innerText()).trim();
    await first.click();
    await expect(page).toHaveURL(new RegExp(`/deliveries/${ref}$`));
  });

  test("AC-S9-2/3: status chip filters via the URL and survives reload", async ({ page }) => {
    await page.goto("/deliveries");
    await page.getByRole("navigation", { name: "Filter by status" }).getByRole("link", { name: "Delivered" }).click();
    await expect(page).toHaveURL(/\/deliveries\?status=delivered$/);
    const statusCells = page.getByRole("table").locator("tbody tr td:nth-child(3)");
    await expect(statusCells.first()).toBeVisible();
    for (const t of await statusCells.allInnerTexts()) expect(t.trim()).toBe("Delivered");
    await page.reload();
    await expect(page.getByRole("link", { name: "Delivered", exact: true })).toHaveAttribute("aria-current", "true");
    await expect(statusCells.first()).toHaveText(/Delivered/);
  });

  test("AC-S9-2: Delayed and Exception toggles combine with a status and clear again", async ({ page }) => {
    await page.goto("/deliveries?status=in_transit");
    await page.getByRole("link", { name: "Delayed", exact: true }).click();
    await expect(page).toHaveURL(/status=in_transit&delayed=1$/);
    await page.getByRole("link", { name: "Exception", exact: true }).click();
    await expect(page).toHaveURL(/status=in_transit&delayed=1&exception=1$/);
    await page.getByRole("link", { name: "Clear filters" }).first().click();
    await expect(page).toHaveURL(/\/deliveries$/);
  });

  test("AC-S9-4: an empty result shows No deliveries match with a Clear filters link", async ({ page }) => {
    await page.goto("/deliveries?status=delivered&delayed=1"); // a delivered job is never Delayed
    await expect(page.getByRole("heading", { name: "No deliveries match" })).toBeVisible();
    await page.getByRole("link", { name: "Clear filters" }).last().click();
    await expect(page).toHaveURL(/\/deliveries$/);
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("pagination: 25 per page, Previous disabled on page 1, Next/Previous links work, bad page clamps", async ({ page }) => {
    await page.goto("/deliveries");
    await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(25);
    await expect(page.locator("span[aria-disabled=true]", { hasText: "Previous" })).toBeVisible();
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/\/deliveries\?page=2$/);
    await expect(page.locator("span[aria-disabled=true]", { hasText: "Next" })).toBeVisible();
    await page.getByRole("link", { name: "Previous" }).click();
    await expect(page).toHaveURL(/\/deliveries$/);
    await page.goto("/deliveries?page=999&status=nope");
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("360px: stacked cards instead of the table, no horizontal scroll, reference links work", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/deliveries");
    await expect(page.getByRole("table")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const link = page.getByRole("list").getByRole("link", { name: /^FOS-\d{6}$/ }).first();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
  });

  test("AC-S9-2: ?exception=1 lists only rows with the Exception badge, including a staged open exception", async ({ page }) => {
    const s = stage({ status: "in_transit", openException: true });
    try {
      await page.goto("/deliveries?exception=1");
      const rows = page.getByRole("table").locator("tbody tr");
      const n = await rows.count();
      await expect(page.getByRole("table").getByRole("link", { name: s.reference })).toBeVisible();
      await expect(page.getByRole("table").getByText("Exception", { exact: true })).toHaveCount(n);
    } finally {
      s.cleanup();
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// QA additions: per-field validation, replayed createToken, stale driver/vehicle, notifications, list vs dashboard counts.
// ---------------------------------------------------------------------------------------------------------------------
type Row = { reference: string; customer: string; status: string; statusLabel: string; driver: string | null; vehicleReg: string | null;
  containerNumber: string; scheduledDeliveryLabel: string; delayed: boolean; hasOpenException: boolean };
type List = { rows: Row[]; total: number; page: number; pageSize: number; pageCount: number };
type Live = { kpis: { byStatus: Record<string, number>; delayed: number; openExceptions: number } };

function sql<T>(q: string, ...args: unknown[]): T[] {
  const db = new Database("./data/e2e.db", { readonly: true });
  db.pragma("busy_timeout = 10000");
  try { return db.prepare(q).all(...args) as T[]; } finally { db.close(); }
}
function exec(q: string, ...args: unknown[]) {
  const db = new Database("./data/e2e.db");
  db.pragma("busy_timeout = 10000");
  try { db.prepare(q).run(...args); } finally { db.close(); }
}
function removeByContainer(n: string) {
  for (const r of sql<{ reference: string }>("select reference from delivery where container_number=?", n)) removeDelivery(r.reference);
}
const submit = (page: Page) => page.getByRole("button", { name: "Create delivery" }).click();
const noValidate = (page: Page) => page.locator("form").evaluate((f) => ((f as HTMLFormElement).noValidate = true));
const pickCrew = async (page: Page, s: { driverName: string; vehicleReg: string }) => {
  await page.getByLabel("Driver").selectOption({ label: s.driverName });
  const v = await page.getByLabel("Vehicle").locator("option", { hasText: s.vehicleReg }).getAttribute("value");
  await page.getByLabel("Vehicle").selectOption(v!);
};

test.describe("QA: create validation (server-side, native validation bypassed)", () => {
  test("AC-S3-4: every required field blank -> one inline error per field, nothing saved", async ({ page }) => {
    const before = sql<{ c: number }>("select count(*) c from delivery")[0].c;
    await page.goto("/deliveries/new");
    await noValidate(page);
    await page.getByLabel("Scheduled departure").fill("");
    await page.getByLabel("Scheduled delivery").fill("");
    await submit(page);
    await expect(page.getByLabel("Container number")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#containerNumber-err")).toHaveText("Container number is required");
    for (const m of ["Customer is required", "Container size is required", "Pickup is required",
      "Destination is required", "Scheduled departure is required", "Scheduled delivery is required"]) {
      await expect(page.getByText(m).first()).toBeVisible();
    }
    await expect(page).toHaveURL(/\/deliveries\/new$/);
    expect(sql<{ c: number }>("select count(*) c from delivery")[0].c).toBe(before);
  });

  for (const [why, value] of [["too few digits", "MSCU123456"], ["too many digits", "MSCU12345678"], ["3 letters", "MSC1234567"],
    ["5 letters", "MSCUU123456"], ["embedded space", "MSCU 123456"], ["hyphen", "MSCU-1234567"], ["digit among letters", "MS1U1234567"]] as const) {
    test(`AC-S3-5: container "${value}" (${why}) is rejected, nothing saved`, async ({ page }) => {
      await page.goto("/deliveries/new");
      await fillBasics(page, value);
      await noValidate(page);
      await submit(page);
      await expect(page.getByText("Container number must be 4 letters followed by 7 digits")).toBeVisible();
      await expect(page).toHaveURL(/\/deliveries\/new$/);
      expect(sql("select 1 from delivery where container_number=?", value.toUpperCase())).toHaveLength(0);
    });
  }

  test("AC-S3-5: lowercase is stored uppercase in the database", async ({ page }) => {
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "qazz7777777");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      expect(sql("select 1 from delivery where container_number='QAZZ7777777'")).toHaveLength(1);
      expect(sql("select 1 from delivery where container_number='qazz7777777'")).toHaveLength(0);
    } finally { removeByContainer("QAZZ7777777"); }
  });

  test("AC-S3-7: delivery time equal to departure is rejected too", async ({ page }) => {
    await page.goto("/deliveries/new");
    await fillBasics(page, "QAZZ1000001");
    await page.getByLabel("Scheduled departure").fill("2030-01-01T08:00");
    await page.getByLabel("Scheduled delivery").fill("2030-01-01T08:00");
    await submit(page);
    await expect(page.getByText("Delivery time must be after departure")).toBeVisible();
    expect(sql("select 1 from delivery where container_number='QAZZ1000001'")).toHaveLength(0);
  });

  test("AC-S3-7: delivery one minute after departure is accepted", async ({ page }) => {
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ1000002");
      await page.getByLabel("Scheduled departure").fill("2030-01-01T08:00");
      await page.getByLabel("Scheduled delivery").fill("2030-01-01T08:01");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
    } finally { removeByContainer("QAZZ1000002"); }
  });

  test("AC-S3-9: instructions of exactly 1000 chars save; 1001 (maxlength removed) is rejected", async ({ page }) => {
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ1000003");
      await page.getByLabel("Delivery instructions").fill("a".repeat(1000));
      await expect(page.getByText("1000 / 1000")).toBeVisible();
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      expect(sql<{ l: number }>("select length(instructions) l from delivery where container_number='QAZZ1000003'")[0].l).toBe(1000);
    } finally { removeByContainer("QAZZ1000003"); }

    await page.goto("/deliveries/new");
    await fillBasics(page, "QAZZ1000004");
    await page.getByLabel("Delivery instructions").evaluate((t) => t.removeAttribute("maxlength"));
    await page.getByLabel("Delivery instructions").fill("a".repeat(1001));
    await submit(page);
    await expect(page.getByText("Instructions can be at most 1000 characters")).toBeVisible();
    expect(sql("select 1 from delivery where container_number='QAZZ1000004'")).toHaveLength(0);
  });

  test("AC-S3-9: markup in instructions is rendered as text, never as an element or script", async ({ page }) => {
    const raw = `<script>window.__pwn=1</script><img src=x onerror="window.__pwn=2">`;
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ1000005");
      await page.getByLabel("Delivery instructions").fill(raw);
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      await expect(page.getByText(raw)).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __pwn?: number }).__pwn)).toBeUndefined();
      expect(await page.locator("main img[src='x']").count()).toBe(0);
    } finally { removeByContainer("QAZZ1000005"); }
  });

  test("unknown customer id (tampered form) is rejected and nothing saved", async ({ page }) => {
    await page.goto("/deliveries/new");
    await fillBasics(page, "QAZZ1000006");
    await page.locator("#customerId").evaluate((s) => {
      const o = document.createElement("option");
      o.value = "999999";
      o.text = "x";
      s.appendChild(o);
      (s as HTMLSelectElement).value = "999999";
    });
    await submit(page);
    await expect(page).toHaveURL(/\/deliveries\/new$/);
    expect(sql("select 1 from delivery where container_number='QAZZ1000006'")).toHaveLength(0);
  });
});

test.describe("QA: create idempotency, availability and notifications", () => {
  test("AC-S3-11: replaying the exact same server-action POST (same createToken) adds no second row", async ({ page, request }) => {
    let captured: { url: string; action: string; type: string; body: Buffer } | null = null;
    page.on("request", (r) => {
      const h = r.headers();
      if (r.method() === "POST" && h["next-action"] && !captured) captured = { url: r.url(), action: h["next-action"], type: h["content-type"], body: r.postDataBuffer()! };
    });
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ2000001");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      expect(captured).not.toBeNull();
      const c = captured!;
      const replay = await request.post(c.url, { headers: { "next-action": c.action, "content-type": c.type }, data: c.body });
      expect(replay.status()).toBeLessThan(500);
      expect(sql("select 1 from delivery where container_number='QAZZ2000001'")).toHaveLength(1);
    } finally { removeByContainer("QAZZ2000001"); }
  });

  test("AC-S3-8: pickers never offer a busy driver, a busy vehicle or a maintenance vehicle", async ({ page }) => {
    const busy = stage({ status: "assigned" });
    const maint = stage({ status: "scheduled" });
    exec("update vehicle set in_maintenance=1 where registration=?", maint.vehicleReg);
    try {
      await page.goto("/deliveries/new");
      const drivers = (await page.locator("#driverId option").allInnerTexts()).join("|");
      const vehicles = (await page.locator("#vehicleId option").allInnerTexts()).join("|");
      expect(drivers).not.toContain(busy.driverName);
      expect(vehicles).not.toContain(busy.vehicleReg);
      expect(vehicles).not.toContain(maint.vehicleReg);
      expect(drivers).toContain(maint.driverName); // a free driver is still offered
    } finally { busy.cleanup(); maint.cleanup(); }
  });

  test("AC-S3-8: driver and vehicle booked elsewhere after the form opened -> both inline errors, nothing saved", async ({ page }) => {
    const free = stage({ status: "scheduled" });
    const thief = stage({ status: "scheduled" });
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ3000001");
      await pickCrew(page, free);
      exec("update delivery set driver_id=(select id from driver where name=?), vehicle_id=(select id from vehicle where registration=?), status='assigned' where id=?",
        free.driverName, free.vehicleReg, thief.id);
      await submit(page);
      await expect(page.getByText("Driver is no longer available")).toBeVisible();
      await expect(page.getByText("Vehicle is no longer available")).toBeVisible();
      await expect(page).toHaveURL(/\/deliveries\/new$/);
      expect(sql("select 1 from delivery where container_number='QAZZ3000001'")).toHaveLength(0);
    } finally { thief.cleanup(); free.cleanup(); removeByContainer("QAZZ3000001"); }
  });

  test("AC-S3-8: vehicle put into Maintenance after the form opened is rejected; clearing the crew then succeeds as Scheduled", async ({ page }) => {
    const free = stage({ status: "scheduled" });
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ3000002");
      await pickCrew(page, free);
      exec("update vehicle set in_maintenance=1 where registration=?", free.vehicleReg);
      await submit(page);
      await expect(page.getByText("Vehicle is no longer available")).toBeVisible();
      expect(sql("select 1 from delivery where container_number='QAZZ3000002'")).toHaveLength(0);
      await page.getByLabel("Driver").selectOption("");
      await page.getByLabel("Vehicle").selectOption("");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
    } finally { free.cleanup(); removeByContainer("QAZZ3000002"); }
  });

  test("AC-S3-10: Assigned create writes created+assigned events and driver WhatsApp + customer email; Scheduled writes neither", async ({ page, request }) => {
    const s = stage({ status: "scheduled" });
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ4000001");
      await pickCrew(page, s);
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      const ref = page.url().split("/").pop()!;
      const out = sql<{ channel: string; recipient_role: string; body: string }>(
        "select channel, recipient_role, body from outbox_message where delivery_id=(select id from delivery where reference=?)", ref);
      expect(out.map((o) => `${o.recipient_role}:${o.channel}`).sort()).toEqual(["customer:email", "driver:whatsapp"]);
      for (const o of out) { expect(o.body).toContain(ref); expect(o.body).toContain("QAZZ4000001"); }
      const d = await (await request.get(`/api/deliveries/${ref}`)).json();
      const tl = d.timeline as { label: string; kind: string }[];
      expect(tl[0].label).toBe("Delivery created");
      expect(tl.some((t) => t.label.startsWith("Driver assigned"))).toBe(true);
      expect(tl.filter((t) => t.kind === "notification")).toHaveLength(2);
      await expect(page.getByText("Delivery created").first()).toBeVisible();
      await expect(page.getByText(/Driver assigned/).first()).toBeVisible();
    } finally { removeByContainer("QAZZ4000001"); s.cleanup(); }

    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ4000002");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      const ref = page.url().split("/").pop()!;
      expect(sql("select 1 from outbox_message where delivery_id=(select id from delivery where reference=?)", ref)).toHaveLength(0);
      const d = await (await request.get(`/api/deliveries/${ref}`)).json();
      expect((d.timeline as { label: string }[]).map((t) => t.label)).toEqual(["Delivery created"]);
    } finally { removeByContainer("QAZZ4000002"); }
  });

  test("AC-S3-2: the new delivery is first in the list and references are unique", async ({ page, request }) => {
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ5000001");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      const ref = page.url().split("/").pop()!;
      const list = (await (await request.get("/api/deliveries")).json()) as List;
      expect(list.rows[0].reference).toBe(ref);
      expect(new Set(list.rows.map((r) => r.reference)).size).toBe(list.rows.length);
      await page.goto("/deliveries");
      const first = page.getByRole("table").locator("tbody tr").first();
      await expect(first).toContainText(ref);
      await expect(first).toContainText("QAZZ5000001");
    } finally { removeByContainer("QAZZ5000001"); }
  });
});

test.describe("QA: GET /api/deliveries and the list vs the dashboard", () => {
  const get = async (request: import("@playwright/test").APIRequestContext, q = "") => {
    const res = await request.get(`/api/deliveries${q}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    return (await res.json()) as List;
  };
  const refs = (rows: Row[]) => rows.map((r) => r.reference).sort();

  test("AC-S9-1: API row shape matches what the table shows", async ({ page, request }) => {
    const l = await get(request);
    expect(l.pageSize).toBe(25);
    const r = l.rows[0];
    for (const k of ["reference", "customer", "status", "statusLabel", "driver", "vehicleReg", "containerNumber", "scheduledDeliveryLabel", "delayed", "hasOpenException"]) expect(r).toHaveProperty(k);
    await page.goto("/deliveries");
    const row = page.getByRole("table").locator("tbody tr").first();
    for (const t of [r.reference, r.customer, r.statusLabel, r.containerNumber, r.scheduledDeliveryLabel]) await expect(row).toContainText(t);
  });

  for (const [name, q, pick] of [
    ["scheduled", "?status=scheduled", (k: Live["kpis"]) => k.byStatus.scheduled],
    ["assigned", "?status=assigned", (k: Live["kpis"]) => k.byStatus.assigned],
    ["in_transit", "?status=in_transit", (k: Live["kpis"]) => k.byStatus.in_transit],
    ["arrived", "?status=arrived", (k: Live["kpis"]) => k.byStatus.arrived],
    ["delivered", "?status=delivered", (k: Live["kpis"]) => k.byStatus.delivered],
    ["delayed", "?delayed=1", (k: Live["kpis"]) => k.delayed],
    ["exception", "?exception=1", (k: Live["kpis"]) => k.openExceptions],
  ] as const) {
    test(`AC-S7-8/S9-2: dashboard KPI "${name}" count equals the list total behind its link`, async ({ page, request }) => {
      await page.goto("/");
      const link = page.locator(`a[href='/deliveries${q}']`);
      await expect(link).toBeVisible();
      let kpi = -1, total = -2;
      for (let i = 0; i < 8 && kpi !== total; i++) { // the simulation may tick between the two reads
        kpi = pick(((await (await request.get("/api/live")).json()) as Live).kpis);
        total = (await get(request, q)).total;
      }
      expect(total).toBe(kpi);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/deliveries${q.replace("?", "\\?")}$`));
      if (total === 0) await expect(page.getByRole("heading", { name: "No deliveries match" })).toBeVisible();
      else await expect(page.getByRole("navigation", { name: "Pagination" })).toContainText(/of \d+/);
    });
  }

  test("AC-S9-2: filter results match exactly (each status, delayed, exception, AND-combinations)", async ({ request }) => {
    const collect = async (q: string) => {
      const first = await get(request, q);
      const rows = [...first.rows];
      for (let p = 2; p <= first.pageCount; p++) rows.push(...(await get(request, `${q}${q ? "&" : "?"}page=${p}`)).rows);
      return rows;
    };
    const everything = await collect("");
    expect(new Set(everything.map((r) => r.reference)).size).toBe(everything.length);
    for (const s of ["scheduled", "assigned", "in_transit", "arrived", "delivered"]) {
      expect(refs(await collect(`?status=${s}`)), s).toEqual(refs(everything.filter((r) => r.status === s)));
    }
    expect(refs(await collect("?delayed=1"))).toEqual(refs(everything.filter((r) => r.delayed)));
    expect(refs(await collect("?exception=1"))).toEqual(refs(everything.filter((r) => r.hasOpenException)));
    expect(refs(await collect("?delayed=1&exception=1"))).toEqual(refs(everything.filter((r) => r.delayed && r.hasOpenException)));
    expect(refs(await collect("?status=in_transit&delayed=1"))).toEqual(refs(everything.filter((r) => r.status === "in_transit" && r.delayed)));
    expect(everything.filter((r) => r.status === "delivered").every((r) => !r.delayed)).toBe(true);
  });

  test("AC-S7-8: list flags agree with the delivery detail for flagged rows", async ({ request }) => {
    const flagged = (await get(request, "?delayed=1")).rows.slice(0, 5).concat((await get(request, "?exception=1")).rows.slice(0, 5));
    for (const r of flagged) {
      const d = await (await request.get(`/api/deliveries/${r.reference}`)).json();
      if (r.delayed) expect(d.delayed, r.reference).toBe(true);
      if (r.hasOpenException) expect((d.exceptions as { status: string }[]).some((x) => x.status === "open"), r.reference).toBe(true);
    }
  });

  test("pagination boundaries: pages partition the set newest-first; page 0/negative/junk -> 1; beyond the end clamps to last", async ({ request }) => {
    const p1 = await get(request);
    expect(p1.page).toBe(1);
    expect(p1.pageCount).toBe(Math.max(1, Math.ceil(p1.total / 25)));
    expect(p1.rows).toHaveLength(Math.min(25, p1.total));
    for (const bad of ["0", "-3", "abc", "1.5", ""]) expect((await get(request, `?page=${bad}`)).page, bad).toBe(1);
    const last = await get(request, "?page=999");
    expect(last.page).toBe(p1.pageCount);
    expect(last.rows).toHaveLength(p1.total - 25 * (p1.pageCount - 1));
    const seen: string[] = [];
    for (let p = 1; p <= p1.pageCount; p++) seen.push(...(await get(request, `?page=${p}`)).rows.map((r) => r.reference));
    expect(seen).toHaveLength(p1.total);
    expect(new Set(seen).size).toBe(p1.total);
    expect([...seen].sort().reverse()).toEqual(seen); // reference desc == newest first
  });

  test("pagination UI: ranges, last-page end, filter change resets to page 1", async ({ page, request }) => {
    const p1 = await get(request);
    expect(p1.pageCount, "seed has 40 rows -> 2 pages").toBeGreaterThanOrEqual(2);
    await page.goto("/deliveries");
    const nav = page.getByRole("navigation", { name: "Pagination" });
    await expect(nav).toContainText(`1-25 of ${p1.total}`);
    await page.getByRole("link", { name: "Next" }).click();
    await expect(nav).toContainText(`26-${Math.min(50, p1.total)} of ${p1.total}`);
    await page.getByRole("navigation", { name: "Filter by status" }).getByRole("link", { name: "Delivered" }).click();
    await expect(page).toHaveURL(/\/deliveries\?status=delivered$/); // page param dropped
  });

  test("invalid status falls back to All (API and UI); junk filter values are ignored", async ({ page, request }) => {
    const all = await get(request);
    for (const q of ["?status=bogus", "?status=DELIVERED", "?status=", "?status=delivered%27%20OR%201=1", "?delayed=yes&exception=true"]) {
      expect((await get(request, q)).total, q).toBe(all.total);
    }
    await page.goto("/deliveries?status=bogus");
    await expect(page.getByRole("heading", { name: "Deliveries", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "All", exact: true })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("link", { name: "Clear filters" })).toHaveCount(0);
    await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(Math.min(25, all.total));
  });

  test("AC-S9-3: a filtered URL opened in a brand-new browser context shows the same filter state and only matching rows", async ({ browser, baseURL, request }) => {
    const ctx = await browser.newContext({ baseURL });
    const p = await ctx.newPage();
    await p.goto("/deliveries?status=in_transit&delayed=1");
    await expect(p.getByRole("link", { name: "In transit", exact: true })).toHaveAttribute("aria-current", "true");
    await expect(p.getByRole("link", { name: "Delayed", exact: true })).toHaveAttribute("aria-current", "true");
    const shown = (await p.getByRole("table").locator("tbody tr td:first-child").allInnerTexts().catch(() => [])).map((t) => t.trim());
    await ctx.close();
    const everything = (await get(request, "?status=in_transit&delayed=1")).rows.map((r) => r.reference);
    for (const r of shown) expect(everything, r).toContain(r); // simulation may only shrink/grow the set slightly between reads
  });

  test("AC-S9-4: impossible combination -> empty API result and the friendly empty state, no table", async ({ page, request }) => {
    const l = await get(request, "?status=delivered&exception=1&delayed=1");
    expect(l).toMatchObject({ total: 0, rows: [], pageCount: 1 });
    await page.goto("/deliveries?status=delivered&exception=1&delayed=1");
    await expect(page.getByText("No deliveries match")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("AC-S9-1/5: unassigned crew shows 'Unassigned' for a scheduled row, and its link opens the delivery", async ({ page }) => {
    const s = stage({ status: "scheduled" });
    try {
      await page.goto("/deliveries?status=scheduled");
      const row = page.getByRole("table").locator("tbody tr", { hasText: s.reference });
      await expect(row).toContainText("Unassigned");
      await row.getByRole("link", { name: s.reference }).click();
      await expect(page).toHaveURL(new RegExp(`/deliveries/${s.reference}$`));
    } finally { s.cleanup(); }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Round 2: Back-then-resubmit, picker refresh after a rejection, focus management, blank container, responsive switch.
// ---------------------------------------------------------------------------------------------------------------------
test.describe("QA round 2", () => {
  test("AC-S3-11: create -> browser Back -> edit the container -> submit creates a SECOND delivery (per-instance token)", async ({ page }) => {
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ5000001");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      const first = page.url().split("/").pop()!;
      await page.goBack();
      await expect(page).toHaveURL(/\/deliveries\/new$/);
      await expect(page.getByRole("button", { name: "Create delivery" })).toBeEnabled();
      await page.getByLabel("Container number").fill("QAZZ5000002");
      await page.getByLabel("Customer").selectOption({ index: 1 });
      await page.getByLabel("Container size").selectOption("20ft");
      await page.getByLabel("Pickup").selectOption({ index: 1 });
      await page.getByLabel("Destination").selectOption({ index: 2 });
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      expect(page.url().split("/").pop()).not.toBe(first);
      expect(sql("select 1 from delivery where container_number in ('QAZZ5000001','QAZZ5000002')")).toHaveLength(2);
      expect(sql("select 1 from delivery where container_number='QAZZ5000002'")).toHaveLength(1);
    } finally { removeByContainer("QAZZ5000001"); removeByContainer("QAZZ5000002"); }
  });

  test("AC-S3-8: after a busy-driver rejection the pickers refresh and the now-busy driver and vehicle disappear", async ({ page }) => {
    const free = stage({ status: "scheduled" });
    const thief = stage({ status: "scheduled" });
    try {
      await page.goto("/deliveries/new");
      await fillBasics(page, "QAZZ5000003");
      await pickCrew(page, free);
      await expect(page.locator("#driverId option", { hasText: free.driverName })).toHaveCount(1);
      exec("update delivery set driver_id=(select id from driver where name=?), vehicle_id=(select id from vehicle where registration=?), status='assigned' where id=?",
        free.driverName, free.vehicleReg, thief.id);
      await submit(page);
      await expect(page.getByText("Driver is no longer available")).toBeVisible();
      await expect(page.locator("#driverId option", { hasText: free.driverName })).toHaveCount(0);
      await expect(page.locator("#vehicleId option", { hasText: free.vehicleReg })).toHaveCount(0);
      expect(sql("select 1 from delivery where container_number='QAZZ5000003'")).toHaveLength(0);
      // other form input survives the refresh, and the dispatcher can still save as Scheduled
      await expect(page.getByLabel("Container number")).toHaveValue("QAZZ5000003");
      await page.getByLabel("Driver").selectOption("");
      await page.getByLabel("Vehicle").selectOption("");
      await submit(page);
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
    } finally { thief.cleanup(); free.cleanup(); removeByContainer("QAZZ5000003"); }
  });

  test("focus lands on the first invalid field after a server rejection (first of several, then a single later one)", async ({ page }) => {
    await page.goto("/deliveries/new");
    await noValidate(page);
    await submit(page);
    await expect(page.getByLabel("Customer")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Customer")).toBeFocused(); // first invalid in DOM order, container is also invalid
    await page.getByLabel("Customer").selectOption({ index: 1 });
    await page.getByLabel("Container size").selectOption("20ft");
    await page.getByLabel("Pickup").selectOption({ index: 1 });
    await page.getByLabel("Destination").selectOption({ index: 2 });
    await submit(page);
    await expect(page.getByLabel("Container number")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Container number")).toBeFocused();
    await expect(page.getByLabel("Customer")).not.toHaveAttribute("aria-invalid", "true");
  });

  test("AC-S3-4: a blank container number says 'Container number is required'; a bad one keeps the format message", async ({ page }) => {
    await page.goto("/deliveries/new");
    await noValidate(page);
    await page.getByLabel("Customer").selectOption({ index: 1 });
    await page.getByLabel("Container size").selectOption("20ft");
    await page.getByLabel("Pickup").selectOption({ index: 1 });
    await page.getByLabel("Destination").selectOption({ index: 2 });
    await submit(page);
    await expect(page.locator("#containerNumber-err")).toHaveText("Container number is required");
    await page.getByLabel("Container number").fill("   "); // whitespace only is blank too
    await submit(page);
    await expect(page.locator("#containerNumber-err")).toHaveText("Container number is required");
    await page.getByLabel("Container number").fill("MSC12");
    await submit(page);
    await expect(page.locator("#containerNumber-err")).toContainText("4 letters followed by 7 digits");
    expect(sql("select 1 from delivery where container_number in ('', 'MSC12')")).toHaveLength(0);
  });

  for (const [width, mode] of [[360, "cards"], [768, "cards"], [1023, "cards"], [1024, "table"], [1440, "table"]] as const) {
    test(`list at ${width}px shows ${mode} and no horizontal page scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/deliveries");
      await expect(page.getByRole("heading", { name: "Deliveries", level: 1 })).toBeVisible();
      if (mode === "table") {
        await expect(page.getByRole("table")).toBeVisible();
        await expect(page.locator("ul.grid").first()).toBeHidden();
      } else {
        await expect(page.getByRole("table")).toHaveCount(0); // display:none -> not in the accessibility tree
        await expect(page.locator("ul.grid").first()).toBeVisible();
        await expect(page.locator("ul.grid li").first()).toBeVisible();
      }
      const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, inner: window.innerWidth }));
      expect(w.doc).toBeLessThanOrEqual(width);
      expect(w.body).toBeLessThanOrEqual(width);
      expect(w.inner).toBe(width);
    });
  }
});
