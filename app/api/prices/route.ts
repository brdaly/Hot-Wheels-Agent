import { NextResponse } from "next/server";
import { US_RETAIL_SNAPSHOT, usRetailSnapshotFreshness } from "@/lib/pricing";

export async function GET() {
  const freshness = usRetailSnapshotFreshness();
  const benchmarks = freshness.status === "current" ? US_RETAIL_SNAPSHOT.benchmarks : [];
  return NextResponse.json(
    { ...US_RETAIL_SNAPSHOT, benchmarks, freshness },
    { headers: { "Cache-Control": "no-store" } },
  );
}
