import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import carSuggestions from "../data/car-search-index.json";
import hunts from "../data/hunt-map-2026.json";
import { ProductCategorySchema } from "../lib/analysis-schema";
import { IE_RETAIL_SNAPSHOT, US_RETAIL_SNAPSHOT } from "../lib/pricing";
import { GET } from "../app/api/prices/route";
import { GET as getTargets } from "../app/api/targets/route";
import { findSourceByUrl } from "../lib/source-registry";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "playwright-report", "test-results"]);

function sourceFiles(dir = ROOT, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, acc);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) acc.push(full);
  }
  return acc;
}

describe("search suggestions stay derivable from the governed hunt map", () => {
  // data/car-search-index.json once offered "Lotus Sport Elise - 2026 Super Treasure
  // Hunt JJM22" while the governed map assigned JJM23 to that casting and JJM22 to the
  // Subaru Impreza. The suggestion is posted verbatim as the car name, so a transposed
  // code reaches the analyze route as a collector's stated identification.
  const derivable = new Set(
    hunts.cases.flatMap((row) => [
      `${row.super.name} — 2026 Super Treasure Hunt ${row.super.part}`,
      `${row.treasure.name} — 2026 Treasure Hunt ${row.treasure.part}`,
    ]),
  );

  it("offers every governed hunt entry exactly as the map records it", () => {
    const offered = carSuggestions.filter((entry) => /— 2026 (?:Super )?Treasure Hunt JJM\d+$/.test(entry));
    expect(offered).toHaveLength(derivable.size);
    expect([...offered].sort()).toEqual([...derivable].sort());
  });

  it("never offers a hunt suggestion the map does not support", () => {
    const unsupported = carSuggestions
      .filter((entry) => /— 2026 (?:Super )?Treasure Hunt JJM\d+$/.test(entry))
      .filter((entry) => !derivable.has(entry));
    expect(unsupported, "regenerate data/car-search-index.json from data/hunt-map-2026.json").toEqual([]);
  });

  it("keeps every suggestion unique so one casting cannot be offered under two codes", () => {
    expect(new Set(carSuggestions).size).toBe(carSuggestions.length);
  });
});

describe("retail snapshots have a single governed import site", () => {
  // scripts/governance-freshness.mjs discovers snapshots by scanning lib/pricing.ts's
  // own imports. app/api/prices/route.ts imported data/us-retail-2026-08-27.json
  // directly, so the public endpoint served a snapshot 76 days older than the gated
  // one and the fail-closed freshness control never saw it.
  const gated = /^import\s+\w+\s+from\s+"\.\.\/(data\/[\w.-]*retail[\w.-]*\.json)";/gmu;
  const gatedFiles = new Set(
    [...readFileSync(join(ROOT, "lib/pricing.ts"), "utf8").matchAll(gated)].map(([, file]) => file),
  );

  it("imports both market snapshots in lib/pricing.ts", () => {
    expect(gatedFiles.size).toBe(2);
  });

  it("requires every consumer to use the snapshots exposed by the price gate", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles()) {
      const rel = relative(ROOT, file).split(sep).join("/");
      if (rel === "lib/pricing.ts" || rel.startsWith("tests/")) continue;
      for (const [, path] of readFileSync(file, "utf8").matchAll(/["'](?:@\/|\.\.\/)(data\/[\w.-]*retail[\w.-]*\.json)["']/gu)) {
        offenders.push(`${rel} imports ${path}`);
      }
    }
    expect(offenders, "read the snapshot through lib/pricing.ts so the freshness monitor covers it").toEqual([]);
  });
});

describe("the public prices endpoint serves the snapshot the gate enforces", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("serves the reviewed US benchmarks during the review window", async () => {
    vi.useFakeTimers().setSystemTime(new Date(US_RETAIL_SNAPSHOT.asOf));
    const response = await GET();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const payload = await response.json();
    expect(payload.asOf).toBe(US_RETAIL_SNAPSHOT.asOf);
    expect(payload.freshness.status).toBe("current");
    expect(payload.benchmarks).toEqual(US_RETAIL_SNAPSHOT.benchmarks);
  });

  it.each([-1, 46])("withholds prices outside the window at day %i", async (offset) => {
    vi.useFakeTimers().setSystemTime(Date.parse(US_RETAIL_SNAPSHOT.asOf) + offset * 86_400_000);
    const payload = await (await GET()).json();
    expect(payload.freshness).toMatchObject({ asOf: US_RETAIL_SNAPSHOT.asOf, status: "stale" });
    expect(payload.benchmarks).toEqual([]);
  });
});

describe("the targets endpoint shares the chase review window", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("withholds exact targets before review and after either required source expires", async () => {
    const end = [
      "https://www.hwtreasure.com/treasure-hunt-checklist/",
      "https://orangetrackdiecast.com/2026-hot-wheels-master-list-of-all-lines/",
    ].map((url) => findSourceByUrl(url)!.freshness.expiresOn).sort()[0];
    const cutoff = Date.parse(end) + 86_400_000;
    vi.useFakeTimers().setSystemTime(cutoff - 1);
    const response = await getTargets();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect((await response.json()).hunts.cases).toEqual(hunts.cases);
    for (const time of [Date.parse(hunts.asOf) - 1, cutoff]) {
      vi.setSystemTime(time);
      const payload = await (await getTargets()).json();
      expect(payload.freshness.status).toBe("stale");
      expect(payload.hunts.cases).toEqual([]);
    }
  });
});

describe("retail benchmark categories are reachable by the runtime", () => {
  // A benchmark for a category inferPriceCategory can never return is dead weight:
  // the gate can hold a verified price that no observation will ever ask for. ten_pack
  // is such a category today, and the Irish gate that would use it has no caller.
  const KNOWN_UNREACHABLE = new Set(["ten_pack"]);

  it("records every unreachable benchmark category as a known gap", () => {
    const categories = ProductCategorySchema.options as readonly string[];
    const unreachable = [...US_RETAIL_SNAPSHOT.benchmarks, ...IE_RETAIL_SNAPSHOT.benchmarks]
      .map((row) => row.category as string)
      .filter((category) => !categories.includes(category));
    expect(
      unreachable.filter((category) => !KNOWN_UNREACHABLE.has(category)),
      "either add the category to ProductCategorySchema and inferPriceCategory, or drop the benchmark",
    ).toEqual([]);
    for (const category of KNOWN_UNREACHABLE) {
      expect(categories, `${category} is now reachable; drop it from KNOWN_UNREACHABLE`).not.toContain(category);
    }
  });
});
