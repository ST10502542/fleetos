import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { formatTime } from "@/server/domain/time";

describe("scaffold", () => {
  it("applies migrations (all 8 tables exist)", () => {
    const rows = db.all<{ name: string }>(sql`select name from sqlite_master where type='table' and name not like '%sqlite%' and name not like '__drizzle%'`);
    expect(rows.map((r) => r.name).sort()).toEqual(
      ["customer", "delivery", "delivery_event", "delivery_exception", "driver", "location", "outbox_message", "vehicle"],
    );
  });
  it("formats SAST", () => {
    expect(formatTime(Date.UTC(2026, 9, 9, 6, 0))).toBe("08:00");
  });
});
