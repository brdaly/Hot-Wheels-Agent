import { NextResponse } from "next/server";
import { US_RETAIL_SNAPSHOT, usRetailSnapshotFreshness } from "@/lib/pricing";

export async function GET() {
  // Read through lib/pricing.ts so this public payload can never drift from the
  // snapshot the price gate actually enforces, and disclose its freshness so a
  // caller can tell a current snapshot from a stale one.
  return NextResponse.json(
    { ...US_RETAIL_SNAPSHOT, freshness: usRetailSnapshotFreshness() },
    { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } },
  );
}
