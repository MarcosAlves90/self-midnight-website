import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./execute-character-cure-at-distance.ts", import.meta.url),
  "utf8",
);

describe("character Cure at Distance encounter integration", () => {
  it("requires an explicit distance Cure bridge", () => {
    expect(source).toContain("executeCharacterCureAtDistance");
    expect(source).toContain('mode: "at-distance"');
  });
});
