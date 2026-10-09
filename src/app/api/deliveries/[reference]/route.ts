import { NextResponse } from "next/server";
import { clock } from "@/server/clock";
import { getDeliveryDetail } from "@/server/services/deliveries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET(_req: Request, ctx: { params: Promise<{ reference: string }> }) {
  try {
    const detail = getDeliveryDetail((await ctx.params).reference, clock.now());
    return detail ? NextResponse.json(detail, { headers }) : NextResponse.json({ error: "Not found" }, { status: 404, headers });
  } catch (e) {
    console.error("GET /api/deliveries/[reference] failed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "Something went wrong" }, { status: 500, headers });
  }
}
