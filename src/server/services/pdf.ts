import PDFDocument from "pdfkit";
import { sanitizePdfText } from "@/server/domain/pdf-text";
import { formatDateTime } from "@/server/domain/time";
import type { DeliveryDetail } from "@/server/dto";

const NONE = "Not yet assigned";
export type PdfModel = {
  reference: string; statusLabel: string; generatedLabel: string; instructions: string;
  /** Customer -> Driver -> Vehicle -> Container -> Pickup -> Destination, then schedule. */
  fields: [label: string, value: string][];
  timeline: { when: string; label: string }[]; messageCount: number;
};

function statusLine(d: DeliveryDetail): string {
  const open = d.exceptions.filter((e) => e.status === "open").map((e) => `Exception: ${e.typeLabel}`);
  return [d.statusLabel, ...(d.delayed ? ["Delayed"] : []), ...open].join(" · ");
}

export function buildPdfModel(d: DeliveryDetail, now: number): PdfModel {
  return {
    reference: d.reference, statusLabel: statusLine(d), generatedLabel: formatDateTime(now),
    instructions: d.instructions.trim() || "No special instructions",
    fields: [
      ["Customer", d.customer.name],
      ["Customer contact", `${d.customer.contactName}, ${d.customer.phone}, ${d.customer.email}`],
      ["Driver", d.driver ? `${d.driver.name}, ${d.driver.phone}` : NONE],
      ["Vehicle", d.vehicle ? `${d.vehicle.registration} (${d.vehicle.make} ${d.vehicle.model})` : NONE],
      ["Container", `${d.container.number}, ${d.container.size} ${d.container.typeLabel}`],
      ["Pickup", d.pickup],
      ["Destination", d.destination],
      ["Scheduled departure", d.scheduledDepartureLabel],
      ["Scheduled delivery", d.scheduledDeliveryLabel],
    ],
    timeline: d.timeline.filter((t) => t.kind !== "notification")
      .map((t) => ({ when: `${t.dateLabel ? t.dateLabel + " " : ""}${t.timeLabel}`, label: t.label })),
    messageCount: d.outboxCount,
  };
}

// Colours from DESIGN.md (Night Yard); Helvetica is the closest built-in to Barlow, Courier to JetBrains Mono.
const INK = "#0B0E10", BONE = "#E6E9E7", MUTED = "#5B656C";

export function renderPdf(m: PdfModel): Promise<Buffer> {
  const t = sanitizePdfText;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, info: { Title: `FleetOS ${m.reference} job sheet` } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const w = doc.page.width - 96;
    doc.rect(0, 0, doc.page.width, 84).fill(INK);
    doc.fillColor(BONE).font("Helvetica-Bold").fontSize(22).text("FleetOS", 48, 24);
    doc.font("Helvetica").fontSize(10).text("Job sheet", 48, 52);
    doc.font("Courier-Bold").fontSize(18).text(t(m.reference), 48, 28, { width: w, align: "right" });
    doc.font("Helvetica").fontSize(10).text(`Status: ${t(m.statusLabel)}`, 48, 54, { width: w, align: "right" });
    doc.x = 48; doc.y = 104;

    const heading = (s: string) => {
      // Keep the heading with its first row: break first when too little room remains.
      if (doc.y + 70 > doc.page.height - doc.page.margins.bottom) { doc.addPage(); doc.y = 48; }
      doc.moveDown(0.8).fillColor(INK).font("Helvetica-Bold").fontSize(12).text(s.toUpperCase(), 48); doc.moveDown(0.3); };
    heading("Job");
    const row = (k: string, v: string, kFont: string, kSize: number, vSize: number, kw: number) => {
      const vw = w - kw - 8, ky = (vSize - kSize) * 0.8;
      const hk = doc.font(kFont).fontSize(kSize).heightOfString(t(k), { width: kw });
      const hv = doc.font("Helvetica").fontSize(vSize).heightOfString(t(v), { width: vw });
      // Break before the row so key and value always land on the same page.
      if (doc.y + Math.max(hk + ky, hv) > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const y = doc.y;
      doc.font(kFont).fontSize(kSize).fillColor(MUTED).text(t(k), 48, y + ky, { width: kw });
      doc.font("Helvetica").fontSize(vSize).fillColor(INK).text(t(v), 48 + kw + 8, y, { width: vw });
      doc.y = y + Math.max(hk + ky, hv) + 3;
    };
    for (const [k, v] of m.fields) row(k, v, "Helvetica", 9, 11, 120);
    heading("Instructions");
    doc.font("Helvetica").fontSize(11).fillColor(INK).text(t(m.instructions), 48, doc.y, { width: w });

    heading("Timeline");
    for (const e of m.timeline) row(e.when, e.label, "Courier", 9, 10, 120);
    doc.moveDown(0.3).font("Helvetica").fontSize(9).fillColor(MUTED).text(`Messages sent: ${m.messageCount}`, 48);
    doc.moveDown(1).text(`Generated ${t(m.generatedLabel)} (Africa/Johannesburg)`, 48);
    const { start, count } = doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      doc.switchToPage(start + i);
      const bottom = doc.page.margins.bottom; doc.page.margins.bottom = 0; // else writing in the margin adds a page
      doc.font("Helvetica").fontSize(8).fillColor(MUTED)
        .text(`${t(m.reference)} · Job sheet · Page ${i + 1} of ${count}`, 48, doc.page.height - 36, { width: w, align: "center", lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}
