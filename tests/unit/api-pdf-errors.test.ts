import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/deliveries", async (orig) => {
  const real = await orig<typeof import("@/server/services/deliveries")>();
  return {
    ...real,
    getDeliveryDetail: (ref: string) => {
      if (ref === "FOS-000666") throw new Error("SQLITE_CORRUPT at /secret/path/fleetos.db");
      return null;
    },
  };
});

const get = async (reference: string) => {
  const { GET } = await import("@/app/api/deliveries/[reference]/pdf/route");
  return GET(new Request("http://localhost/x"), { params: Promise.resolve({ reference }) });
};

describe("GET /api/deliveries/[reference]/pdf error paths", () => {
  it("hostile references (header injection, traversal, SQL-ish, huge) are a plain 404 with no-store and no attachment", async () => {
    for (const ref of ['FOS-000001"\r\nSet-Cookie: x=1', "FOS-000001\n", "../../data/fleetos.db", "' or 1=1 --", "x".repeat(10_000)]) {
      const res = await get(ref);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("content-disposition")).toBeNull();
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });

  it("an unexpected error is a generic 500, no-store, and the message is never logged or returned", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await get("FOS-000666");
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(JSON.stringify({ error: "Something went wrong" }));
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/SQLITE_CORRUPT|secret/);
    log.mockRestore();
  });
});
