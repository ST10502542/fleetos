import { describe, expect, it } from "vitest";
import { sanitizePdfText } from "@/server/domain/pdf-text";
import { seedDemo } from "@/server/seed/demo";
import { getDeliveryDetail } from "@/server/services/deliveries";
import { buildPdfModel, renderPdf } from "@/server/services/pdf";
import { freshDb, T0 } from "../helpers";
import { pdfStreams, pdfText } from "../pdf-text";

const d = freshDb();
seedDemo(T0, d);
const detail = (ref: string) => getDeliveryDetail(ref, T0, d)!;
const scheduled = d.$client.prepare("select reference from delivery where status='scheduled' limit 1").get() as { reference: string };

describe("pdf", () => {
  it("sanitize keeps Latin-1, replaces emoji with one ?, keeps newlines", () => {
    expect(sanitizePdfText("café\nÀ😀x")).toBe("café\nÀ?x");
  });

  it("model has the full chain; scheduled shows Not yet assigned; empty instructions", () => {
    const m = buildPdfModel({ ...detail(scheduled.reference), instructions: "  " }, T0);
    expect(m.fields.map(([k]) => k).slice(0, 7)).toEqual(["Customer", "Customer contact", "Driver", "Vehicle", "Container", "Pickup", "Destination"]);
    expect(m.fields.find(([k]) => k === "Driver")![1]).toBe("Not yet assigned");
    expect(m.instructions).toBe("No special instructions");
    expect(m.timeline.length).toBeGreaterThan(0);
  });

  it("status line shows delayed and open exceptions", () => {
    const base = detail(scheduled.reference);
    const ex = { id: 1, type: "breakdown" as const, typeLabel: "Breakdown", description: "", status: "open" as const, raisedLabel: "", resolvedLabel: null };
    expect(buildPdfModel({ ...base, delayed: true, exceptions: [ex] }, T0).statusLabel).toBe(`${base.statusLabel} · Delayed · Exception: Breakdown`);
    expect(buildPdfModel({ ...base, delayed: false, exceptions: [{ ...ex, status: "resolved" }] }, T0).statusLabel).toBe(base.statusLabel);
  });

  it("renders a valid PDF for normal, long, emoji and very long inputs", async () => {
    for (const instructions of ["Call on arrival", "x ".repeat(500), "gate \u{1F69B} \u4e2d\u6587", "W".repeat(3000)]) {
      const buf = await renderPdf(buildPdfModel({ ...detail(scheduled.reference), instructions, customer: { ...detail(scheduled.reference).customer, name: "N".repeat(400) } }, T0));
      expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(buf.length).toBeGreaterThan(1500);
    }
  });

  it("hostile text cannot add PDF actions, annotations, links or JavaScript", async () => {
    const evil = ") Tj ET /OpenAction << /S /JavaScript /JS (app.alert(1)) >> /Annots [ /URI (http://evil.example) /Launch ] endstream endobj\r\n%%EOF";
    const base = detail(scheduled.reference);
    const buf = await renderPdf(buildPdfModel({ ...base, instructions: evil, customer: { ...base.customer, name: evil }, pickup: evil }, T0));
    const raw = buf.toString("latin1");
    for (const name of ["/JavaScript", "/JS", "/OpenAction", "/Annots", "/URI", "/Launch", "/AA", "evil.example"]) expect(raw).not.toContain(name);
    expect(raw.match(/%%EOF/g)).toHaveLength(1);
  });

  it("paginates rows whole: no page holds a lone orphaned label", async () => {
    const base = detail(scheduled.reference);
    const timeline = Array.from({ length: 9 }, (_, i) => ({ when: `T${i}`, label: `Event ${i}` }));
    for (const lines of [30, 33, 36]) {
      const instructions = Array.from({ length: lines }, (_, i) => `line ${i}`).join("\n");
      const ops = pdfStreams(await renderPdf({ ...buildPdfModel(base, T0), instructions, timeline }))
        .map((s) => s.match(/\) ?Tj|\] ?TJ/g)?.length ?? 0);
      expect(ops.length).toBeGreaterThan(0);
      for (const n of ops) expect(n).toBeGreaterThan(2);
    }
  });

  it("footer on every page: reference, Job sheet, Page i of n", async () => {
    const base = detail(scheduled.reference);
    const instructions = Array.from({ length: 80 }, (_, i) => `line ${i}`).join("\n");
    const buf = await renderPdf({ ...buildPdfModel(base, T0), instructions });
    const feet = [...pdfText(buf).matchAll(/Page (\d+) of (\d+)/g)].map((m) => [+m[1], +m[2]]);
    const n = feet.length;
    expect(n).toBeGreaterThan(1);
    expect(feet).toEqual(Array.from({ length: n }, (_, i) => [i + 1, n]));
    expect(pdfText(buf)).toContain(`${scheduled.reference} · Job sheet`);
  });
});
