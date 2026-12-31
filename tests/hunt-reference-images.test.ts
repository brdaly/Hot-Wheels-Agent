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

// The publisher reused its Ferrari slug for the Sierra. The title on this exact
// page was checked in docs/source-reviews/2026-12-31.md.
const SIERRA_PATH = "/ferrari-f40-competizione-2026-hot-wheels-super-treasure-hunt-2/";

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
    const mismatched = HUNT_REFERENCE_IMAGES.filter((image) => image.part !== "JJM19")
      .filter((image) => !nameTokens(image.name).some((token) => slugOf(image.sourceUrl).includes(token)))
      .map((image) => `${image.part} (${image.name}) -> ${slugOf(image.sourceUrl)}`);
    expect(mismatched, "re-read the publisher's post for this casting and record its real slug").toEqual([]);
  });

  it("never points two entries at the same article", () => {
    const paths = HUNT_REFERENCE_IMAGES.map((image) => slugOf(image.sourceUrl));
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("keeps the reviewed Sierra page distinct from the Ferrari article", () => {
    const sierra = HUNT_REFERENCE_IMAGES.find((image) => image.part === "JJM19");
    expect(sierra?.name).toBe("’87 Ford Sierra Cosworth");
    expect(sierra?.sourceUrl).toBe(`https://hwheadline.com${SIERRA_PATH}`);
  });
});
