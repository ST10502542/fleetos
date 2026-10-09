import { NextResponse } from "next/server";
import { clock } from "@/server/clock";
import { getDeliveryDetail } from "@/server/services/deliveries";
import { buildPdfModel, renderPdf } from "@/server/services/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const base = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_req: Request, ctx: { params: Promise<{ reference: string }> }) {
  try {
    const now = clock.now();
    const detail = getDeliveryDetail((await ctx.params).reference, now);
    if (!detail) return NextResponse.json({ error: "Not found" }, { status: 404, headers: base });
    const pdf = await renderPdf(buildPdfModel(detail, now));
    // detail.reference is validated ^FOS-\d{6}$ upstream, so the filename is header-safe.
    return new Response(new Uint8Array(pdf), {
      headers: { ...base, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${detail.reference}-job-sheet.pdf"` },
    });
  } catch (e) {
    console.error("GET /api/deliveries/[reference]/pdf failed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "Something went wrong" }, { status: 500, headers: base });
  }
}
