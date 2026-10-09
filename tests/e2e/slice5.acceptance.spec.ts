import Database from "better-sqlite3";
import { expect, test } from "@playwright/test";
import { pdfText } from "../pdf-text";
import { stage } from "./stage";

// SLICE-5 UI: outbox page (AC-S6-2/3/4) and PDF job sheet (AC-S8-1). Staged delivery + its own outbox rows; removed by stage cleanup.
function addMessages(deliveryId: number) {
  const db = new Database("./data/e2e.db");
  db.pragma("busy_timeout = 10000");
  const now = Date.now();
  const ins = db.prepare(
    "insert into outbox_message (delivery_id, channel, recipient_role, recipient_name, recipient_address, subject, body, created_at, dedupe_key) values (?,?,?,?,?,?,?,?,?)",
  );
  ins.run(deliveryId, "email", "customer", "E2E Customer", "cust@example.test", "E2E subject", "Hello <b>bold</b>\nsecond line", now - 2000, `e2e:${deliveryId}:1`);
  ins.run(deliveryId, "whatsapp", "driver", "E2E Driver", "+27000000000", null, "Please collect container", now - 1000, `e2e:${deliveryId}:2`);
  db.close();
}

test("outbox renders an email card and a WhatsApp bubble as text, filters by URL, and links to the delivery", async ({ page }) => {
  const st = stage({ status: "assigned" });
  try {
    addMessages(st.id);
    await page.goto(`/outbox?delivery=${st.reference}`);
    await expect(page.getByRole("heading", { level: 1, name: "Outbox" })).toBeVisible();
    const email = page.getByRole("article", { name: "Email to E2E Customer" });
    await expect(email.getByText("E2E subject")).toBeVisible();
    await expect(email.getByText("cust@example.test")).toBeVisible();
    await expect(email.getByText("Hello <b>bold</b>", { exact: false })).toBeVisible(); // literal text, not markup
    await expect(email.locator("b")).toHaveCount(0);
    await expect(page.getByRole("article", { name: "WhatsApp to E2E Driver" }).getByText("Please collect container")).toBeVisible();

    await page.getByRole("link", { name: "WhatsApp", exact: true }).click();
    await expect(page).toHaveURL(/channel=whatsapp/);
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("link", { name: "Customer", exact: true }).click();
    await expect(page.getByRole("heading", { name: "No messages" })).toBeVisible();
    await page.getByRole("link", { name: "Clear filters" }).first().click();
    await expect(page).toHaveURL(/\/outbox$/);

    await page.goto(`/outbox?delivery=${st.reference}&role=customer`);
    await expect(page.getByRole("article")).toHaveCount(1);
    await page.getByRole("article").getByRole("link", { name: st.reference }).click();
    await expect(page).toHaveURL(new RegExp(`/deliveries/${st.reference}$`));
  } finally {
    st.cleanup();
  }
});

test("outbox has no horizontal page scroll at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/outbox");
  await expect(page.getByRole("heading", { level: 1, name: "Outbox" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("delivery page links to the PDF job sheet and the filtered outbox", async ({ page, request }) => {
  const st = stage({ status: "assigned" });
  try {
    addMessages(st.id);
    await page.goto(`/deliveries/${st.reference}`);
    const pdf = page.getByRole("link", { name: "Download job sheet (PDF)" });
    await expect(pdf).toHaveAttribute("href", `/api/deliveries/${st.reference}/pdf`);
    await expect(pdf).toHaveAttribute("download", "");
    const res = await request.get(`/api/deliveries/${st.reference}/pdf`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");

    const msgs = page.getByRole("link", { name: /^Messages \(2\)$/ });
    await expect(msgs).toBeVisible();
    await msgs.click();
    await expect(page).toHaveURL(new RegExp(`/outbox\\?delivery=${st.reference}$`));
    await expect(page.getByRole("article")).toHaveCount(2);
  } finally {
    st.cleanup();
  }
});

test("unknown PDF reference is a 404", async ({ request }) => {
  expect((await request.get("/api/deliveries/FOS-999999/pdf")).status()).toBe(404);
});

// ---- QA round 2: outbox ordering/filter combos/notification matrix, PDF content ----
function sql<T = Record<string, unknown>>(q: string, ...args: unknown[]): T[] {
  const db = new Database("./data/e2e.db");
  db.pragma("busy_timeout = 10000");
  try {
    return db.prepare(q).all(...args) as T[];
  } finally {
    db.close();
  }
}
function run(q: string, ...args: unknown[]) {
  const db = new Database("./data/e2e.db");
  db.pragma("busy_timeout = 10000");
  try {
    db.prepare(q).run(...args);
  } finally {
    db.close();
  }
}

const squash = (s: string) => s.replace(/\s+/g, "");
async function getPdf(request: import("@playwright/test").APIRequestContext, ref: string) {
  const res = await request.get(`/api/deliveries/${ref}/pdf`);
  expect(res.status()).toBe(200);
  const body = await res.body();
  return { res, body, text: pdfText(body) };
}

test.describe("Outbox (QA round 2)", () => {
  test("AC-S6-4: newest first, regardless of insertion order", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      const now = Date.now();
      const ins = (n: number, ch: string, name: string, at: number) =>
        run(
          "insert into outbox_message (delivery_id, channel, recipient_role, recipient_name, recipient_address, subject, body, created_at, dedupe_key) values (?,?,?,?,?,?,?,?,?)",
          st.id, ch, "customer", name, "x@example.test", ch === "email" ? "s" : null, `body ${n}`, at, `ord:${st.id}:${n}`,
        );
      ins(1, "email", "Mid", now - 5000); // inserted first but not newest
      ins(2, "whatsapp", "Newest", now - 1000);
      ins(3, "email", "Oldest", now - 9000);
      await page.goto(`/outbox?delivery=${st.reference}`);
      const labels = await page.getByRole("article").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
      expect(labels).toEqual(["WhatsApp to Newest", "Email to Mid", "Email to Oldest"]);
    } finally {
      st.cleanup();
    }
  });

  test("AC-S6-4: channel + role + delivery filters combine (AND); another delivery's messages are excluded", async ({ page }) => {
    const a = stage({ status: "assigned" });
    const b = stage({ status: "assigned" });
    try {
      addMessages(a.id);
      addMessages(b.id);
      await page.goto(`/outbox?delivery=${a.reference}&channel=whatsapp&role=driver`);
      await expect(page.getByRole("article")).toHaveCount(1);
      await expect(page.getByRole("article").getByRole("link", { name: a.reference })).toBeVisible();
      await page.goto(`/outbox?delivery=${a.reference}&channel=email&role=driver`);
      await expect(page.getByRole("heading", { name: "No messages" })).toBeVisible();
      await page.goto(`/outbox?delivery=${a.reference}&channel=email`);
      await expect(page.getByRole("article")).toHaveCount(1);
      await expect(page.getByRole("article", { name: "Email to E2E Customer" })).toBeVisible();
      // unknown delivery, and a hostile value: empty state, no error page
      for (const bad of ["FOS-999999", encodeURIComponent("' or 1=1 --")]) {
        await page.goto(`/outbox?delivery=${bad}`);
        await expect(page.getByRole("heading", { level: 1, name: "Outbox" })).toBeVisible();
        await expect(page.getByRole("heading", { name: "No messages" })).toBeVisible();
      }
    } finally {
      a.cleanup();
      b.cleanup();
    }
  });

  test("AC-S6-1/2/3/7: a delivery created with a crew shows its notifications in the outbox, linked from the delivery page", async ({ page }) => {
    const crew = stage({ status: "scheduled" });
    let ref = "";
    try {
      await page.goto("/deliveries/new");
      await page.getByLabel("Customer").selectOption({ index: 1 });
      await page.getByLabel("Driver").selectOption({ label: crew.driverName });
      const v = await page.getByLabel("Vehicle").locator("option", { hasText: crew.vehicleReg }).getAttribute("value");
      await page.getByLabel("Vehicle").selectOption(v!);
      await page.getByLabel("Container number").fill("msku7654321");
      await page.getByLabel("Container size").selectOption("20ft");
      await page.getByLabel("Pickup").selectOption({ index: 1 });
      await page.getByLabel("Destination").selectOption({ index: 2 });
      await page.getByRole("button", { name: "Create delivery" }).click();
      await expect(page).toHaveURL(/\/deliveries\/FOS-\d{6}$/);
      ref = page.url().split("/").pop()!;

      // delivery page -> Messages link -> exactly the Assigned pair: customer email + driver WhatsApp
      await page.getByRole("link", { name: /^Messages \(2\)$/ }).click();
      await expect(page).toHaveURL(new RegExp(`/outbox\\?delivery=${ref}$`));
      await expect(page.getByRole("article")).toHaveCount(2);
      const email = page.locator('article[aria-label^="Email to"]');
      const wa = page.locator('article[aria-label^="WhatsApp to"]');
      await expect(email).toHaveCount(1);
      await expect(wa).toHaveCount(1);
      // AC-S6-2: recipient name + address, subject (email only), reference, created time
      await expect(email.locator("dt", { hasText: "Subject" })).toBeVisible();
      await expect(email.getByText("@")).not.toHaveCount(0);
      await expect(wa.locator("dt")).toHaveCount(0);
      await expect(wa.getByText(/\+27/)).toBeVisible();
      await expect(wa.getByText(crew.driverName)).toBeVisible();
      for (const a of [email, wa]) {
        await expect(a.getByRole("link", { name: ref })).toBeVisible();
        await expect(a.locator("footer")).toContainText(/\d/); // created time label
        // AC-S6-3: body carries reference and container number
        await expect(a).toContainText(ref);
        await expect(a).toContainText("MSKU7654321");
      }
      // driver message announces the new job and carries the PDF link (AC-S6-1)
      await expect(wa).toContainText(/new job/i);
      await expect(wa).toContainText(/pdf/i);
    } finally {
      if (ref) {
        const r = sql<{ id: number }>("select id from delivery where reference=?", ref)[0];
        if (r) for (const t of ["delivery_event", "delivery_exception", "outbox_message"]) run(`delete from ${t} where delivery_id=?`, r.id);
        run("delete from delivery where reference=?", ref);
      }
      crew.cleanup();
    }
  });

  test("AC-S6-7: delivery with no messages shows Messages (0) and an empty outbox", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      await page.goto(`/deliveries/${st.reference}`);
      await page.getByRole("link", { name: /^Messages \(0\)$/ }).click();
      await expect(page.getByRole("heading", { name: "No messages" })).toBeVisible();
    } finally {
      st.cleanup();
    }
  });

  test("AC-S6-4: a malicious message body is shown as text (script/img never execute)", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      const dialogs: string[] = [];
      page.on("dialog", (d) => { dialogs.push(d.message()); void d.dismiss(); });
      run(
        "insert into outbox_message (delivery_id, channel, recipient_role, recipient_name, recipient_address, subject, body, created_at, dedupe_key) values (?,?,?,?,?,?,?,?,?)",
        st.id, "email", "customer", "Evil", "e@example.test", "<img src=x onerror=alert(1)>", "<script>alert(2)</script>", Date.now(), `xss:${st.id}`,
      );
      await page.goto(`/outbox?delivery=${st.reference}`);
      await expect(page.getByText("<script>alert(2)</script>")).toBeVisible();
      await expect(page.getByText("<img src=x onerror=alert(1)>")).toBeVisible();
      await expect(page.locator("article script, article img")).toHaveCount(0);
      expect(dialogs).toEqual([]);
    } finally {
      st.cleanup();
    }
  });
});

test.describe("PDF job sheet (QA round 2)", () => {
  test("AC-S8-1: headers, filename, no-store, nosniff, starts %PDF- and ends %%EOF", async ({ request }) => {
    const st = stage({ status: "assigned" });
    try {
      const { res, body } = await getPdf(request, st.reference);
      expect(res.headers()["content-type"]).toContain("application/pdf");
      expect(res.headers()["content-disposition"]).toBe(`attachment; filename="${st.reference}-job-sheet.pdf"`);
      expect(res.headers()["x-content-type-options"]).toBe("nosniff");
      expect(res.headers()["cache-control"]).toContain("no-store");
      expect(body.subarray(0, 5).toString()).toBe("%PDF-");
      expect(body.subarray(-16).toString()).toContain("%%EOF");
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-2: assigned delivery PDF contains header, reference, status, customer, driver, vehicle, container, places, times, instructions, generated-at", async ({ request }) => {
    const st = stage({ status: "assigned" });
    try {
      run("update delivery set instructions=? where id=?", "Gate 4 - ask for Mr Dlamini", st.id);
      const d = sql<{ cname: string; pk: string; dest: string }>(
        `select c.name cname, p.name pk, t.name dest from delivery d join customer c on c.id=d.customer_id
         join location p on p.id=d.pickup_location_id join location t on t.id=d.destination_location_id where d.id=?`, st.id)[0];
      const { text } = await getPdf(request, st.reference);
      const s = squash(text);
      for (const needle of [
        "FleetOS", "Job sheet", st.reference, "Status:", "Assigned", d.cname, st.driverName, "+27000000000", st.vehicleReg,
        "E2EU1234567", "20ft", d.pk, d.dest, "Scheduled departure", "Scheduled delivery", "Gate 4 - ask for Mr Dlamini",
        "Generated", "Africa/Johannesburg",
      ]) expect(s, `PDF should contain "${needle}"`).toContain(squash(needle));
      expect(s).not.toContain("Notyetassigned");
      expect(s).not.toContain("Nospecialinstructions");
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-3/4: scheduled delivery (no crew) shows Not yet assigned; empty instructions show No special instructions", async ({ request }) => {
    const st = stage({ status: "scheduled" });
    try {
      run("update delivery set instructions='' where id=?", st.id);
      const { text } = await getPdf(request, st.reference);
      const s = squash(text);
      expect(s).toContain("Scheduled");
      expect(s).toContain("Notyetassigned");
      expect(s).toContain("Nospecialinstructions");
      expect(s).not.toContain(squash(st.driverName));
      // two unassigned fields: driver and vehicle
      expect(text.split("Not yet assigned").length - 1).toBeGreaterThanOrEqual(2);
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-4: 1000-char instructions are wrapped, complete and not cut off", async ({ request }) => {
    const st = stage({ status: "assigned" });
    try {
      const words = Array.from({ length: 125 }, (_, i) => `w${String(i).padStart(3, "0")}xyz`);
      const long = words.join(" ").slice(0, 1000);
      run("update delivery set instructions=? where id=?", long, st.id);
      const { text, body } = await getPdf(request, st.reference);
      expect(squash(text)).toContain(squash(long));
      expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-4: an unbroken 1000-char token still produces a complete PDF", async ({ request }) => {
    const st = stage({ status: "assigned" });
    try {
      const blob = "A".repeat(1000);
      run("update delivery set instructions=? where id=?", blob, st.id);
      const { text } = await getPdf(request, st.reference);
      expect(squash(text)).toContain(blob);
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-5: emoji and other unsupported characters are replaced, PDF still valid", async ({ request }) => {
    const st = stage({ status: "assigned" });
    try {
      run("update delivery set instructions=? where id=?", "Truck \u{1F69B} ready ✓ 中文 café Résumé", st.id);
      const { text, body } = await getPdf(request, st.reference);
      expect(body.subarray(0, 5).toString()).toBe("%PDF-");
      expect(text).toContain("Truck");
      expect(text).toContain("ready");
      expect(text).toContain("café"); // Latin-1 survives
      expect(text).not.toContain("\u{1F69B}");
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-2: open exception appears in the status line", async ({ request }) => {
    const st = stage({ status: "in_transit", openException: true });
    try {
      const { text } = await getPdf(request, st.reference);
      expect(text).toContain("Exception:");
    } finally {
      st.cleanup();
    }
  });

  test("AC-S8-6: unknown, malformed and hostile references are 404 JSON, never a PDF", async ({ request }) => {
    for (const ref of ["FOS-999999", "nope", "FOS-12", "..%2F..%2Fetc%2Fpasswd", encodeURIComponent("' or 1=1 --"), "FOS-000001%0d%0aX-Evil:1"]) {
      const res = await request.get(`/api/deliveries/${ref}/pdf`);
      expect(res.status(), ref).toBe(404);
      expect(res.headers()["content-type"]).not.toContain("application/pdf");
      expect(res.headers()["content-disposition"]).toBeUndefined();
      expect(res.headers()["x-evil"]).toBeUndefined();
    }
  });

  test("AC-S8-7: reassigning the driver changes the next download", async ({ request }) => {
    const st = stage({ status: "assigned" });
    const other = stage({ status: "assigned" }); // a second staged driver to reassign to
    try {
      const first = await getPdf(request, st.reference);
      expect(squash(first.text)).toContain(squash(st.driverName));
      const otherDriver = sql<{ driver_id: number }>("select driver_id from delivery where id=?", other.id)[0].driver_id;
      run("update delivery set driver_id=null where id=?", other.id); // free the unique driver slot
      run("update delivery set driver_id=? where id=?", otherDriver, st.id);
      const second = await getPdf(request, st.reference);
      expect(squash(second.text)).toContain(squash(other.driverName));
      expect(squash(second.text)).not.toContain(squash(st.driverName));
    } finally {
      st.cleanup();
      other.cleanup();
    }
  });

  test("AC-S8-1: clicking the delivery-page button downloads <ref>-job-sheet.pdf", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      await page.goto(`/deliveries/${st.reference}`);
      const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download job sheet (PDF)" }).click()]);
      expect(dl.suggestedFilename()).toBe(`${st.reference}-job-sheet.pdf`);
    } finally {
      st.cleanup();
    }
  });
});

test.describe("Outbox (QA round 3: delivery reference form, 200 cap)", () => {
  test("AC-S6-4: Delivery reference form filters to that delivery and keeps channel/role hidden inputs", async ({ page }) => {
    const a = stage({ status: "assigned" });
    const b = stage({ status: "assigned" });
    try {
      addMessages(a.id);
      addMessages(b.id);
      await page.goto(`/outbox?channel=whatsapp&role=driver`);
      const input = page.getByLabel("Delivery reference");
      await expect(input).toBeVisible();
      await expect(page.locator('form[action="/outbox"] input[type=hidden][name=channel]')).toHaveValue("whatsapp");
      await expect(page.locator('form[action="/outbox"] input[type=hidden][name=role]')).toHaveValue("driver");
      expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(36);
      await input.fill(a.reference);
      await page.getByRole("button", { name: "Filter" }).click();
      await expect(page).toHaveURL(new RegExp(`delivery=${a.reference}`));
      await expect(page).toHaveURL(/channel=whatsapp/);
      await expect(page).toHaveURL(/role=driver/);
      await expect(page.getByRole("article")).toHaveCount(1);
      await expect(page.getByRole("article").getByRole("link", { name: a.reference })).toBeVisible();
      await expect(page.getByRole("article").getByRole("link", { name: b.reference })).toHaveCount(0);
      await expect(page.getByLabel("Delivery reference")).toHaveValue(a.reference);
      // submitting by keyboard works too, and an unknown reference gives the empty state
      await page.getByLabel("Delivery reference").fill("FOS-999999");
      await page.getByLabel("Delivery reference").press("Enter");
      await expect(page.getByRole("heading", { name: "No messages" })).toBeVisible();
    } finally {
      a.cleanup();
      b.cleanup();
    }
  });

  test("AC-S6-4: Delivery reference form works at 360px with no horizontal scroll", async ({ page }) => {
    const a = stage({ status: "assigned" });
    try {
      addMessages(a.id);
      await page.setViewportSize({ width: 360, height: 780 });
      await page.goto(`/outbox?channel=email`);
      const input = page.getByLabel("Delivery reference");
      await expect(input).toBeVisible();
      await expect(page.getByRole("button", { name: "Filter" })).toBeInViewport();
      await input.fill(a.reference);
      await input.press("Enter");
      await expect(page.getByRole("article")).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
      a.cleanup();
    }
  });

  test("AC-S6-4: more than 200 messages shows only the latest 200 and the 'Showing latest 200' footer", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      const db = new Database("./data/e2e.db");
      db.pragma("busy_timeout = 10000");
      const ins = db.prepare(
        "insert into outbox_message (delivery_id, channel, recipient_role, recipient_name, recipient_address, subject, body, created_at, dedupe_key) values (?,?,?,?,?,?,?,?,?)",
      );
      const now = Date.now();
      db.transaction(() => {
        for (let i = 0; i < 205; i++) ins.run(st.id, "whatsapp", "driver", "Cap Driver", "+27000000000", null, `cap ${i}`, now - 100000 + i, `cap:${st.id}:${i}`);
      })();
      db.close();
      await page.goto(`/outbox?delivery=${st.reference}`);
      await expect(page.getByRole("article")).toHaveCount(200);
      await expect(page.getByText("Showing latest 200")).toBeVisible();
      await expect(page.getByText("cap 204")).toBeVisible(); // newest kept
      await expect(page.getByText("cap 4", { exact: true })).toHaveCount(0); // oldest 5 dropped
    } finally {
      st.cleanup();
    }
  });
});

test.describe("Stage 5 final", () => {
  test("outbox delivery filter matches a lowercase reference", async ({ page }) => {
    const st = stage({ status: "assigned" });
    try {
      addMessages(st.id);
      await page.goto(`/outbox?delivery=${st.reference.toLowerCase()}`);
      await expect(page.getByRole("article")).toHaveCount(2);
    } finally {
      st.cleanup();
    }
  });

  test("unknown page shows the 404 card with a Back to dashboard button", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
    await page.getByRole("link", { name: "Back to dashboard" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
