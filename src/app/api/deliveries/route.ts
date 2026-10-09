import { NextResponse } from "next/server";
import { clock } from "@/server/clock";
import { parseListQuery } from "@/server/domain/validation";
import { listDeliveries } from "@/server/services/deliveries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** ?status=<status>&delayed=1&exception=1&page=N (invalid values are ignored). */
export async function GET(req: Request) {
  try {
    return NextResponse.json(listDeliveries(parseListQuery(new URL(req.url).searchParams), clock.now()), { headers });
  } catch (e) {
    console.error("GET /api/deliveries failed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "Something went wrong" }, { status: 500, headers });
  }
}
