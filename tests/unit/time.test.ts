import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatTime, formatWhen, localDayKey, parseLocalDateTime, timelineItems, toLocalInput } from "@/server/domain/time";

const T0 = Date.UTC(2026, 9, 9, 6, 0, 0);

describe("time", () => {
  it("formats in SAST", () => {
    expect(formatTime(T0)).toBe("08:00");
    expect(formatDate(T0)).toBe("9 Oct");
    expect(formatDateTime(T0)).toBe("9 Oct 2026, 08:00");
    expect(localDayKey(Date.UTC(2026, 9, 9, 22, 30))).toBe("2026-10-10"); // 00:30 SAST
  });
  it("formatWhen: time only today, date + time otherwise (SAST day)", () => {
    expect(formatWhen(T0, T0 + 3_600_000)).toBe("08:00");
    expect(formatWhen(Date.UTC(2026, 9, 8, 21, 40), T0)).toBe("8 Oct 23:40");
    expect(formatWhen(Date.UTC(2026, 9, 9, 22, 30), Date.UTC(2026, 9, 9, 21, 30))).toBe("10 Oct 00:30"); // crosses SAST midnight
  });
  it("parses and inverts local input", () => {
    expect(parseLocalDateTime("2026-10-09T08:00")).toBe(T0);
    expect(toLocalInput(T0)).toBe("2026-10-09T08:00");
    expect(parseLocalDateTime("nonsense")).toBeNaN();
  });
  it("timeline: same day has no dateLabel", () => {
    const items = timelineItems([{ id: 2, at: T0 + 60_000 }, { id: 1, at: T0 }], T0);
    expect(items.map((i) => i.id)).toEqual([1, 2]);
    expect(items.every((i) => i.dateLabel === null)).toBe(true);
    expect(items[0].timeLabel).toBe("08:00");
  });
  it("timeline: spanning midnight labels first and day change", () => {
    const items = timelineItems([
      { id: 1, at: Date.UTC(2026, 9, 9, 20, 0) }, // 22:00
      { id: 2, at: Date.UTC(2026, 9, 9, 21, 30) }, // 23:30
      { id: 3, at: Date.UTC(2026, 9, 9, 22, 30) }, // 00:30 next day
      { id: 4, at: Date.UTC(2026, 9, 10, 4, 0) },
    ], Date.UTC(2026, 9, 9, 20, 0));
    expect(items.map((i) => i.dateLabel)).toEqual([null, null, "10 Oct", null]);
  });
  it("timeline: first event dated when not today, day changes still dated", () => {
    const items = timelineItems([{ id: 1, at: T0 }, { id: 2, at: T0 + 60_000 }, { id: 3, at: T0 + 86_400_000 }], T0 + 2 * 86_400_000);
    expect(items.map((i) => i.dateLabel)).toEqual(["9 Oct", null, "10 Oct"]);
  });
});

describe("parseLocalDateTime impossible values", () => {
  it.each(["2026-02-31T10:00", "2026-13-01T10:00", "2026-10-09T24:00", "2026-10-09T10:60", "2026-04-31T08:00"])("rejects %s", (s) => {
    expect(parseLocalDateTime(s)).toBeNaN();
  });
  it("accepts a leap day", () => expect(parseLocalDateTime("2028-02-29T23:59")).not.toBeNaN());
});
