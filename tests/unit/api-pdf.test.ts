import { describe, expect, it } from "vitest";
import { seedDemo } from "@/server/seed/demo";
import { db } from "@/server/db";
import { clock } from "@/server/clock";

const get = async (reference: string) => {
  const { GET } = await import("@/app/api/deliveries/[reference]/pdf/route");
  return GET(new Request("http://localhost/x"), { params: Promise.resolve({ reference }) });
};

describe("GET /api/deliveries/[reference]/pdf", () => {
  it("serves a PDF attachment, 404 JSON otherwise", async () => {
    seedDemo(clock.now(), db);
    const ok = await get("FOS-000001");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("application/pdf");
    expect(ok.headers.get("content-disposition")).toBe('attachment; filename="FOS-000001-job-sheet.pdf"');
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await ok.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    for (const ref of ["FOS-999999", "../x", "FOS-1"]) {
      const r = await get(ref);
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: "Not found" });
    }
  });
});
