import { NextResponse } from "next/server";
import { clock } from "@/server/clock";
import { getLiveSnapshot } from "@/server/services/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(getLiveSnapshot(clock.now()), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("GET /api/live failed:", e instanceof Error ? e.name : "unknown");
    return NextResponse.json({ error: "Something went wrong" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
