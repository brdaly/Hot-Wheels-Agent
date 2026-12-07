import { describe, expect, it } from "vitest";
import hunts from "../data/hunt-map-2026.json";
import { HUNT_REFERENCE_IMAGES } from "../data/hunt-reference-images";

describe("early-prototype hunt reference images", () => {
  it("maps one attributed photograph to every Chase Grid entry", () => {
    const publicEntries = hunts.cases.flatMap((row) => [row.super, row.treasure]);

    expect(HUNT_REFERENCE_IMAGES).toHaveLength(30);
    expect(new Set(HUNT_REFERENCE_IMAGES.map((image) => image.part)).size).toBe(30);
    expect(HUNT_REFERENCE_IMAGES.map(({ part, name }) => ({ part, name })).sort((a, b) => a.part.localeCompare(b.part)))
      .toEqual(publicEntries.map(({ part, name }) => ({ part, name })).sort((a, b) => a.part.localeCompare(b.part)));

    for (const image of HUNT_REFERENCE_IMAGES) {
      expect(image.sourceUrl).toMatch(/^https:\/\/hwheadline\.com\//);
      expect(image.imageUrl).toMatch(/^https:\/\/storage\.ghost\.io\//);
      expect(image.attribution).toBe("Photo: HWheadline / HWJamey");
    }
  });

  it("keeps the image schedule separate from the governed identification map", () => {
    expect(JSON.stringify(hunts)).not.toContain("imageUrl");
  });
});

// JJM19's sourceUrl is the Ferrari F40 Competizione article slug with a "-2" suffix,
// so the Chase Grid sends a collector looking for the '87 Ford Sierra Cosworth to the
// wrong release page. Its imageUrl does name the Sierra Cosworth, so the publisher may
// simply have duplicated the F40 post; the correct slug has to be read off the
// publisher's own index before this entry can be re-dated. Until then it stays listed
// here so the same mistake cannot be made silently in the other 29 entries.
const UNVERIFIED_REFERENCE_SLUGS = new Set(["JJM19"]);

function slugOf(sourceUrl: string) {
  return new URL(sourceUrl).pathname;
}

function nameTokens(name: string) {
  return name
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .split("-")
    .filter((token) => token.length >= 3);
}

describe("reference links point at the release they claim", () => {
  it("gives each entry a slug drawn from its own casting name", () => {
    const mismatched = HUNT_REFERENCE_IMAGES.filter((image) => !UNVERIFIED_REFERENCE_SLUGS.has(image.part))
      .filter((image) => !nameTokens(image.name).some((token) => slugOf(image.sourceUrl).includes(token)))
      .map((image) => `${image.part} (${image.name}) -> ${slugOf(image.sourceUrl)}`);
    expect(mismatched, "re-read the publisher's post for this casting and record its real slug").toEqual([]);
  });

  it("never points two entries at the same article", () => {
    const stems = HUNT_REFERENCE_IMAGES.filter((image) => !UNVERIFIED_REFERENCE_SLUGS.has(image.part)).map((image) =>
      slugOf(image.sourceUrl).replace(/-\d+\/$/, "/"),
    );
    const shared = [...new Set(stems.filter((stem, index) => stems.indexOf(stem) !== index))];
    expect(shared, "two castings cannot share one release page").toEqual([]);
  });

  it("keeps the unverified list shrinking rather than growing", () => {
    // Raising this ceiling means a known-wrong outbound link was accepted instead of fixed.
    expect(UNVERIFIED_REFERENCE_SLUGS.size).toBeLessThanOrEqual(1);
    for (const part of UNVERIFIED_REFERENCE_SLUGS) {
      expect(HUNT_REFERENCE_IMAGES.map((image) => image.part)).toContain(part);
    }
  });
});
