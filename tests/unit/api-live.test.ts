import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/dashboard", () => ({
  getLiveSnapshot: () => {
    throw new Error("SQLITE_CORRUPT at C:\secret\path\fleetos.db");
  },
}));

describe("GET /api/live error path", () => {
  it("returns a generic 500, no-store, and never leaks the error message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { GET } = await import("@/app/api/live/route");
    const res = await GET();
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.text();
    expect(body).toBe(JSON.stringify({ error: "Something went wrong" }));
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
  });
});
