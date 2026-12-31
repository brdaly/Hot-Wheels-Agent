import { NextResponse } from "next/server";
import hunts from "@/data/hunt-map-2026.json";
import { huntMapIsCurrent } from "@/lib/collector-reference";

export async function GET() {
  const current = huntMapIsCurrent();
  return NextResponse.json(
    {
      market: "US",
      currency: "USD",
      hunts: current ? hunts : { ...hunts, cases: [] },
      freshness: { asOf: hunts.asOf, status: current ? "current" : "stale" },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
