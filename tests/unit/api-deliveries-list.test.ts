import { describe, expect, it, vi } from "vitest";

const seen: unknown[] = [];
vi.mock("@/server/services/deliveries", async (orig) => ({
  ...(await orig<object>()),
  listDeliveries: (q: { page: number }) => {
    seen.push(q);
    if (q.page === 666) throw new Error("SQLITE_CORRUPT at /secret/path/fleetos.db");
    return { rows: [], total: 0, page: 1, pageSize: 25, pageCount: 1 };
  },
}));

const get = async (qs: string) => (await import("@/app/api/deliveries/route")).GET(new Request(`http://localhost/api/deliveries?${qs}`));

describe("GET /api/deliveries", () => {
  it("hostile query strings reach the service only as the parsed, typed query; no-store", async () => {
    const res = await get("status=x'%20or%201=1--&page=-1&delayed=true&exception=%3Cscript%3E");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(seen.at(-1)).toEqual({ status: undefined, delayed: undefined, exception: undefined, page: 1 });
  });

  it("an unexpected error is a generic 500, no-store, and the message is never logged or returned", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await get("page=666");
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(JSON.stringify({ error: "Something went wrong" }));
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/SQLITE_CORRUPT|secret/);
    log.mockRestore();
  });
});
